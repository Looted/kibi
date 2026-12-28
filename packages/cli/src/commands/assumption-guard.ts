import { execFileSync } from "node:child_process";
import path from "node:path";
import {
  ASSUMPTION_ANSWER_STEPS,
  type Assumption,
  assumptionFileHash,
  assumptionUnanswered,
  describeAssumption,
  openAssumptions,
} from "@getkibi/agent-core/assumptions";
import { recordedDefaultBranch } from "@getkibi/agent-core/code-drift";
import { requirementStatementFromDocument } from "@getkibi/agent-core/firm-edit-review";
import { isRetiredStatus } from "@getkibi/agent-core/knowledge-index";
import { parse as parseYaml } from "yaml";
import { treeAssumptions } from "../public/impact/firm-edit-gate.js";

/**
 * `kibi hooks guard <hook>`: the two Git refusals an open assumption causes,
 * a merge commit made on the default branch and a push to it. Every other
 * branch goes through.
 */
export const ASSUMPTION_GUARD_HOOKS = ["pre-merge-commit", "pre-push"] as const;

export type AssumptionGuardHook = (typeof ASSUMPTION_GUARD_HOOKS)[number];

const NO_COMMIT = /^0+$/;

function gitText(root: string, args: readonly string[]): string | undefined {
  try {
    return execFileSync("git", [...args], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return undefined;
  }
}

/**
 * The branches the guard holds: the remote's default branch as this clone
 * records it (see `recordedDefaultBranch`). Where it records none, `main` and
 * `master` are both held, so the guard does not fall silent.
 */
export function defaultBranches(root: string, remote = "origin"): string[] {
  const ref = recordedDefaultBranch(root, remote);
  return ref === undefined
    ? ["main", "master"]
    : [ref.slice(`refs/remotes/${remote}/`.length)];
}

function gitShowText(
  root: string,
  commit: string,
  file: string,
): string | undefined {
  try {
    return execFileSync("git", ["show", `${commit}:${file}`], {
      cwd: root,
      encoding: "utf8",
      // rationale: only where Git's own complaints are printed changes.
      // Stryker disable next-line ArrayDeclaration
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return undefined;
  }
}

function requirementStatusFromDocument(
  documentText: string,
): string | undefined {
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(documentText)?.[1];
  const match =
    front === undefined ? null : /^status:\s*['"]?([^\s'"#]+)/m.exec(front);
  return match?.[1];
}

function assumptionReversedInCommit(
  root: string,
  commit: string,
  record: Assumption,
): boolean {
  if (
    record.sourceFile !== undefined &&
    record.baseFileHash !== undefined &&
    record.baseFileHash !== record.workFileHash
  ) {
    const text = gitShowText(root, commit, record.sourceFile);
    if (text !== undefined && assumptionFileHash(text) === record.baseFileHash)
      return true;
  }
  return (
    record.rollback.length > 0 &&
    record.rollback.every((rolled) => {
      const full = gitText(root, [
        "rev-parse",
        "--verify",
        "--quiet",
        `${rolled}^{commit}`,
      ]);
      return (
        full !== undefined &&
        (gitText(root, [
          "log",
          "-1",
          "--format=%H",
          `--grep=This reverts commit ${full}`,
          commit,
        ]) ?? "") !== ""
      );
    })
  );
}

function gitListTree(root: string, commit: string, dir: string): string[] {
  try {
    return execFileSync(
      "git",
      [
        "-c",
        "core.quotepath=false",
        "ls-tree",
        "-r",
        "-z",
        "--name-only",
        commit,
        "--",
        dir,
      ],
      {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      },
    )
      .split("\0")
      .filter(Boolean)
      .sort();
  } catch {
    return [];
  }
}

function parseFrontMatter(
  documentText: string,
): Record<string, unknown> | undefined {
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(documentText)?.[1];
  if (front === undefined) return undefined;
  try {
    const parsed = parseYaml(front);
    return parsed !== null && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

function commitRequirementDocs(
  root: string,
  commit: string,
): Map<string, { file: string; text: string }> {
  const docs = new Map<string, { file: string; text: string }>();
  for (const file of gitListTree(root, commit, ".kb/requirements")) {
    if (!file.endsWith(".md")) continue;
    const text = gitShowText(root, commit, file);
    if (text === undefined) continue;
    const front = parseFrontMatter(text);
    const id =
      typeof front?.id === "string" ? front.id : path.basename(file, ".md");
    if (!docs.has(id)) docs.set(id, { file, text });
  }
  return docs;
}

function currentSuccessorsInCommit(
  root: string,
  commit: string,
  reqDocs: ReadonlyMap<string, { file: string; text: string }>,
): Map<string, string> {
  const edges: { from: string; to: string }[] = [];
  const retired = new Map<string, boolean>();
  const isRetiredInCommit = (id: string): boolean => {
    const cached = retired.get(id);
    if (cached !== undefined) return cached;
    const text = reqDocs.get(id)?.text;
    const result =
      text === undefined || isRetiredStatus(requirementStatusFromDocument(text));
    retired.set(id, result);
    return result;
  };
  for (const [id, { text }] of reqDocs) {
    if (!text.includes("supersedes")) continue;
    const front = parseFrontMatter(text);
    retired.set(id, isRetiredStatus(requirementStatusFromDocument(text)));
    const links = Array.isArray(front?.links) ? front.links : [];
    for (const link of links) {
      if (
        link !== null &&
        typeof link === "object" &&
        (link as Record<string, unknown>).type === "supersedes" &&
        typeof (link as Record<string, unknown>).target === "string"
      ) {
        edges.push({
          from: id,
          to: (link as Record<string, unknown>).target as string,
        });
      }
    }
  }
  for (const file of gitListTree(root, commit, ".kb/relationships")) {
    if (!file.endsWith(".yaml")) continue;
    const text = gitShowText(root, commit, file);
    if (text === undefined || !text.includes("supersedes")) continue;
    try {
      const parsed = parseYaml(text) as { relationships?: unknown } | null;
      const rels = Array.isArray(parsed?.relationships)
        ? parsed.relationships
        : [];
      for (const rel of rels) {
        if (
          rel !== null &&
          typeof rel === "object" &&
          (rel as Record<string, unknown>).type === "supersedes" &&
          typeof (rel as Record<string, unknown>).from === "string" &&
          typeof (rel as Record<string, unknown>).to === "string"
        ) {
          edges.push({
            from: (rel as Record<string, unknown>).from as string,
            to: (rel as Record<string, unknown>).to as string,
          });
        }
      }
    } catch {
      // Unparseable shard holds no edges.
    }
  }
  const successors = new Map<string, string>();
  for (const { from, to } of edges) {
    if (from === to || successors.has(to) || !from.startsWith("REQ-")) continue;
    if (!isRetiredInCommit(from)) successors.set(to, from);
  }
  return successors;
}

/** The assumptions the commit being pushed carries that nothing has answered. */
function assumptionsInCommit(root: string, commit: string): Assumption[] {
  const readGit = (args: readonly string[]) =>
    execFileSync("git", [...args], {
      cwd: root,
      stdio: ["ignore", "pipe", "ignore"],
    });
  const records = treeAssumptions(readGit, commit);
  if (records.length === 0) return [];
  const reqDocs = commitRequirementDocs(root, commit);
  const successors = currentSuccessorsInCommit(root, commit, reqDocs);
  return records.filter((record) => {
    const docText = reqDocs.get(record.requirementId)?.text;
    return (
      docText !== undefined &&
      !isRetiredStatus(requirementStatusFromDocument(docText)) &&
      assumptionUnanswered(
        record,
        requirementStatementFromDocument(docText),
        successors.get(record.requirementId),
      ) &&
      !assumptionReversedInCommit(root, commit, record)
    );
  });
}

type Push = Readonly<{ commit: string; remoteRef: string }>;

/**
 * What a push sends where: Git's pre-push lines, or the variables the
 * pre-commit framework gives its hooks in place of them.
 */
function pushes(
  input: string,
  env: Readonly<Record<string, string | undefined>>,
): Push[] {
  const lines = input
    .split("\n")
    .map((line) => line.trim().split(/\s+/))
    .filter((fields) => fields.length === 4)
    .map((fields) => ({
      commit: fields[1] as string,
      remoteRef: fields[2] as string,
    }));
  if (lines.length > 0) return lines;
  const remoteRef = env.PRE_COMMIT_REMOTE_BRANCH;
  const commit = env.PRE_COMMIT_TO_REF;
  return remoteRef && commit ? [{ commit, remoteRef }] : [];
}

/** The reason to refuse, or undefined when Git may go ahead. */
export function assumptionGuardRefusal(
  root: string,
  hook: AssumptionGuardHook,
  options: Readonly<{
    args?: readonly string[];
    input?: string;
    env?: Readonly<Record<string, string | undefined>>;
  }> = {},
): string | undefined {
  let open: Assumption[];
  let action: string;
  if (hook === "pre-merge-commit") {
    const branch = gitText(root, ["symbolic-ref", "--short", "-q", "HEAD"]);
    if (branch === undefined || !defaultBranches(root).includes(branch))
      return undefined;
    open = openAssumptions(root);
    action = `no merge commit is made on ${branch}`;
  } else {
    const env = options.env ?? process.env;
    const remote = options.args?.[0] ?? env.PRE_COMMIT_REMOTE_NAME ?? "origin";
    const defaults = defaultBranches(root, remote).map(
      (branch) => `refs/heads/${branch}`,
    );
    const toDefault = pushes(options.input ?? "", env).filter(
      (push) =>
        defaults.includes(push.remoteRef) && !NO_COMMIT.test(push.commit),
    );
    if (toDefault.length === 0) return undefined;
    const head = gitText(root, ["rev-parse", "HEAD"]);
    const found = toDefault.flatMap((push) =>
      push.commit === head
        ? openAssumptions(root)
        : assumptionsInCommit(root, push.commit),
    );
    const byRecord = new Map<string, Assumption>();
    for (const each of found) {
      const key = [each.requirementId, each.kind, each.sourceFile, each.symbol]
        .map(String)
        .join("\0");
      if (!byRecord.has(key)) byRecord.set(key, each);
    }
    open = [...byRecord.values()];
    action = `nothing is pushed to ${toDefault[0]?.remoteRef.replace("refs/heads/", "")}`;
  }
  if (open.length === 0) return undefined;
  return [
    `Kibi: ${action} while the person has not answered ${open.length === 1 ? "an assumption" : `${open.length} assumptions`} this change was made on:`,
    ...open.map((each) => `- ${describeAssumption(each)}`),
    ASSUMPTION_ANSWER_STEPS,
  ].join("\n");
}

async function standardInput(): Promise<string> {
  if (process.stdin.isTTY) return "";
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}

export async function assumptionGuardCommand(
  hook: string,
  args: readonly string[] = [],
): Promise<{ exitCode: number }> {
  if (!(ASSUMPTION_GUARD_HOOKS as readonly string[]).includes(hook)) {
    console.error(
      `Unknown hook ${hook}; use ${ASSUMPTION_GUARD_HOOKS.join(" or ")}.`,
    );
    return { exitCode: 2 };
  }
  const refusal = assumptionGuardRefusal(
    process.cwd(),
    hook as AssumptionGuardHook,
    { args, input: hook === "pre-push" ? await standardInput() : "" },
  );
  if (refusal === undefined) return { exitCode: 0 };
  console.error(refusal);
  return { exitCode: 1 };
}
