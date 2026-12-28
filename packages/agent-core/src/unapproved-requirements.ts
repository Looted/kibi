import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import {
  UNAPPROVED_IMPLEMENTED_GRACE_DAYS,
  pastApprovalGrace,
} from "./approval-clock.js";
import { branchBase, gitText } from "./default-branch.js";
import {
  firmEditStatementHash,
  readRequirementStatement,
} from "./firm-edit-review.js";
import { kbSchemaVersion } from "./kb-schema.js";
import {
  buildKnowledgeIndex,
  scanSymbolsManifest,
  supersedingRequirement,
} from "./knowledge-index.js";

/**
 * The must requirements an agent wrote, that code implements and no person
 * approved within the grace period, among those the branch's change adds or
 * moves: the `agent-requirement-unapproved-implemented` condition, read from
 * the authored files. Each is a decision only the person can make, so it is
 * listed with the open assumptions. It is computed when read, never written,
 * and it is gone once the requirement records `origin.approved_by`.
 */

/** The kind of the item `openAssumptions` derives for such a requirement. */
export const UNAPPROVED_REQUIREMENT_KIND = "unapproved_requirement";

/** The schema version from which the check rule applies. */
const RULE_SCHEMA_VERSION = 15;

const REQUIREMENTS_DIR = ".kb/requirements";
const SYMBOLS_FILE = ".kb/symbols.yaml";

/** The front matter whose change the commit check judges a requirement for. */
const FLOOR_FIELDS = [
  "status",
  "priority",
  "firmness",
  "required_evidence",
  "origin",
] as const;

const CURRENT_STATUSES = new Set([
  "open",
  "in_progress",
  "closed",
  "active",
  "approved",
]);

export type UnapprovedRequirement = Readonly<{
  requirementId: string;
  title: string;
  statementHash: string;
  /** When its wait for approval started; empty when nothing records it. */
  since: string;
  /** The branch's commits that touch it or the code implementing it. */
  rollback: string[];
}>;

type Fields = Record<string, unknown>;

function fields(value: unknown): Fields {
  return value !== null && typeof value === "object" ? (value as Fields) : {};
}

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

function frontMatter(text: string | undefined): Fields | undefined {
  let data: Fields | undefined;
  try {
    // A text without front matter and YAML that cannot be read both throw,
    // and neither is a requirement the rule can judge.
    const [, block] = FRONT_MATTER.exec(String(text)) as RegExpExecArray;
    data = fields(parseYaml(block as string));
  } catch {
    // Nothing to read.
  }
  return data;
}

const filled = (value: unknown): value is string =>
  typeof value === "string" && value.trim() !== "";

/** True for a current must requirement an agent wrote that nobody approved. */
function waitsForApproval(data: Fields): boolean {
  const origin = fields(data.origin);
  const exempt =
    /^(?:true|yes|on|1)$/.test(String(data.proof_exempt)) &&
    filled(data.proof_exempt_reason);
  return (
    !exempt &&
    CURRENT_STATUSES.has(String(data.status)) &&
    String(data.priority).endsWith("must") &&
    origin.kind === "agent" &&
    !filled(origin.approved_by)
  );
}

function since(data: Fields): string {
  const recorded = fields(data.origin).recorded_at;
  if (filled(recorded)) return recorded;
  return filled(data.created_at) ? data.created_at : "";
}

const lines = (text: string | undefined, sep = "\n"): string[] =>
  (text ?? "").split(sep).filter(Boolean);

function readWorkTree(root: string, file: string): string | undefined {
  let text: string | undefined;
  try {
    text = fs.readFileSync(path.join(root, file)).toString();
  } catch {
    // A deleted or unreadable file holds nothing.
  }
  return text;
}

/**
 * The open items of the branch: the work tree's change against the branch's
 * base, or, with `commit`, what that commit holds.
 */
