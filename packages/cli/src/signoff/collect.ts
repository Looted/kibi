import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import {
  type Assumption,
  EVIDENCE_KIND,
  LEVEL_KIND,
  RULE_CHANGE_KIND,
  SUPERSEDE_KIND,
  assumptionRollbackText,
  assumptionSubject,
  openAssumptions,
} from "@getkibi/agent-core/assumptions";
import {
  codeOriginOf,
  describeCodeOrigin,
} from "@getkibi/agent-core/code-drift";
import { waitingContradictions } from "@getkibi/agent-core/decision-guard";
import {
  FIRM_EDIT_REVIEWS_DIR,
  parseFirmEditReceipt,
  readRequirementStatement,
} from "@getkibi/agent-core/firm-edit-review";
import { kibiLevelInSettings } from "@getkibi/agent-core/kibi-level";
import {
  linkedCodeOf,
  supersedingRequirement,
} from "@getkibi/agent-core/knowledge-index";
import { loadKnowledgeIndex } from "@getkibi/agent-core/knowledge-index";
import {
  EVIDENCE_LEVELS,
  evidenceFloor,
} from "@getkibi/agent-core/level-guard";
import { isRetiredStatus } from "@getkibi/agent-core/snippets";
import { UNAPPROVED_REQUIREMENT_KIND } from "@getkibi/agent-core/unapproved-requirements";
import { InputError } from "../cli-errors.js";
import { effectiveFirmness } from "../decision-firmness.js";
import {
  type ExtractedEntity,
  extractFromMarkdownString,
} from "../extractors/markdown.js";
import { planUnapprovedAgentMusts } from "../operations/migration/evidence-floor.js";
import { SCHEMA6_MIGRATION_ORIGIN_REF } from "../public/entity-origin.js";
import { APPROVAL_FLOOR_SCHEMA_VERSION } from "../public/operations/evidence-floor.js";
import { readAllShards } from "../relationships/shards.js";
import { readKbManifest } from "../utils/kb-manifest.js";
import {
  type DecisionApproval,
  approvalFor,
  readIndexApprovals,
  readWorkspaceApprovals,
} from "./decision-approvals.js";
import {
  SIGNOFF_VERSION,
  type SignoffChange,
  type SignoffDecision,
  type SignoffFirmEditReview,
  type SignoffFirmness,
  type SignoffLevel,
  type SignoffProof,
  type SignoffQuestion,
  type SignoffQuestionInput,
  type SignoffQuestions,
  type SignoffRequirement,
  type SignoffStatementRef,
  type SignoffSummary,
} from "./model.js";

const REQUIREMENTS_DIR = ".kb/requirements";
const SCENARIOS_DIR = ".kb/scenarios";
const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";

export type SignoffScope = "staged" | "working";

/** Changed code symbols per requirement they implement. */
export type AffectedRequirements = ReadonlyMap<string, readonly string[]>;

export type SignoffCollectDeps = Readonly<{
  /** Run git in the workspace and return stdout; throws on failure. */
  git?: (args: readonly string[]) => string;
  /** Requirements the changed code implements, from the impact analysis. */
  loadAffected?: (scope: SignoffScope) => Promise<AffectedRequirements>;
  /** Proof rows by requirement id, from coverage. */
  loadProof?: () => Promise<ReadonlyMap<string, SignoffProof>>;
  now?: () => Date;
}>;

function gitRunner(workspaceRoot: string) {
  return (args: readonly string[]): string =>
    execFileSync("git", [...args], {
      cwd: workspaceRoot,
      encoding: "utf8",
      // rationale: stdio only decides whether git's own stderr reaches the
      // terminal; the captured stdout and the thrown error are the same.
      // Stryker disable next-line ArrayDeclaration
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 64 * 1024 * 1024,
    });
}

function tryGit(
  git: (args: readonly string[]) => string,
  args: readonly string[],
): string | undefined {
  try {
    return git(args);
  } catch {
    // A failed git command reads as no output.
  }
  return undefined;
}

/** The entity a document holds; missing or unparsable content has none. */
function parseEntity(
  content: string | undefined,
  filePath: string,
): ExtractedEntity | undefined {
  try {
    // Missing content throws like unparsable content does.
    return extractFromMarkdownString(content as string, filePath).entity;
  } catch {
    // No entity.
  }
  return undefined;
}

