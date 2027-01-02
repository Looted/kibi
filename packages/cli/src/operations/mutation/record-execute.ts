import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import type { RejectionIssue } from "@getkibi/agent-core/usage-telemetry";
import {
  InputError,
  KbRejection,
  OperationError,
  codedErrorOf,
} from "../../cli-errors.js";
import { prepareOperationInput } from "../../cli-validate.js";
import {
  escapeAtom,
  normalizeEntityId,
  parseAtomList,
} from "../../prolog/codec.js";
import type { ChangedCheckContent } from "../../public/operations/changed-check.js";
import {
  loadCurrentRequirementTexts,
  loadEntitiesPaged,
} from "../../public/operations/discovery-entities.js";
import {
  leftOutOfRetry,
  settledInput,
  withReadings,
} from "../../public/operations/input-forms.js";
import type { NormalizedInput } from "../../public/operations/input-recovery.js";
import {
  RETRY_REASON,
  type RetryAction,
  assertCallHoldsNoSecret,
  placeholder,
  retryAction,
} from "../../public/operations/input-recovery.js";
import { distinctActions } from "../../public/operations/result-envelope.js";
import type {
  OperationContext,
  PrologPort,
} from "../../public/operations/runtime-types.js";
import { quotable } from "../../public/operations/secret-echo.js";
import { checkSpec } from "../../public/operations/specs/check.js";
import { upsertSpec } from "../../public/operations/specs/upsert.js";
import type { OperationResult } from "../../public/operations/types.js";
import { normalizeRepoRelativePath } from "../../utils/repo-relative-path.js";
import { prologCaptureReads } from "./capture.js";
import {
  type FileDeclarations,
  SCHEMA_ISSUE,
  fileDeclarations,
  isUnresolvedSymbol,
  listed,
  symbolChoice,
  writtenRequirementOf,
} from "./implemented-by.js";
import { titleLongWarning } from "./quality-warnings.js";
import { codeEntryOfString, normalizeRecordInput } from "./record-input.js";
import {
  type RecordInput,
  type ResolvedRecordCode,
  assertRecordFields,
  freeRecordId,
  recordUpsertPayload,
  statementKey,
} from "./record.js";
import { retrySymbol, withoutSchemaPlanned } from "./schema-links.js";
import {
  SUPERSEDE_REASON_ISSUE,
  carriedReason,
  supersedeReasons,
} from "./supersede-reason.js";
import type { UpsertInput, UpsertPayload } from "./types.js";

/** The status of a result whose statement a current requirement already has. */
export const ALREADY_RECORDED = "already_recorded";

/** What a stored requirement records of the things a kb_record call carries. */
export type RecordedRequirement = Readonly<{
  title?: string | undefined;
  firmness?: string | undefined;
  originKind?: string | undefined;
  originRef?: string | undefined;
  why?: string | undefined;
  restsOn: readonly string[];
  code: readonly Readonly<{ file: string; symbol: string }>[];
  tests: readonly string[];
}>;

/**
 * What a requirement whose record cannot be read is taken to hold.
 * rationale: a stand-in entry in any of these lists would only be one that
 * no call carries, so the lists are empty by definition.
 */
// Stryker disable ArrayDeclaration
const NOTHING_RECORDED: RecordedRequirement = {
  restsOn: [],
  code: [],
  tests: [],
};
// Stryker restore ArrayDeclaration

/** What kb_record returns: its kb_upsert payload, the write and the verdict. */
export type RecordPayload = Readonly<{
  id: string;
  /** The one kb_upsert payload this call stands for. */
  upsert?: UpsertInput;
  /**
   * The canonical input this call recorded, when the call was written in
   * another shape (see aliasesApplied).
   */
  normalizedInput?: Readonly<Record<string, unknown>>;
  /** What was read as the canonical input, one line each. */
  aliasesApplied?: readonly string[];
  /** kb_upsert's committed result, without the steps and approvals below. */
  written?: Omit<UpsertPayload, "nextActions" | "approvalsNeeded">;
  /** kb_check changed:true over the recorded code. */
  verdict?: ChangedCheckContent;
  /** Why the verdict is missing when kb_check failed after the write. */
  verdictError?: string;
  commitAllowed?: boolean;
  status?: string;
  nextActions?: readonly unknown[];
  /** The decisions only the person can make, to ask in one question. */
  approvalsNeeded?: readonly unknown[];
  /** dryRun only: kb_upsert's dry-run result for the payload. */
  dryRun?: true;
  /** dryRun only: what the payload would be warned about. */
  warnings?: readonly string[];
  /**
   * dryRun: the payload preview. When `status` is {@link ALREADY_RECORDED}:
   * the current requirement {id, title, statement} that has this statement;
   * nothing was written.
   */
  preview?: Readonly<Record<string, unknown>>;
  valid?: boolean;
  errors?: readonly unknown[];
  skippedEffects?: readonly string[];
}>;