export function unapprovedRequirements(
  workspaceRoot: string,
  options: Readonly<{
    commit?: string;
    now?: Date;
    env?: Readonly<Record<string, string | undefined>>;
  }> = {},
): UnapprovedRequirement[] {
  if (kbSchemaVersion(workspaceRoot) < RULE_SCHEMA_VERSION) return [];
  const { commit } = options;
  const head = commit ?? "HEAD";
  const base = branchBase(workspaceRoot, head, options.env);
  const range = commit === undefined ? [base] : [base, commit];
  const changed = lines(
    gitText(workspaceRoot, [
      "-c",
      "core.quotepath=false",
      "diff",
      "-z",
      "--name-only",
      "--no-renames",
      ...range,
      "--",
      REQUIREMENTS_DIR,
    ]),
    "\0",
  );
  // rationale: a commit's files are read from the commit, where a path only
  // the work tree holds is missing, and one it holds unchanged is skipped.
  // Stryker disable next-line ConditionalExpression
  if (commit === undefined)
    changed.push(
      ...lines(
        gitText(workspaceRoot, [
          "-c",
          "core.quotepath=false",
          "ls-files",
          "-z",
          "--others",
          "--exclude-standard",
          "--",
          REQUIREMENTS_DIR,
        ]),
        "\0",
      ),
    );
  const read = (file: string) =>
    commit === undefined
      ? readWorkTree(workspaceRoot, file)
      : gitText(workspaceRoot, ["show", `${commit}:${file}`]);
  const now = (options.now ?? new Date()).toISOString();

  const moved = (file: string, data: Fields): boolean => {
    const before = frontMatter(
      gitText(workspaceRoot, ["show", `${base}:${file}`]),
    );
    return (
      before === undefined ||
      FLOOR_FIELDS.some(
        (field) =>
          JSON.stringify(data[field]) !== JSON.stringify(before[field]),
      )
    );
  };
  const symbols = Object.entries(
    buildKnowledgeIndex(scanSymbolsManifest(String(read(SYMBOLS_FILE)))).files,
  ).flatMap(([sourceFile, found]) =>
    found
      .filter((symbol) => symbol.executableFor.length === 0)
      .map((symbol) => ({ sourceFile, implements: symbol.implements })),
  );
  const implementing = (id: string): string[] => [
    ...new Set(
      symbols
        .filter((symbol) => symbol.implements.includes(id))
        .map((symbol) => symbol.sourceFile),
    ),
  ];

  return changed
    .filter((file) => file.endsWith(".md"))
    .map((file) => {
      const data = frontMatter(read(file)) ?? {};
      const id = filled(data.id) ? data.id : path.basename(file, ".md");
      return { id, file, data, sources: implementing(id) };
    })
    .filter(
      ({ id, file, data, sources }) =>
        sources.length > 0 &&
        waitsForApproval(data) &&
        moved(file, data) &&
        pastApprovalGrace(since(data), now) &&
        supersedingRequirement(workspaceRoot, id) === undefined,
    )
    .map(({ id, file, data, sources }) => ({
      requirementId: id,
      title: filled(data.title) ? data.title : id,
      statementHash: firmEditStatementHash(
        readRequirementStatement(workspaceRoot, id) ?? "",
      ),
      since: since(data),
      rollback: lines(
        gitText(workspaceRoot, [
          "log",
          "--format=%h",
          `${base}..${head}`,
          "--",
          file,
          ...sources,
        ]),
      ),
    }))
    .sort((a, b) => a.requirementId.localeCompare(b.requirementId));
}

/** What the person is asked about one item. */
export function unapprovedQuestion(item: UnapprovedRequirement): string {
  return `Do you approve ${item.requirementId} ("${item.title}") as written? An agent wrote it, code implements it and no person has approved it in ${UNAPPROVED_IMPLEMENTED_GRACE_DAYS} days.`;
}

/** What the agent recommends doing about it. */
export const UNAPPROVED_RECOMMENDATION =
  "Approve it if it states the intended behaviour, and record origin.approved_by with those words; otherwise fix it, or lower its priority from must.";
