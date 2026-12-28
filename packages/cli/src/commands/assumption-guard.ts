import { execFileSync } from "node:child_process";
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
import {
  isRetiredStatus,
  supersedingRequirement,
} from "@getkibi/agent-core/knowledge-index";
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

/** The assumptions the commit being pushed carries that nothing has answered. */
function assumptionsInCommit(root: string, commit: string): Assumption[] {
  const readGit = (args: readonly string[]) =>
    execFileSync("git", [...args], {
      cwd: root,
      stdio: ["ignore", "pipe", "ignore"],
    });
  return treeAssumptions(readGit, commit).filter((record) => {
    const docText = gitShowText(
      root,
      commit,
      `.kb/requirements/${record.requirementId}.md`,
    );
    return (
      docText !== undefined &&
      !isRetiredStatus(requirementStatusFromDocument(docText)) &&
      assumptionUnanswered(
        record,
        requirementStatementFromDocument(docText),
        supersedingRequirement(root, record.requirementId),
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