type Execute<I, O> = (
  input: I,
  context: OperationContext,
) => Promise<OperationResult<O>>;

/** The operations kb_record composes, replaceable in tests. */
export type RecordDeps = Readonly<{
  exists: (context: OperationContext) => (id: string) => Promise<boolean>;
  upsert: Execute<UpsertInput, UpsertPayload>;
  check: Execute<Readonly<Record<string, unknown>>, ChangedCheckContent>;
  /** Id, title and statement of every current requirement. */
  currentRequirements: (
    context: OperationContext,
  ) => Promise<
    readonly Readonly<{ id: string; title: string; semanticText: string }>[]
  >;
  /** What a current requirement records, to tell what a duplicate adds. */
  recorded: (
    id: string,
    context: OperationContext,
  ) => Promise<RecordedRequirement>;
  /** What a test value names; absent, kb_upsert alone judges it. */
  tests?: (
    value: string,
    input: RecordInput,
    context: OperationContext,
  ) => Promise<TestLookup>;
  /** The declarations of a file that kb_upsert accepts as implementedBy. */
  declarations: (
    file: string,
    requirementId: string,
    context: OperationContext,
    planned?: boolean,
  ) => Promise<FileDeclarations>;
}>;

export const RECORD_DEPS: RecordDeps = {
  // kb_record requires Prolog, so the operation runtime always supplies it.
  // An id is taken when the store holds it or its authored file exists: a
  // file sync has not compiled yet would otherwise be overwritten.
  exists: (context) => {
    const stored = prologCaptureReads(context.prolog as PrologPort).exists;
    let authored: ReadonlySet<string> | undefined;
    return async (id) => {
      if (
        existsSync(
          path.join(context.workspaceRoot, ".kb", "requirements", `${id}.md`),
        )
      )
        return true;
      // A document filed elsewhere under .kb/requirements holds its id in
      // its front matter.
      authored ??= authoredRequirementIds(context.workspaceRoot);
      return authored.has(id) || (await stored(id));
    };
  },
  upsert: upsertSpec.execute,
  check: checkSpec.execute as unknown as RecordDeps["check"],
  // kb_record requires Prolog, so the operation runtime always supplies it.
  currentRequirements: (context) =>
    loadCurrentRequirementTexts(context.prolog as PrologPort),
  recorded: (id, context) => recordedRequirement(id, context),
  declarations: (file, requirementId, context, planned) =>
    fileDeclarations(file, requirementId, context, undefined, planned),
  tests: storedTests,
};

