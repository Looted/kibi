import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import {
  InputError,
  KbRejection,
  OperationError,
  codedErrorOf,
} from "../../cli-errors.js";
import { prepareOperationInput } from "../../cli-validate.js";
import type { ChangedCheckContent } from "../../public/operations/changed-check.js";
import { loadCurrentRequirementTexts } from "../../public/operations/discovery-entities.js";
import {
  RETRY_REASON,
  type RetryAction,
  placeholder,
  retryAction,
} from "../../public/operations/input-recovery.js";
import type {
  OperationContext,
  PrologPort,
} from "../../public/operations/runtime-types.js";
import { checkSpec } from "../../public/operations/specs/check.js";
import { upsertSpec } from "../../public/operations/specs/upsert.js";
import type { OperationResult } from "../../public/operations/types.js";
import { prologCaptureReads } from "./capture.js";
import {
  type FileDeclarations,
  fileDeclarations,
  isUnresolvedSymbol,
  listed,
  symbolChoice,
  writtenRequirementOf,
} from "./implemented-by.js";
import { normalizeRecordInput } from "./record-input.js";
import {
  type RecordInput,
  type ResolvedRecordCode,
  type ResolvedRecordInput,
  assertRecordFields,
  freeRecordId,
  recordUpsertPayload,
  statementKey,
} from "./record.js";
import type { UpsertInput, UpsertPayload } from "./types.js";

/** The status of a result whose statement a current requirement already has. */
export const ALREADY_RECORDED = "already_recorded";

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
  /** The declarations of a file that kb_upsert accepts as implementedBy. */
  declarations: (
    file: string,
    requirementId: string,
    context: OperationContext,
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
  declarations: (file, requirementId, context) =>
    fileDeclarations(file, requirementId, context),
};

/**
 * The ids in the front matter of every Markdown document under
 * `.kb/requirements`, at any depth; none when the directory is missing.
 */