function flat(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** The requirement's statement: its semantic text, else its title. */
export function requirementStatement(entity: ExtractedEntity): string {
  return flat(entity.semantic_text ?? entity.title);
}

function firmnessOf(entity: ExtractedEntity): SignoffFirmness | undefined {
  return effectiveFirmness(entity.type, entity.firmness, entity.origin);
}

function statementRef(entity: ExtractedEntity): SignoffStatementRef {
  const firmness = firmnessOf(entity);
  return {
    id: entity.id,
    title: flat(entity.title),
    statement: requirementStatement(entity),
    ...(firmness ? { firmness } : {}),
  };
}

type ChangedFile = Readonly<{ status: "A" | "M" | "D"; file: string }>;

/** Requirement documents the change adds, modifies or deletes. */
function changedRequirementFiles(
  git: (args: readonly string[]) => string,
  scope: SignoffScope,
  base: string,
): ChangedFile[] {
  const args =
    scope === "staged"
      ? ["diff", "--cached", "--name-status", "--no-renames", base]
      : ["diff", "--name-status", "--no-renames", base];
  const output = git([...args, "--", REQUIREMENTS_DIR]);
  const files: ChangedFile[] = [];
  for (const line of output.split("\n")) {
    const [status, file] = line.split("\t");
    if (!file?.endsWith(".md")) continue;
    if (status === "A" || status === "M" || status === "D") {
      files.push({ status, file });
    }
  }
  if (scope === "working") {
    const untracked = git([
      "ls-files",
      "--others",
      "--exclude-standard",
      "--",
      REQUIREMENTS_DIR,
    ]);
    for (const file of untracked.split("\n")) {
      if (file.endsWith(".md")) files.push({ status: "A", file });
    }
  }
  return files.sort((left, right) => left.file.localeCompare(right.file));
}

function currentContent(
  workspaceRoot: string,
  git: (args: readonly string[]) => string,
  scope: SignoffScope,
  file: string,
): string | undefined {
  if (scope === "staged") return tryGit(git, ["show", `:${file}`]);
  try {
    return readFileSync(path.join(workspaceRoot, file), "utf8");
  } catch {
    // A file listed but gone from the working tree has no content.
  }
  return undefined;
}

/** Requirement entities in the working tree, read once by id. */
function workspaceRequirements(workspaceRoot: string) {
  let byId: Map<string, ExtractedEntity> | undefined;
  return (id: string): ExtractedEntity | undefined => {
    // rationale: the cache only saves re-reading documents that do not
    // change while a view is collected.
    // Stryker disable next-line ConditionalExpression
    if (byId === undefined) {
      byId = new Map();
      const dir = path.join(workspaceRoot, REQUIREMENTS_DIR);
      if (existsSync(dir)) {
        for (const entry of readdirSync(dir)) {
          if (!entry.endsWith(".md")) continue;
          const file = path.join(dir, entry);
          const entity = parseEntity(readFileSync(file).toString(), file);
          if (entity !== undefined) byId.set(entity.id, entity);
        }
      }
    }
    return byId.get(id);
  };
}

function scenarioTitle(workspaceRoot: string, id: string): string {
  const file = path.join(workspaceRoot, SCENARIOS_DIR, `${id}.md`);
  if (!/^SCEN-[A-Za-z0-9._-]+$/.test(id) || !existsSync(file)) return id;
  return flat(parseEntity(readFileSync(file, "utf8"), file)?.title ?? id);
}

function readRelationships(workspaceRoot: string) {
  try {
    return readAllShards(path.join(workspaceRoot, ".kb"));
  } catch {
    // rationale: a record that is not a relationship matches no edge, so a
    // non-empty fallback reads the same as none.
    // Stryker disable next-line ArrayDeclaration
    return [];
  }
}

/**
 * The firm-edit receipts the change adds or rewrites, by requirement id, in
 * the path order git lists them: by source file, then symbol.
 */
function changedFirmEditReviews(
  workspaceRoot: string,
  git: (args: readonly string[]) => string,
  scope: SignoffScope,
  base: string,
): Map<string, SignoffFirmEditReview[]> {
  const args =
    scope === "staged"
      ? [
          "diff",
          "--cached",
          "--name-only",
          "--no-renames",
          "--diff-filter=AM",
          base,
        ]
      : ["diff", "--name-only", "--no-renames", "--diff-filter=AM", base];
  const files = git([...args, "--", FIRM_EDIT_REVIEWS_DIR]).split("\n");
  if (scope === "working")
    files.push(
      ...git([
        "ls-files",
        "--others",
        "--exclude-standard",
        "--",
        FIRM_EDIT_REVIEWS_DIR,
      ]).split("\n"),
    );
  const byRequirement = new Map<string, SignoffFirmEditReview[]>();
  for (const file of [...new Set(files)].filter((name) =>
    name.endsWith(".json"),
  )) {
    const content = currentContent(workspaceRoot, git, scope, file);
    const receipt = parseFirmEditReceipt(content);
    if (receipt === undefined) continue;
    const list = byRequirement.get(receipt.requirementId) ?? [];
    list.push({
      symbol: receipt.symbol,
      sourceFile: receipt.sourceFile,
      verdict: receipt.verdict,
      note: flat(receipt.note),
      ...(receipt.requestQuote
        ? { requestQuote: flat(receipt.requestQuote) }
        : {}),
    });
    byRequirement.set(receipt.requirementId, list);
  }
  return byRequirement;
}

/** A settings file's text, or undefined when there is none. */
type SettingsReader = (file: string) => string | undefined;

/**
 * The level the settings files hold: `kibi.level` in the root package.json,
 * or `level` in `.kb/setup.json` when there is no root package.json.
 */
function levelOf(read: SettingsReader): {
  level: string;
  setting: string;
  set: boolean;
} {
  const manifest = read("package.json");
  const resolved =
    manifest !== undefined
      ? // rationale: kibiLevelInSettings reads any source other than
        // "setup.json" as a package.json, so an emptied label reads the same.
        // Stryker disable next-line StringLiteral
        kibiLevelInSettings(manifest, "package.json")
      : kibiLevelInSettings(read(".kb/setup.json"), "setup.json");
  return {
    level: resolved.level,
    setting:
      manifest !== undefined
        ? "kibi.level in package.json"
        : "level in .kb/setup.json",
    set: resolved.source !== "default",
  };
}

/**
 * The project's Kibi level in the reviewed scope (the index for staged
 * changes, the working tree otherwise), and the level at the base commit
 * when the change moves it.
 */
export function signoffLevel(
  workspaceRoot: string,
  git: (args: readonly string[]) => string,
  scope: SignoffScope,
  hasBase: boolean,
  baseRef = "HEAD",
): { level: SignoffLevel; decision?: SignoffDecision } {
  const now = levelOf((file) =>
    currentContent(workspaceRoot, git, scope, file),
  );
  const level = {
    level: now.level,
    setting: now.set ? now.setting : "the default",
  };
  if (!hasBase) return { level };
  const before = levelOf((file) => tryGit(git, ["show", `${baseRef}:${file}`]));
  if (before.level === now.level) return { level };
  return {
    level: { ...level, previous: before.level },
    decision: {
      kind: "level",
      from: before.level,
      to: now.level,
      setting: now.setting,
    },
  };
}

/** A requirement's evidence floor, as kibi check computes it. */
function floorOf(entity: ExtractedEntity): number {
  return EVIDENCE_LEVELS.indexOf(
    evidenceFloor({
      required_evidence: entity.required_evidence,
      firmness: entity.firmness,
      originKind: entity.origin?.kind,
      approvedBy: entity.origin?.approved_by,
    }),
  );
}

/**
 * What kibi migrate does to a legacy requirement: a document that declared
 * no floor, and is neither firm nor approved, gets the migration origin and
 * a pinned required_evidence. A document that declared a floor, or was firm,
 * is never exempt, so a move cannot be used to lower one.
 */
function pinnedByMigration(
  before: ExtractedEntity,
  after: ExtractedEntity,
): boolean {
  return (
    before.required_evidence === undefined &&
    before.firmness !== "firm" &&
    before.origin?.approved_by === undefined &&
    after.origin?.kind === "migration" &&
    after.origin.ref === SCHEMA6_MIGRATION_ORIGIN_REF
  );
}

/**
 * The decision a rewrite of a requirement asks for when its evidence floor
 * is now lower than at the base commit; undefined otherwise.
 */
export function loweredFloorDecision(
  before: ExtractedEntity,
  after: ExtractedEntity,
): SignoffDecision | undefined {
  const from = floorOf(before);
  const to = floorOf(after);
  if (to >= from) return undefined;
  return {
    kind: "evidence",
    requirementId: after.id,
    title: flat(after.title),
    from: EVIDENCE_LEVELS[from] as string,
    to: EVIDENCE_LEVELS[to] as string,
  };
}

type RequirementStatus = { id: string; status?: string };

/**
 * Whether a requirement is retired, and whether a change retires it now. A
 * closed requirement is done and still governs, unless a current requirement
 * supersedes it; one that kept its status is not newly retired by a
 * supersede written elsewhere.
 */
function retirementOf(workspaceRoot: string) {
  const superseded = (id: string) =>
    supersedingRequirement(workspaceRoot, id) !== undefined;
  const retired = (entity: RequirementStatus) =>
    isRetiredStatus(entity.status) ||
    (entity.status === "closed" && superseded(entity.id));
  const retiredNow = (
    entity: RequirementStatus,
    before: ExtractedEntity | undefined,
  ) =>
    retired(entity) &&
    (before === undefined ||
      !(
        isRetiredStatus(before.status) ||
        (before.status === entity.status && superseded(entity.id))
      ));
  return { retired, retiredNow };
}

/**
 * The decisions only the person makes in the reviewed scope against the base
 * commit: a moved Kibi level, and each requirement whose evidence floor the
 * change lowers. `kibi signoff` lists them and `kibi check --staged` blocks
 * the commit until each has a recorded approval.
 */
export function collectDecisions(
  workspaceRoot: string,
  scope: SignoffScope,
  deps: Readonly<{
    git?: (args: readonly string[]) => string;
    /** The commit or tree the change is read against; HEAD by default. */
    base?: string;
    /**
     * Requirement files that the change moves into .kb from a legacy
     * location (kibi migrate). Such a file is compared with its committed
     * content like any other; only the floor kibi migrate itself pins on a
     * document that declared none is not a decision.
     */
    relocated?: readonly string[];
  }> = {},
): SignoffDecision[] {
  const git = deps.git ?? gitRunner(workspaceRoot);
  if (!headExists(git)) return [];
  const base = deps.base ?? "HEAD";
  const decisions: SignoffDecision[] = [];
  const level = signoffLevel(workspaceRoot, git, scope, true, base);
  if (level.decision) decisions.push(level.decision);
  const { retiredNow } = retirementOf(workspaceRoot);
  // A requirement is compared with itself by id, so moving its document
  // (a delete and an add) is judged like an edit in place.
  const before = new Map<string, ExtractedEntity>();
  const after = new Map<string, ExtractedEntity>();
  const relocatedIds = new Set<string>();
  for (const { status, file } of changedRequirementFiles(git, scope, base)) {
    const isRelocated = deps.relocated?.includes(file) === true;
    // rationale: an added document is absent at the base, so reading it there
    // yields no entity; the guard only skips that git call.
    // Stryker disable next-line ConditionalExpression,StringLiteral
    if (status !== "A") {
      const entity = parseEntity(
        tryGit(git, ["show", `${base}:${file}`]),
        file,
      );
      if (entity?.type === "req") before.set(entity.id, entity);
    }
    // rationale: a deleted document has no current content, so reading it
    // yields no entity; the guard only skips that read.
    // Stryker disable next-line ConditionalExpression,StringLiteral
    if (status !== "D") {
      const entity = parseEntity(
        currentContent(workspaceRoot, git, scope, file),
        file,
      );
      if (entity?.type === "req") {
        after.set(entity.id, entity);
        if (isRelocated) relocatedIds.add(entity.id);
      }
    }
  }
  for (const [id, entity] of after) {
    const earlier = before.get(id);
    if (earlier === undefined || retiredNow(entity, earlier)) continue;
    if (relocatedIds.has(id) && pinnedByMigration(earlier, entity)) continue;
    const lowered = loweredFloorDecision(earlier, entity);
    if (lowered) decisions.push(lowered);
  }
  return decisions;
}

/**
 * The decisions of the change being made: those of the working tree against
 * HEAD, else, once it is committed, of the branch against its default branch.
 */
export function collectChangeDecisions(
  workspaceRoot: string,
): SignoffDecision[] {
  const git = gitRunner(workspaceRoot);
  // The base is HEAD while anything is uncommitted.
  return collectDecisions(workspaceRoot, "working", {
    git,
    base: resolveWorkingBase(git),
  });
}

function headExists(git: (args: readonly string[]) => string): boolean {
  return (
    tryGit(git, ["rev-parse", "--verify", "--quiet", "HEAD"]) !== undefined
  );
}

const DEFAULT_BASE_CANDIDATES = [
  "origin/develop",
  "develop",
  "origin/main",
  "main",
  "origin/master",
  "master",
] as const;

/**
 * When reviewing a clean working tree on a branch ahead of a default branch,
 * compare against the merge base so committed changes (such as a Kibi level
 * flip or lowered floor) still surface at signoff.
 */
function resolveWorkingBase(git: (args: readonly string[]) => string): string {
  const status = tryGit(git, ["status", "--porcelain"]);
  if (status === undefined || status.trim() !== "") return "HEAD";
  const head = tryGit(git, ["rev-parse", "HEAD"])?.trim();
  if (!head) return "HEAD";
  for (const ref of DEFAULT_BASE_CANDIDATES) {
    const mergeBase = tryGit(git, ["merge-base", "HEAD", ref])?.trim();
    if (mergeBase && mergeBase !== head) return mergeBase;
  }
  return "HEAD";
}

/** Each decision with the person's recorded approval of it, when there is one. */
function withApprovals(
  decisions: readonly SignoffDecision[],
  approvals: readonly DecisionApproval[],
): SignoffDecision[] {
  return decisions.map((decision) => {
    const approval = approvalFor(approvals, decision);
    return approval === undefined
      ? decision
      : {
          ...decision,
          approval: {
            approvedBy: approval.approvedBy,
            ref: flat(approval.ref),
            recordedAt: approval.recordedAt,
          },
        };
  });
}

/** How the person confirms an assumption of each kind. */
function assumptionConfirmation(record: Assumption): string {
  if (record.kind === LEVEL_KIND || record.kind === EVIDENCE_KIND)
    return "say so: your words are recorded with kibi signoff --approve";
  if (record.kind === RULE_CHANGE_KIND || record.kind === SUPERSEDE_KIND)
    return `say so: a requirement that supersedes ${record.requirementId} with your words`;
  if (record.kind === UNAPPROVED_REQUIREMENT_KIND)
    return `say so: your approval is recorded in the origin of ${record.requirementId}`;
  return `say so: a "holds" verdict with your words, or a requirement that supersedes ${record.requirementId}`;
}

/**
 * The must requirements an agent wrote that production code implements and no
 * person approved within the grace period (schema 15 on), which `kibi check`
 * blocks on until a person approves them.
 */
function unapprovedRows(
  workspaceRoot: string,
  now: Date,
): Pick<SignoffSummary, "unapproved"> {
  const schema = readKbManifest(workspaceRoot)?.schemaVersion;
  if (schema === undefined || schema < APPROVAL_FLOOR_SCHEMA_VERSION) return {};
  const waiting = planUnapprovedAgentMusts(workspaceRoot, now.toISOString());
  const symbols = Object.values(loadKnowledgeIndex(workspaceRoot).files).flat();
  const read = workspaceRequirements(workspaceRoot);
  const rows = waiting.flatMap(({ id }) => {
    const code = symbols
      .filter((symbol) => symbol.implements.includes(id))
      .map((symbol) => symbol.title);
    return code.length === 0
      ? []
      : [
          {
            requirement: id,
            title: flat(read(id)?.title ?? id),
            symbols: code,
          },
        ];
  });
  return rows.length === 0 ? {} : { unapproved: rows };
}

/** The open assumptions as the view lists them. */
function openAssumptionRows(
  workspaceRoot: string,
): Pick<SignoffSummary, "assumptions"> {
  const rows = openAssumptions(workspaceRoot).map((each) => ({
    requirement: assumptionSubject(each),
    question: each.question,
    recommendation: each.recommendation,
    ...(each.side === undefined
      ? {}
      : {
          took: each.side === "keep_code" ? "kept the code" : "made the change",
        }),
    ...(each.symbol === undefined
      ? {}
      : { code: `${each.symbol} in ${each.sourceFile}` }),
    ...(each.behaviourCommit === undefined
      ? {}
      : {
          behaviourCommit: `${each.behaviourCommit}${each.behaviourSubject === undefined ? "" : ` "${each.behaviourSubject}"`}`,
        }),
    confirm: assumptionConfirmation(each),
    reverse: assumptionRollbackText(each),
  }));
  return rows.length === 0 ? {} : { assumptions: rows };
}

/**
 * The open contradictions as the view lists them; one an assumption covers
 * is listed there, with its question.
 */
function openContradictionRows(
  workspaceRoot: string,
): Pick<SignoffSummary, "contradictions"> {
  const rows = waitingContradictions(
    workspaceRoot,
    openAssumptions(workspaceRoot),
  ).map((each) => {
    const origin =
      each.behaviourCommit === undefined
        ? codeOriginOf(
            workspaceRoot,
            each.sourceFile,
            [{ line: each.startLine, endLine: each.endLine }],
            // An open contradiction is of a statement that can be read.
            readRequirementStatement(
              workspaceRoot,
              each.requirementId,
            ) as string,
          )
        : {
            commit: each.behaviourCommit,
            subject: each.behaviourSubject ?? "",
          };
    return {
      requirement: each.requirementId,
      code: `${each.symbol} in ${each.sourceFile}`,
      note: flat(each.note),
      ...(origin === undefined
        ? {}
        : { behaviourCommit: describeCodeOrigin(origin) }),
      ...(each.conflictQuestion === undefined
        ? {}
        : { question: flat(each.conflictQuestion) }),
      confirm: `say which holds: a "holds" verdict with your words, or a requirement that supersedes ${each.requirementId}`,
    };
  });
  return rows.length === 0 ? {} : { contradictions: rows };
}

/**
 * The end-of-work signoff summary: the requirements the change adds, rewrites,
 * retires, or leaves unchanged while changing code that implements them, each
 * with its statement, firmness, origin, scenarios and proof state.
 */
export async function collectSignoffSummary(
  workspaceRoot: string,
  scope: SignoffScope,
  deps: SignoffCollectDeps = {},
): Promise<SignoffSummary> {
  const git = deps.git ?? gitRunner(workspaceRoot);
  const notes: string[] = [];
  const hasBase = headExists(git);
  const base = hasBase ? "HEAD" : EMPTY_TREE;
  let effectiveBase = base;
  let level = signoffLevel(workspaceRoot, git, scope, hasBase, base);
  const decisions: SignoffDecision[] = level.decision ? [level.decision] : [];
  const readRequirement = workspaceRequirements(workspaceRoot);
  const { retired, retiredNow: retiredSince } = retirementOf(workspaceRoot);
  const relationships = readRelationships(workspaceRoot);
  const outgoing = (id: string, type: string) =>
    relationships
      .filter((relationship) => relationship.from === id)
      .filter((relationship) => relationship.type === type)
      .map((relationship) => relationship.to);

  type Draft = Omit<SignoffRequirement, "proof" | "symbols"> & {
    symbols: readonly string[];
  };
  const drafts = new Map<string, Draft>();

  const draftFor = (
    entity: ExtractedEntity,
    change: SignoffChange,
    source: string,
    previous?: ExtractedEntity,
  ): Draft => {
    const statement = requirementStatement(entity);
    const previousStatement = previous
      ? requirementStatement(previous)
      : undefined;
    const firmness = firmnessOf(entity);
    const origin = entity.origin;
    // origin.approved_by records who approved an agent-written requirement,
    // the field its evidence level and agent-requirement-unapproved read. The
    // top-level approved_by approves an exception and is not read here.
    const approvedBy = origin?.approved_by;
    return {
      id: entity.id,
      title: flat(entity.title),
      change,
      status: entity.status,
      statement,
      ...(previousStatement !== undefined && previousStatement !== statement
        ? { previousStatement }
        : {}),
      ...(firmness ? { firmness } : {}),
      ...(origin?.kind ? { originKind: origin.kind } : {}),
      ...(origin?.ref ? { originRef: flat(origin.ref) } : {}),
      ...(approvedBy ? { approvedBy } : {}),
      supersedes: outgoing(entity.id, "supersedes")
        .map((id) => readRequirement(id))
        .filter((ref): ref is ExtractedEntity => ref !== undefined)
        .map(statementRef),
      scenarios: outgoing(entity.id, "specified_by")
        .filter((id) => id.startsWith("SCEN-"))
        .map((id) => ({ id, title: scenarioTitle(workspaceRoot, id) })),
      symbols: [],
      source,
    };
  };

  // rationale: an entry that is not a change record names no file, and every
  // read of a missing file fails, so a non-empty fallback adds nothing.
  // Stryker disable next-line ArrayDeclaration
  let files: ChangedFile[] = [];
  try {
    files = changedRequirementFiles(git, scope, base);
  } catch (error) {
    notes.push(
      `Changed requirement documents could not be listed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (
    hasBase &&
    scope === "working" &&
    files.length === 0 &&
    level.decision === undefined
  ) {
    const mergeBase = resolveWorkingBase(git);
    if (mergeBase !== "HEAD") {
      effectiveBase = mergeBase;
      const branchLevel = signoffLevel(
        workspaceRoot,
        git,
        scope,
        true,
        effectiveBase,
      );
      if (branchLevel.decision) {
        level = branchLevel;
        decisions.unshift(branchLevel.decision);
      }
      try {
        files = changedRequirementFiles(git, scope, effectiveBase);
      } catch (error) {
        notes.push(
          `Changed requirement documents could not be listed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }
  // A document that moves is a delete and an add of the same requirement:
  // the add is compared with what the delete removed.
  const deleted = new Map<string, ExtractedEntity>();
  const deletedAt = new Map<string, ExtractedEntity | undefined>();
  for (const { status, file } of files) {
    if (status !== "D") continue;
    const gone = parseEntity(
      tryGit(git, ["show", `${effectiveBase}:${file}`]),
      file,
    );
    deletedAt.set(file, gone);
    if (gone?.type === "req") deleted.set(gone.id, gone);
  }
  const added = new Map<string, ExtractedEntity>();
  for (const { status, file } of files) {
    if (status !== "A") continue;
    const entity = parseEntity(
      currentContent(workspaceRoot, git, scope, file),
      file,
    );
    if (entity?.type === "req") added.set(entity.id, entity);
  }
  for (const { status, file } of files) {
    const before =
      status === "A"
        ? undefined
        : status === "D"
          ? deletedAt.get(file)
          : parseEntity(
              tryGit(git, ["show", `${effectiveBase}:${file}`]),
              file,
            );
    if (status === "D") {
      if (before?.type === "req" && !added.has(before.id)) {
        drafts.set(before.id, draftFor(before, "retired", file));
      }
      continue;
    }
    const entity = parseEntity(
      currentContent(workspaceRoot, git, scope, file),
      file,
    );
    if (entity?.type !== "req") continue;
    if (status === "A" && deleted.has(entity.id)) {
      const moved = deleted.get(entity.id) as ExtractedEntity;
      const retiredNow = retiredSince(entity, moved);
      drafts.set(
        entity.id,
        draftFor(entity, retiredNow ? "retired" : "changed", file, moved),
      );
      const lowered = retiredNow
        ? undefined
        : loweredFloorDecision(moved, entity);
      if (lowered) decisions.push(lowered);
      continue;
    }
    // A requirement that kept its status is not newly retired by a
    // supersede written elsewhere.
    const retiredNow = retiredSince(entity, before);
    const change: SignoffChange =
      status === "A" ? "new" : retiredNow ? "retired" : "changed";
    drafts.set(entity.id, draftFor(entity, change, file, before));
    const lowered =
      change === "changed" && before?.type === "req"
        ? loweredFloorDecision(before, entity)
        : undefined;
    if (lowered) decisions.push(lowered);
  }

  try {
    const affected = await (
      deps.loadAffected ??
      ((value: SignoffScope) => loadAffectedForScope(workspaceRoot, value))
    )(scope);
    for (const [id, symbols] of affected) {
      const existing = drafts.get(id);
      if (existing) {
        drafts.set(id, { ...existing, symbols: [...symbols].sort() });
        continue;
      }
      const entity = readRequirement(id);
      if (!entity || retired(entity)) continue;
      drafts.set(id, {
        ...draftFor(entity, "affected", `${REQUIREMENTS_DIR}/${id}.md`),
        symbols: [...symbols].sort(),
      });
    }
  } catch (error) {
    notes.push(
      `Requirements affected by code changes could not be computed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  try {
    for (const [id, reviews] of changedFirmEditReviews(
      workspaceRoot,
      git,
      scope,
      effectiveBase,
    )) {
      const existing = drafts.get(id);
      if (existing) {
        drafts.set(id, { ...existing, firmEditReviews: reviews });
        continue;
      }
      const entity = readRequirement(id);
      if (!entity || retired(entity)) continue;
      drafts.set(id, {
        ...draftFor(entity, "affected", `${REQUIREMENTS_DIR}/${id}.md`),
        firmEditReviews: reviews,
      });
    }
  } catch (error) {
    notes.push(
      `Firm-edit reviews could not be listed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  let proof: ReadonlyMap<string, SignoffProof> = new Map();
  if (drafts.size > 0 && deps.loadProof) {
    try {
      proof = await deps.loadProof();
    } catch (error) {
      notes.push(
        `Proof state is unavailable: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  const unsynced = [...drafts.values()].filter(
    (draft) => draft.change !== "retired" && !proof.has(draft.id),
  );
  if (proof.size > 0 && unsynced.length > 0) {
    notes.push(
      `${unsynced.map((draft) => draft.id).join(", ")} ${unsynced.length === 1 ? "is" : "are"} not in the synced knowledge base yet; run kibi sync to see ${unsynced.length === 1 ? "its" : "their"} proof state.`,
    );
  }

  const order: Readonly<Record<SignoffChange, number>> = {
    new: 0,
    changed: 1,
    affected: 2,
    retired: 3,
  };
  const requirements = [...drafts.values()]
    .map((draft) => {
      const row = proof.get(draft.id);
      return row ? { ...draft, proof: row } : draft;
    })
    .sort(
      (left, right) =>
        order[left.change] - order[right.change] ||
        left.id.localeCompare(right.id),
    );

  const branch = tryGit(git, ["rev-parse", "--abbrev-ref", "HEAD"])?.trim();
  return {
    version: SIGNOFF_VERSION,
    kind: "summary",
    scope,
    generatedAt: (deps.now ?? (() => new Date()))().toISOString(),
    ...(branch && branch !== "HEAD" ? { branch } : {}),
    level: level.level,
    ...openAssumptionRows(workspaceRoot),
    ...openContradictionRows(workspaceRoot),
    ...unapprovedRows(workspaceRoot, (deps.now ?? (() => new Date()))()),
    decisions: withApprovals(
      decisions,
      scope === "staged"
        ? readIndexApprovals(git)
        : readWorkspaceApprovals(workspaceRoot),
    ),
    requirements,
    notes,
  };
}

/**
 * Requirements whose implementing code the change edits, read from the
 * `requirement_statement_unverified` impact diagnostics of `kibi check`.
 */
export async function loadAffectedForScope(
  workspaceRoot: string,
  scope: SignoffScope,
): Promise<AffectedRequirements> {
  const { analyzeChangedFileImpact } = await import(
    "../public/impact/analyzer.js"
  );
  const result = await analyzeChangedFileImpact({
    workspaceRoot,
    ...(scope === "staged"
      ? { staged: true }
      : { includeWorkingTreeDiff: true }),
    includeImpactDiagnostics: true,
  });
  const affected = new Map<string, readonly string[]>();
  for (const diagnostic of result.impactDiagnostics) {
    if (diagnostic.id !== "requirement_statement_unverified") continue;
    // createRequirementStatementDiagnostics names the requirement as the
    // diagnostic's entity and lists the changed symbols in its evidence.
    const evidence = diagnostic.evidence as { symbols: string[] };
    affected.set(diagnostic.entityId as string, evidence.symbols);
  }
  return affected;
}

/**
 * A conflicting requirement as the question quotes it, with the commit behind
 * the current behaviour of the first code linked to it.
 */
export function conflictRef(
  workspaceRoot: string,
  entity: ExtractedEntity,
): SignoffStatementRef {
  const ref = statementRef(entity);
  const [code] = linkedCodeOf(workspaceRoot, entity.id);
  if (code === undefined) return ref;
  const origin = codeOriginOf(
    workspaceRoot,
    code.sourceFile,
    // A symbol with no stored span gives line 0, which is no span.
    [{ line: code.line ?? 0, endLine: code.endLine ?? 0 }],
    ref.statement,
  );
  return origin === undefined
    ? ref
    : {
        ...ref,
        codeOrigin: `${code.sourceFile}: ${describeCodeOrigin(origin)}`,
      };
}

/**
 * The mid-work decision questions, numbered, with the recorded requirement a
 * question would change and the recorded rules it conflicts with quoted from
 * the knowledge base rather than from the agent's memory.
 */
export function collectSignoffQuestions(
  workspaceRoot: string,
  inputs: readonly SignoffQuestionInput[],
  now: () => Date = () => new Date(),
): SignoffQuestions {
  const readRequirement = workspaceRequirements(workspaceRoot);
  const notes: string[] = [];
  const questions: SignoffQuestion[] = inputs.map((input, index) => {
    const current = input.id ? readRequirement(input.id) : undefined;
    const conflicts: SignoffStatementRef[] = [];
    for (const id of input.conflictsWith ?? []) {
      const entity = readRequirement(id);
      if (entity) conflicts.push(conflictRef(workspaceRoot, entity));
      else
        notes.push(
          `Question ${index + 1}: ${id} is not a recorded requirement.`,
        );
    }
    return {
      ...input,
      number: index + 1,
      ...(current ? { current: statementRef(current) } : {}),
      conflicts,
    };
  });
  return {
    version: SIGNOFF_VERSION,
    kind: "questions",
    generatedAt: now().toISOString(),
    level: signoffLevel(
      workspaceRoot,
      gitRunner(workspaceRoot),
      // rationale: only the "staged" scope reads the index; any other scope
      // reads the working tree, so an emptied scope reads the same.
      // Stryker disable next-line StringLiteral
      "working",
      false,
    ).level,
    questions,
    notes,
  };
}

/**
 * A refusal of the questions input: a typed `VALIDATION_FAILED` the person
 * can act on, never an unexpected exception.
 */
function invalidQuestions(message: string): InputError {
  return new InputError("VALIDATION_FAILED", message);
}

const FIRMNESS_VALUES = new Set(["firm", "default", "exploratory"]);

function optionalString(
  record: Record<string, unknown>,
  key: string,
  where: string,
): string | undefined {
  const value = record[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") {
    throw invalidQuestions(`${where}.${key} must be a string`);
  }
  // Callers read a blank value as absent.
  return value.trim();
}

function optionalStrings(
  record: Record<string, unknown>,
  key: string,
  where: string,
): string[] | undefined {
  const value = record[key];
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw invalidQuestions(`${where}.${key} must be an array of strings`);
  }
  return value.map((item: string) => item.trim()).filter(Boolean);
}

/**
 * Parse the questions input: `{"questions":[{statement, id?, title?, quote?,
 * firmness?, governs?, conflictsWith?, question?, answer?}]}` or a bare array.
 */
export function parseSignoffQuestionsInput(
  raw: string,
): SignoffQuestionInput[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw invalidQuestions(
      `Questions input is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  // Only an object carries questions; reading the field of another value
  // yields undefined.
  const list = Array.isArray(parsed)
    ? parsed
    : (parsed as { questions?: unknown } | null)?.questions;
  if (!Array.isArray(list) || list.length === 0) {
    throw invalidQuestions(
      'Questions input must be {"questions":[...]} or an array with at least one question',
    );
  }
  return list.map((item, index) => {
    const where = `questions[${index}]`;
    if (item === null || typeof item !== "object" || Array.isArray(item)) {
      throw invalidQuestions(`${where} must be an object`);
    }
    const record = item as Record<string, unknown>;
    const statement = optionalString(record, "statement", where);
    if (!statement) throw invalidQuestions(`${where}.statement is required`);
    const firmness = optionalString(record, "firmness", where);
    if (firmness && !FIRMNESS_VALUES.has(firmness)) {
      throw invalidQuestions(
        `${where}.firmness must be firm, default or exploratory`,
      );
    }
    const id = optionalString(record, "id", where);
    const title = optionalString(record, "title", where);
    const quote = optionalString(record, "quote", where);
    const governs = optionalStrings(record, "governs", where);
    const conflictsWith = optionalStrings(record, "conflictsWith", where);
    const question = optionalString(record, "question", where);
    const answer = optionalString(record, "answer", where);
    return {
      statement: flat(statement),
      ...(id ? { id } : {}),
      ...(title ? { title } : {}),
      ...(quote ? { quote } : {}),
      ...(firmness ? { firmness: firmness as SignoffFirmness } : {}),
      ...(governs?.length ? { governs } : {}),
      ...(conflictsWith?.length ? { conflictsWith } : {}),
      ...(question ? { question } : {}),
      ...(answer ? { answer } : {}),
    };
  });
}