function textOf(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/** The firmness, origin, reason, links and tests a requirement has stored. */
export async function recordedRequirement(
  id: string,
  context: OperationContext,
): Promise<RecordedRequirement> {
  const prolog = context.prolog as PrologPort;
  const reads = prologCaptureReads(prolog);
  const stored = (await reads.entity(id, "req")) ?? {};
  const origin = (stored.origin ?? {}) as Record<string, unknown>;
  const symbols = await Promise.all(
    (await reads.implementingSymbols(id)).map((symbolId) =>
      reads.entity(symbolId, "symbol"),
    ),
  );
  const verified = await prolog.query(
    `findall(X, kb_relationship(verified_by, '${escapeAtom(id)}', X), Ids)`,
  );
  const restsOn = Array.isArray(stored.rests_on)
    ? stored.rests_on.filter(
        (entry): entry is string => typeof entry === "string",
      )
    : [];
  return {
    firmness: textOf(stored.firmness),
    originKind: textOf(origin.kind),
    originRef: textOf(origin.ref),
    why: textOf(stored.rationale),
    restsOn,
    code: symbols.flatMap((symbol) => {
      const file = textOf(symbol?.sourceFile);
      const title = textOf(symbol?.title);
      return file !== undefined && title !== undefined
        ? [{ file, symbol: title }]
        : [];
    }),
    tests: verified.success
      ? parseAtomList(verified.bindings.Ids ?? "").map(normalizeEntityId)
      : [],
  };
}

/**
 * The ids in the front matter of every Markdown document under
 * `.kb/requirements`, at any depth; none when the directory is missing.
 */
export function authoredRequirementIds(workspaceRoot: string): Set<string> {
  const ids = new Set<string>();
  const root = path.join(workspaceRoot, ".kb", "requirements");
  let files: string[];
  try {
    files = readdirSync(root, { recursive: true }) as string[];
  } catch {
    return ids;
  }
  for (const file of files) {
    if (!file.endsWith(".md")) continue;
    let text: string;
    try {
      text = readFileSync(path.join(root, file)).toString();
    } catch {
      continue;
    }
    const head = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    const id =
      head === null
        ? undefined
        : /^id:\s*["']?([^"'\s]+)["']?\s*$/m.exec(head[1] as string)?.[1];
    if (id !== undefined) ids.add(id);
  }
  return ids;
}

/**
 * The payload through the same schema validation kb_upsert's own CLI and
 * MCP routes apply before they run it.
 */
function validatedUpsert(payload: UpsertInput): UpsertInput {
  const prepared = prepareOperationInput(
    payload,
    upsertSpec.businessInputSchema,
  );
  if (!prepared.valid)
    throw new InputError(
      "VALIDATION_FAILED",
      `kb_upsert refuses the payload kb_record built from this input: ${prepared.errors.join("; ")}`,
    );
  return prepared.businessInput as UpsertInput;
}

function texts(result: OperationResult): string[] {
  return result.content
    .map((part) => part.text)
    .filter((text): text is string => typeof text === "string");
}

/**
 * A failure after the requirement was written is never offered as
 * retryable: kb_record run again would record the rule a second time under
 * a new id. The failure says which payloads finish the write instead.
 */
function notRetried(error: unknown): never {
  const id = writtenRequirementOf(error);
  const coded = codedErrorOf(error);
  if (
    id === undefined ||
    error instanceof KbRejection ||
    coded?.retryable === false
  )
    throw error;
  const failure = new OperationError(
    coded?.code ?? "OPERATION_FAILED",
    `${coded?.message ?? (error as Error).message} Do not run kb_record again: it would record ${id} a second time under a new id.`,
    false,
  );
  failure.cause = error;
  throw failure;
}

/** The call to send again with `changes` applied to the input it rewrote. */
function recordRetry(
  input: Readonly<Record<string, unknown>>,
  reason: string = RETRY_REASON,
): RetryAction | undefined {
  return retryAction("kb_record", input, reason);
}

function codeWith(
  input: Readonly<Record<string, unknown>>,
  index: number,
  entry: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const code = [...(input.code as readonly unknown[])];
  // The retry stays the planned link the caller asked for.
  const { planned } = code[index] as Readonly<{ planned?: unknown }>;
  code[index] = planned === undefined ? entry : { ...entry, planned };
  return { ...input, code };
}

/** The words that compare two reasons or quotes: case and spacing do not differ. */
function wordsOf(text: string): string {
  // rationale: both sides of every comparison are folded the same way, so
  // folding to upper case instead of lower case compares the same words.
  // Stryker disable next-line MethodExpression
  const folded = text.toLowerCase();
  return folded.replace(/\s+/g, " ").trim();
}

/**
 * What the call carries that the existing requirement does not record: who
 * stated it, their words, the reason, what it rests on, the code linked to
 * it and the test that verifies it. Each is a line of `notRecorded`; the
 * kb_upsert that adds the ones an update can make, and the question only
 * the person can answer for a firm change, follow from them.
 */
export function recordedDifferences(
  existing: RecordedRequirement,
  input: RecordInput,
  id: string,
): Readonly<{
  notRecorded: string[];
  upsert: UpsertInput | undefined;
  approval: Record<string, string> | undefined;
}> {
  const notRecorded: string[] = [];
  const human = input.saidBy !== "agent";
  const kind = human ? "human" : "agent";
  const firmness = human ? "firm" : "default";
  let approval: Record<string, string> | undefined;
  const heldFirmness = existing.firmness ?? "default";
  const heldKind = existing.originKind ?? "agent";
  if (heldKind !== kind || heldFirmness !== firmness) {
    notRecorded.push(
      `saidBy ${input.saidBy}: ${id} is recorded as ${heldFirmness}, origin ${heldKind}`,
    );
    if (human)
      approval = {
        kind: "firm_change",
        about: id,
        ask: `${id} is recorded as ${heldFirmness} (origin ${heldKind}) and the call says the ${input.saidBy} stated it. Ask the person whether it is firm now; if so, record it with their words as origin.ref.`,
      };
  }
  if (
    input.quote !== undefined &&
    (existing.originRef === undefined ||
      wordsOf(existing.originRef) !== wordsOf(input.quote))
  )
    notRecorded.push(
      `quote: ${id} has ${existing.originRef === undefined ? "no origin.ref" : "another origin.ref"}, so the quoted words are not recorded`,
    );
  const whyDiffers =
    existing.why === undefined || wordsOf(existing.why) !== wordsOf(input.why);
  if (whyDiffers)
    notRecorded.push(
      `why: ${id} records ${existing.why === undefined ? "no reason" : "another reason"}`,
    );
  const restsOn = input.restsOn ?? [];
  const missingRestsOn = restsOn.filter(
    (entry) =>
      !existing.restsOn.some((held) => wordsOf(held) === wordsOf(entry)),
  );
  if (missingRestsOn.length > 0)
    notRecorded.push(
      `restsOn: ${missingRestsOn.map((entry) => `"${entry}"`).join(", ")} not recorded`,
    );
  const unlinked = input.code.filter(
    (entry) =>
      !existing.code.some(
        (held) =>
          held.file === entry.file &&
          (entry.symbol === undefined || held.symbol === entry.symbol),
      ),
  );
  for (const entry of unlinked)
    notRecorded.push(
      `code: ${entry.file}${entry.symbol === undefined ? "" : `#${entry.symbol}`} is not linked to ${id}`,
    );
  // A title is the requirement's own field too: an update records it, and on
  // a firm rule only the person's words can change it.
  const renamed =
    input.title !== undefined &&
    existing.title !== undefined &&
    wordsOf(input.title) !== wordsOf(existing.title);
  const retitle = renamed && heldFirmness !== "firm";
  if (renamed) {
    notRecorded.push(`title: ${id} is titled "${existing.title}"`);
    if (!retitle) {
      const ask = `${id} is firm and titled "${existing.title}"; the call passes the title "${input.title}". Ask the person whether to retitle it; if so, send the title with their words as origin.ref.`;
      approval = {
        kind: "firm_change",
        about: id,
        ask: approval === undefined ? ask : `${approval.ask} ${ask}`,
      };
    }
  }
  const held = existing.tests;
  const asked = input.test;
  // rationale: without a test the answer is undefined whichever way the
  // first check goes, so skipping it is equivalent.
  // Stryker disable ConditionalExpression
  const unverified =
    asked !== undefined && held.includes(asked) ? undefined : asked;
  // Stryker restore ConditionalExpression
  if (unverified !== undefined)
    notRecorded.push(`test: ${unverified} does not verify ${id}`);
  const linked = unlinked.filter((entry) => entry.symbol !== undefined);
  const updates =
    linked.length > 0 || unverified !== undefined || whyDiffers || retitle;
  const upsert: UpsertInput | undefined = updates
    ? ({
        type: "req",
        id,
        properties: retitle ? { title: input.title?.trim() } : {},
        ...(whyDiffers ? { why: input.why } : {}),
        ...(linked.length > 0
          ? {
              implementedBy: linked.map((entry) => ({
                sourceFile: entry.file,
                symbol: entry.symbol,
                ...(unverified !== undefined
                  ? { coveredBy: [unverified] }
                  : {}),
              })),
            }
          : {}),
        ...(unverified !== undefined
          ? {
              relationships: [
                { type: "verified_by", from: id, to: unverified },
              ],
            }
          : {}),
      } as unknown as UpsertInput)
    : undefined;
  return { notRecorded, upsert, approval };
}

/**
 * The statement is a current requirement's: it is returned and nothing is
 * written. What the call carries beyond it is listed as not recorded, with
 * the kb_upsert that records what an update can and the question for what
 * only the person can settle, so a difference is never taken as recorded.
 */
export function alreadyRecorded(
  existing: Readonly<{ id: string; title: string; semanticText: string }>,
  recorded: RecordedRequirement,
  input: RecordInput,
  shape: Readonly<Record<string, unknown>>,
): OperationResult<RecordPayload> {
  const statement = existing.semanticText || existing.title;
  const { notRecorded, upsert, approval } = recordedDifferences(
    { ...recorded, title: existing.title },
    input,
    existing.id,
  );
  return {
    content: [
      {
        type: "text",
        text: `${existing.id} already records this statement; nothing was written. ${
          notRecorded.length > 0
            ? `Not recorded: ${notRecorded.join("; ")}. `
            : ""
        }To link more code to it or change it, use kb_upsert on ${existing.id}; to replace it with a different rule, add a supersedes link from the new requirement.`,
      },
    ],
    structuredContent: {
      id: existing.id,
      status: ALREADY_RECORDED,
      preview: { id: existing.id, title: existing.title, statement },
      ...(notRecorded.length > 0 ? { notRecorded } : {}),
      ...(upsert === undefined
        ? {}
        : {
            nextActions: [
              {
                operation: "kb_upsert",
                input: upsert,
                reason: `Records on ${existing.id} what the call carried beyond its statement and ${existing.id} does not have (see notRecorded); send it only for the parts you mean to record.`,
                required: false,
              },
            ],
          }),
      ...(approval === undefined ? {} : { approvalsNeeded: [approval] }),
      ...shape,
    },
  };
}

/** One thing wrong with the input, and the input with it fixed. */
type Problem = Readonly<{
  message: string;
  issue: RejectionIssue;
  fix: (input: Record<string, unknown>) => Record<string, unknown>;
  code?: KbRejection["code"];
}>;

/** One refusal listing every problem, with one retry that fixes them all. */
export function refuseProblems(
  problems: readonly Problem[],
  canonical: Record<string, unknown>,
): void {
  const [first] = problems;
  if (first === undefined) return;
  throw new KbRejection(
    first.code ?? "VALIDATION_FAILED",
    problems.map((problem) => problem.message).join("\n"),
    problems.map((problem) => problem.issue),
    recordRetry(
      problems.reduce((input, problem) => problem.fix(input), canonical),
    ),
  );
}

/**
 * A rule a person stated is firm, and a firm rule is recorded with their
 * words. Kibi does not make them up: the retry holds a placeholder.
 */
function quoteProblem(input: RecordInput): Problem | undefined {
  if (input.saidBy === "agent" || input.quote !== undefined) return undefined;
  return {
    message: `kb_record: a rule stated by the ${input.saidBy} is firm and needs their words as quote (recorded as origin.ref). Send what they said; if the agent chose the rule, saidBy is agent and no quote is needed.`,
    issue: { rule: "record_quote_required", field: "quote" },
    fix: (canonical) => ({
      ...canonical,
      quote: placeholder("the person's words"),
    }),
  };
}

/** What a test value names, and the TEST entities of the files it is about. */
export type TestLookup = Readonly<{
  exists: boolean;
  /** The files looked in: the value when it is a path, else the code's. */
  files: readonly string[];
  tests: readonly string[];
}>;

/** A test value that is a file path, not an id. */
function isPath(value: string): boolean {
  return /[/\\]|\.[A-Za-z0-9]+$/.test(value);
}

/**
 * The TEST entities a file's symbols are executable for or covered by.
 */
async function storedTests(
  value: string,
  input: RecordInput,
  context: OperationContext,
): Promise<TestLookup> {
  const prolog = context.prolog as PrologPort;
  const found = await prolog.query(
    `once(kb_entity('${escapeAtom(value)}', test, _))`,
  );
  if (found.success) return { exists: true, files: [], tests: [] };
  const files = isPath(value)
    ? [codeEntryOfString(value).file.replace(/^\.\//, "")]
    : [...new Set(input.code.map((entry) => entry.file))];
  const symbols = await loadEntitiesPaged(prolog, "symbol");
  const ids = symbols
    .filter((symbol) => files.includes(String(symbol.sourceFile)))
    .map((symbol) => String(symbol.id));
  const tests = new Set<string>();
  for (const id of ids) {
    for (const type of ["executable_for", "covered_by"]) {
      const linked = await prolog.query(
        `findall(T, kb_relationship(${type}, '${escapeAtom(id)}', T), Ts)`,
      );
      for (const test of parseAtomList(linked.bindings.Ts ?? ""))
        tests.add(normalizeEntityId(test));
    }
  }
  return { exists: false, files, tests: [...tests].sort() };
}

/**
 * A test that names no TEST entity is refused with the ones its file has, or
 * how to make one. The retry keeps the link: a placeholder, never removed.
 */
async function testProblem(
  input: RecordInput,
  context: OperationContext,
  deps: RecordDeps,
): Promise<Problem | undefined> {
  const value = input.test;
  if (value === undefined || deps.tests === undefined) return undefined;
  const found = await deps.tests(value, input, context);
  if (found.exists) return undefined;
  // A test value written as a path is itself the file looked in.
  const files = String(quotable(found.files.join(", ")));
  return {
    message: `kb_record: test takes the id of an existing TEST entity, and ${JSON.stringify(quotable(value))} is none. ${
      found.tests.length > 0
        ? `TEST entities linked to ${files}: ${listed(found.tests)}; name the one that verifies this rule.`
        : `No TEST entity is linked to ${files}. Create one first with kb_upsert {type: "test", id: "TEST-<area>-<behavior>", properties: {title, status: "pending"}, document: {body}}, then record with test set to that id.`
    } Do not leave the test out.`,
    issue: { rule: "record_test_unknown", field: "test" },
    fix: (canonical) => ({
      ...canonical,
      test:
        found.tests.length > 0
          ? placeholder(`one of ${listed(found.tests)}`)
          : placeholder("the id of the TEST entity you create first"),
    }),
  };
}

/** A documentation page, by its file name. */
const DOCUMENTATION_PAGE = /\.(?:md|mdx|markdown|rst|adoc)$/i;

/** Whether an entry names no declaration, or a file that may hold none. */
function needsDeclarationCheck(entry: {
  file: string;
  symbol?: string | undefined;
}): boolean {
  return entry.symbol === undefined || DOCUMENTATION_PAGE.test(entry.file);
}

/**
 * Every code entry names a declaration. One that names only a file is
 * refused, never linked to a declaration Kibi picked: the retry carries a
 * placeholder listing the file's declarations, even when there is one.
 */
export async function codeProblems(
  input: RecordInput,
  id: string,
  context: OperationContext,
  deps: RecordDeps,
): Promise<Problem[]> {
  const problems: Problem[] = [];
  for (const [index, entry] of input.code.entries()) {
    if (!needsDeclarationCheck(entry)) continue;
    const page = DOCUMENTATION_PAGE.test(entry.file);
    let declared: FileDeclarations;
    try {
      declared = await deps.declarations(
        entry.file,
        id,
        context,
        entry.planned,
      );
    } catch (error) {
      if (!(error instanceof KbRejection)) throw error;
      // An unreadable schema is no fault of the entry: nothing to rewrite.
      if (error.issues.some((issue) => issue.rule === SCHEMA_ISSUE.rule))
        throw error;
      problems.push({
        message: error.message,
        code: error.code,
        issue: error.issues[0] ?? {
          rule: "record_code_symbol_required",
          field: "code",
        },
        fix: (canonical) =>
          codeWith(canonical, index, {
            file: placeholder("a file in the workspace that implements it"),
            symbol: placeholder("the declaration that implements it"),
          }),
      });
      continue;
    }
    if (page && declared.names.length === 0) {
      problems.push({
        message: `kb_record code[${index}]: ${declared.file} is a documentation page, which has no declaration to link. Record a rule that governs a page without code, naming the page in the statement: kb_upsert {"type":"req","id":"${id}","properties":{"title":"<title>","status":"open","semantic_text":"<the rule>"},"why":"<why>"}; a person's rule also takes properties.origin {"kind":"human","ref":"<their words>"}. Use kb_record when code implements the rule.`,
        issue: { rule: "record_code_symbol_required", field: "code" },
        fix: (canonical) =>
          codeWith(canonical, index, {
            file: placeholder("a file with code that implements it"),
            symbol: placeholder("the declaration that implements it"),
          }),
      });
      continue;
    }
    if (entry.symbol !== undefined) continue;
    if (entry.planned === true && declared.names.length === 0) {
      const unplannable = declared.unplannable === true;
      problems.push({
        message: `kb_record code[${index}] names ${declared.file} without a symbol. ${
          unplannable
            ? "No symbol extractor can read a declaration there."
            : "A planned entry still names the declaration that will implement the rule."
        }`,
        issue: { rule: "record_code_symbol_required", field: "code" },
        fix: (canonical) =>
          codeWith(canonical, index, {
            file: unplannable
              ? placeholder("a source file a symbol extractor reads")
              : entry.file,
            symbol: placeholder("the declaration you will write"),
          }),
      });
      continue;
    }
    problems.push({
      message: `kb_record code[${index}] names ${declared.file} without a symbol, and kb_record never picks the declaration for you. ${
        declared.names.length === 0
          ? "The file has no declaration kb_upsert accepts as an implementedBy link"
          : `Declarations kb_upsert accepts as an implementedBy link: ${listed(declared.names)}`
      }; name the one that implements the rule.`,
      issue: { rule: "record_code_symbol_required", field: "code" },
      fix: (canonical) =>
        codeWith(canonical, index, {
          file: entry.file,
          symbol: symbolChoice(declared.names),
        }),
    });
  }
  return problems;
}

/**
 * kb_upsert's refusal of an implementedBy symbol, with the retry that
 * names each symbol that does not resolve with a placeholder listing
 * the file's declarations.
 */
async function withSymbolRetry(
  error: KbRejection,
  normalized: Readonly<Record<string, unknown>>,
  code: readonly ResolvedRecordCode[],
  id: string,
  context: OperationContext,
  deps: RecordDeps,
): Promise<KbRejection> {
  let retry = normalized;
  for (const [index, entry] of code.entries()) {
    const declared = await deps.declarations(
      entry.file,
      id,
      context,
      entry.planned,
    );
    if (declared.resolves(entry.symbol)) continue;
    retry = codeWith(retry, index, {
      file: declared.unplannable
        ? placeholder("a source file a symbol extractor reads")
        : entry.file,
      symbol: retrySymbol(declared, entry.symbol, symbolChoice),
    });
  }
  return new KbRejection(
    error.code,
    error.message,
    error.issues,
    recordRetry(retry),
  );
}

/** Whether kb_upsert refused for a replaced reason that is neither carried nor dropped. */
function isSupersedeReasonRefusal(error: KbRejection): boolean {
  return error.issues.some(
    (issue) => issue.rule === SUPERSEDE_REASON_ISSUE.rule,
  );
}

/**
 * kb_upsert's refusal of a replaced reason, with the kb_record retry whose
 * why carries each earlier reason after the one sent.
 */
async function withReasonRetry(
  error: KbRejection,
  normalized: Readonly<Record<string, unknown>>,
  upsert: UpsertInput,
  context: OperationContext,
): Promise<KbRejection> {
  const reasons = await supersedeReasons(upsert, {
    prolog: context.prolog as PrologPort,
    workspaceRoot: context.workspaceRoot,
  });
  return new KbRejection(
    error.code,
    error.message,
    error.issues,
    recordRetry({
      ...normalized,
      why: carriedReason(reasons.reason, reasons.gaps),
    }),
  );
}

/**
 * What the call said in another shape, and the canonical input it stands
 * for: nothing for input that was canonical.
 */
export function normalizedShape(
  canonical: Readonly<Record<string, unknown>>,
  applied: readonly string[],
): Readonly<Record<string, unknown>> {
  return applied.length > 0
    ? { normalizedInput: canonical, aliasesApplied: applied }
    : {};
}

/**
 * Close each requirement `input.supersedes` replaces, as kb_supersede does:
 * a superseded requirement that stays open reads as current. Closing a firm
 * one needs the person's words, so a refusal becomes the next step with a
 * placeholder for them instead of failing the write that stands.
 */
export async function closeReplaced(
  input: Pick<RecordInput, "supersedes" | "quote" | "saidBy">,
  context: OperationContext,
  deps: Pick<RecordDeps, "upsert">,
): Promise<readonly unknown[]> {
  const steps: unknown[] = [];
  const words = input.saidBy !== "agent" ? input.quote : undefined;
  for (const old of input.supersedes ?? []) {
    const close = (ref: string): UpsertInput => ({
      type: "req",
      id: old,
      properties: {
        status: "closed",
        ...(ref === "" ? {} : { origin: { kind: "human", ref } }),
      },
    });
    const attempt = async (ref: string): Promise<void> => {
      await deps.upsert(validatedUpsert(close(ref)), context);
    };
    try {
      // The old origin stays unless closing a firm requirement needs words.
      await attempt("").catch(async (error: unknown) => {
        if (!(error instanceof KbRejection) || words === undefined) throw error;
        await attempt(words);
      });
    } catch (error) {
      if (!(error instanceof KbRejection)) throw error;
      steps.push({
        operation: "kb_upsert",
        input: close(`<the person's words that end ${old}>`),
        reason: `${old} is replaced but stays open: ${error.message.split("\n")[0]} Close it with the person's words so it no longer reads as current.`,
        required: true,
      });
    }
  }
  return steps;
}

/**
 * The files kb_check is asked about: each once, in the order the code names
 * them, as workspace-relative paths whatever spelling the call used.
 */
export function checkedFiles(
  workspaceRoot: string,
  code: readonly { file: string }[],
): string[] {
  return [
    ...new Set(
      code.map(
        (entry) =>
          normalizeRepoRelativePath(workspaceRoot, entry.file) ?? entry.file,
      ),
    ),
  ];
}

/**
 * kb_record: translate the input into one kb_upsert payload and run it
 * through kb_upsert; a committed write is then judged by kb_check
 * changed:true over the recorded code. dryRun:true returns the payload and
 * kb_upsert's dry run of it, and writes nothing.
 *
 * The input may be written in another shape than the one kb_record
 * advertises (see normalizeRecordInput); the result then shows the
 * canonical input it recorded. A statement that is a current requirement's
 * is returned, not recorded again.
 */
export async function executeRecord(
  raw: RecordInput,
  context: OperationContext,
  deps: RecordDeps = RECORD_DEPS,
): Promise<OperationResult<RecordPayload>> {
  assertCallHoldsNoSecret(
    "kb_record",
    raw as unknown as Record<string, unknown>,
  );
  const normalizedRaw = normalizeRecordInput(
    raw as unknown as Record<string, unknown>,
  );
  return recordNormalized(normalizedRaw, context, deps).then(
    (result) => withReadings(result, [], normalizedRaw.input),
    (error: unknown) => {
      // A retry that does not carry all that was sent names what it leaves.
      // Only a KbRejection carries a retry, so only one is ever rewritten.
      const refused = error as KbRejection;
      const sent = { ...normalizedRaw.input, ...normalizedRaw.discarded };
      const offered = refused.retry && {
        ...refused.retry,
        input: withoutSchemaPlanned(refused.retry.input, context.workspaceRoot),
      };
      const unplanned = offered?.input !== refused.retry?.input;
      const judged = leftOutOfRetry(
        sent,
        unplanned ? offered : refused.retry,
        refused.message,
      );
      if (judged.retry === refused.retry) throw error;
      throw new KbRejection(
        refused.code,
        judged.line === undefined
          ? refused.message
          : `${refused.message}\n${judged.line}`,
        refused.issues,
        judged.retry,
      );
    },
  );
}

async function recordNormalized(
  normalizedRaw: NormalizedInput,
  context: OperationContext,
  deps: RecordDeps,
): Promise<OperationResult<RecordPayload>> {
  const canonical = settledInput<Record<string, unknown>>(normalizedRaw);
  const applied = [...normalizedRaw.applied];
  assertRecordFields(canonical);
  const input = canonical as unknown as RecordInput;
  const key = statementKey(input.statement);
  const existing = (
    await deps.currentRequirements(context).catch(() => [])
  ).find(
    (requirement) =>
      key !== "" &&
      statementKey(requirement.semanticText || requirement.title) === key,
  );
  if (existing !== undefined)
    return alreadyRecorded(
      existing,
      await deps.recorded(existing.id, context).catch(() => NOTHING_RECORDED),
      input,
      applied.length > 0 ? { aliasesApplied: applied } : {},
    );
  // The id is read only when a code entry needs it to list its file's
  // declarations; a refusal for the quote alone reads nothing.
  let recordId: string | undefined;
  const ensureId = async (): Promise<string> => {
    recordId ??= await freeRecordId(
      input.title ?? input.statement,
      deps.exists(context),
    );
    return recordId;
  };
  const quote = quoteProblem(input);
  const test = await testProblem(input, context, deps);
  refuseProblems(
    [
      ...(quote === undefined ? [] : [quote]),
      ...(test === undefined ? [] : [test]),
      ...(input.code.some(needsDeclarationCheck)
        ? await codeProblems(input, await ensureId(), context, deps)
        : []),
    ],
    canonical,
  );
  const id = await ensureId();
  // Every entry names its symbol now.
  const code = input.code as readonly ResolvedRecordCode[];
  const shape = normalizedShape(canonical, applied);
  const payload = recordUpsertPayload({ ...input, code }, id);
  const upsertInput = validatedUpsert(
    input.dryRun === true ? { ...payload, dryRun: true } : payload,
  );
  const result = await deps
    .upsert(upsertInput, context)
    .catch(async (error: unknown) => {
      if (!(error instanceof KbRejection)) return notRetried(error);
      // kb_upsert's own retry is for a payload the caller did not send.
      const refusal =
        error.retry === undefined
          ? error
          : new KbRejection(error.code, error.message, error.issues);
      if (isSupersedeReasonRefusal(refusal))
        throw await withReasonRetry(
          refusal,
          canonical,
          upsertInput,
          context,
        ).catch(() => refusal);
      throw isUnresolvedSymbol(refusal)
        ? await withSymbolRetry(
            refusal,
            canonical,
            code,
            id,
            context,
            deps,
          ).catch(() => refusal)
        : refusal;
    });
  const written = result.structuredContent as UpsertPayload;
  if (input.dryRun === true) {
    const preview = written as unknown as Record<string, unknown>;
    // Said before the write, while the title can still be passed.
    const long = titleLongWarning(id, String(payload.properties.title));
    return {
      content: [
        {
          type: "text",
          text: `kb_record ${id} is this kb_upsert payload: ${JSON.stringify(payload)}`,
        },
        ...(long === undefined ? [] : [{ type: "text" as const, text: long }]),
        ...result.content,
      ],
      structuredContent: {
        id,
        upsert: payload,
        ...shape,
        dryRun: true,
        preview,
        ...(long === undefined ? {} : { warnings: [long] }),
        valid: preview.valid !== false,
        ...(Array.isArray(preview.errors) ? { errors: preview.errors } : {}),
        skippedEffects: ["kb-write", "workspace-write"],
      },
    };
  }
  const closing = await closeReplaced(input, context, deps);
  const files = checkedFiles(context.workspaceRoot, code);
  // The write's own next steps and approvals are the result's, once.
  const { nextActions, approvalsNeeded, ...record } = written;
  const steps = {
    ...(written.status !== undefined ? { status: written.status } : {}),
    nextActions: distinctActions([...(nextActions ?? []), ...closing]),
    ...(approvalsNeeded?.length ? { approvalsNeeded } : {}),
  };
  let verdict: OperationResult<ChangedCheckContent>;
  try {
    verdict = await deps.check({ changed: true, sourceFiles: files }, context);
  } catch (error) {
    // The write stands, so the call succeeded: a retry would record the rule
    // again under a new id. The verdict is reported as unavailable instead.
    const verdictError = `${id} was written by kb_upsert; kb_check changed:true failed after it: ${error instanceof Error ? error.message : String(error)}. Do not record the rule again; run kb_check with changed:true for ${files.join(", ")} to get the verdict.`;
    return {
      content: [
        { type: "text", text: `Recorded ${id} through kb_upsert.` },
        ...result.content,
        { type: "text", text: verdictError },
      ],
      structuredContent: {
        id,
        upsert: payload,
        ...shape,
        written: record,
        verdictError,
        ...steps,
      },
    };
  }
  const gate = verdict.structuredContent as ChangedCheckContent;
  return {
    content: [
      { type: "text", text: `Recorded ${id} through kb_upsert.` },
      ...result.content,
      { type: "text", text: texts(verdict).join("\n") },
    ],
    structuredContent: {
      id,
      upsert: payload,
      ...shape,
      written: record,
      verdict: gate,
      commitAllowed: gate.commitAllowed,
      ...steps,
    },
  };
}