export function authoredRequirementIds(workspaceRoot: string): Set<string> {
  const ids = new Set<string>();
  const root = path.join(workspaceRoot, ".kb", "requirements");
  let files: string[];
  try {
    files = readdirSync(root, { recursive: true, encoding: "utf8" });
  } catch {
    return ids;
  }
  for (const file of files) {
    if (!file.endsWith(".md")) continue;
    let text: string;
    try {
      text = readFileSync(path.join(root, file), "utf8");
    } catch {
      continue;
    }
    const head = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? "";
    const id = /^id:\s*["']?([^"'\s]+)["']?\s*$/m.exec(head)?.[1];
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
  code[index] = entry;
  return { ...input, code };
}

/**
 * The statement is a current requirement's: it is returned and nothing is
 * written. The caller links more code or changes it through kb_upsert.
 */
function alreadyRecorded(
  existing: Readonly<{ id: string; title: string; semanticText: string }>,
  shape: Readonly<Record<string, unknown>>,
): OperationResult<RecordPayload> {
  const statement = existing.semanticText || existing.title;
  return {
    content: [
      {
        type: "text",
        text: `${existing.id} already records this statement; nothing was written. To link more code to it or change it, use kb_upsert on ${existing.id}; to replace it with a different rule, add a supersedes link from the new requirement.`,
      },
    ],
    structuredContent: {
      id: existing.id,
      status: ALREADY_RECORDED,
      preview: { id: existing.id, title: existing.title, statement },
      ...shape,
    },
  };
}

/**
 * A rule a person stated is firm, and a firm rule is recorded with their
 * words. Kibi does not make them up: the retry holds a placeholder.
 */
function assertQuote(input: RecordInput, canonical: Record<string, unknown>) {
  if (input.saidBy === "agent" || input.quote !== undefined) return;
  throw new KbRejection(
    "VALIDATION_FAILED",
    `kb_record: a rule stated by the ${input.saidBy} is firm and needs their words as quote (recorded as origin.ref). Send what they said; if the agent chose the rule, saidBy is agent and no quote is needed.`,
    [{ rule: "record_quote_required", field: "quote" }],
    recordRetry({ ...canonical, quote: placeholder("the person's words") }),
  );
}

/** A code entry that names no symbol gets the file's only declaration. */
async function resolveCode(
  input: RecordInput,
  canonical: Record<string, unknown>,
  id: string,
  context: OperationContext,
  deps: RecordDeps,
  applied: string[],
): Promise<ResolvedRecordCode[]> {
  const code: ResolvedRecordCode[] = [];
  for (const [index, entry] of input.code.entries()) {
    if (entry.symbol !== undefined) {
      code.push({ file: entry.file, symbol: entry.symbol });
      continue;
    }
    let declared: FileDeclarations;
    try {
      declared = await deps.declarations(entry.file, id, context);
    } catch (error) {
      if (!(error instanceof KbRejection)) throw error;
      throw new KbRejection(
        error.code,
        error.message,
        error.issues,
        recordRetry(
          codeWith(canonical, index, {
            file: placeholder("a file in the workspace that implements it"),
            symbol: placeholder("the declaration that implements it"),
          }),
        ),
      );
    }
    const [only] = declared.names;
    if (declared.names.length !== 1)
      throw new KbRejection(
        "VALIDATION_FAILED",
        `kb_record code[${index}] names ${declared.file} without a symbol, and ${
          declared.names.length === 0
            ? "it has no declaration kb_upsert accepts as an implementedBy link"
            : `it has ${declared.names.length} declarations kb_upsert accepts as an implementedBy link; name the one that implements the rule. Candidates: ${listed(declared.names)}`
        }.`,
        [{ rule: "record_code_symbol_required", field: "code" }],
        recordRetry(
          codeWith(canonical, index, {
            file: entry.file,
            symbol: symbolChoice(declared.names),
          }),
        ),
      );
    applied.push(
      `code[${index}]: ${declared.file} declares only ${only}, so that is the symbol`,
    );
    code.push({ file: entry.file, symbol: only as string });
  }
  return code;
}

/**
 * kb_upsert's refusal of an implementedBy symbol, with the retry that
 * names each symbol that does not resolve: the file's only declaration, or
 * a placeholder listing its candidates.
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
    const declared = await deps.declarations(entry.file, id, context);
    if (declared.resolves(entry.symbol)) continue;
    retry = codeWith(retry, index, {
      file: entry.file,
      symbol: symbolChoice(declared.names),
    });
  }
  return new KbRejection(
    error.code,
    error.message,
    error.issues,
    recordRetry(retry),
  );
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
  const normalizedRaw = normalizeRecordInput(
    raw as unknown as Record<string, unknown>,
  );
  const canonical = normalizedRaw.input;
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
      applied.length > 0 ? { aliasesApplied: applied } : {},
    );
  assertQuote(input, canonical);
  const id = await freeRecordId(input.statement, deps.exists(context));
  const code = await resolveCode(input, canonical, id, context, deps, applied);
  const normalized = { ...canonical, code };
  // What the call said in another shape, and the canonical input it stands for.
  const shape =
    applied.length > 0
      ? { normalizedInput: normalized, aliasesApplied: applied }
      : {};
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
      throw isUnresolvedSymbol(refusal)
        ? await withSymbolRetry(
            refusal,
            normalized,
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
    return {
      content: [
        {
          type: "text",
          text: `kb_record ${id} is this kb_upsert payload: ${JSON.stringify(payload)}`,
        },
        ...result.content,
      ],
      structuredContent: {
        id,
        upsert: payload,
        ...shape,
        dryRun: true,
        preview,
        valid: preview.valid !== false,
        ...(Array.isArray(preview.errors) ? { errors: preview.errors } : {}),
        skippedEffects: ["kb-write", "workspace-write"],
      },
    };
  }
  const files = [...new Set(code.map((entry) => entry.file))];
  // The write's own next steps and approvals are the result's, once.
  const { nextActions, approvalsNeeded, ...record } = written;
  const steps = {
    ...(written.status !== undefined ? { status: written.status } : {}),
    nextActions: nextActions ?? [],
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
