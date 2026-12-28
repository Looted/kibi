import { execFileSync } from "node:child_process";
import { recordedDefaultBranch } from "./code-drift.js";

/** Git's trimmed output, or undefined when the command fails. */
export function gitText(
  root: string,
  args: readonly string[],
): string | undefined {
  let text: string | undefined;
  try {
    text = execFileSync("git", [...args], {
      cwd: root,
      encoding: "utf8",
      // rationale: git reads nothing from stdin here and a failure is
      // caught, so how the other two streams are wired changes no result.
      // Stryker disable next-line ArrayDeclaration,StringLiteral
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    // Not a repository, or nothing Git knows by that name.
  }
  return text;
}

/**
 * The remote's default branch as this clone records it, or `main` and
 * `master` where it records none.
 */
export function defaultBranches(root: string, remote = "origin"): string[] {
  const ref = recordedDefaultBranch(root, remote);
  return ref === undefined
    ? ["main", "master"]
    : [ref.slice(`refs/remotes/${remote}/`.length)];
}

/**
 * The commit the branch's change starts from: where `head` left the branch it
 * will merge into. That is the pull request's base in CI, else the default
 * branch, as the remote or this clone knows it. `head` itself when none is
 * known, so only uncommitted work counts as the change.
 */
export function branchBase(
  root: string,
  head = "HEAD",
  env: Readonly<Record<string, string | undefined>> = process.env,
): string {
  const names = defaultBranches(root);
  const candidates = [
    // Outside a pull request no base is named, and no such ref resolves.
    `origin/${env.GITHUB_BASE_REF}`,
    ...names.map((name) => `origin/${name}`),
    ...names,
  ];
  for (const candidate of candidates) {
    const base = gitText(root, ["merge-base", head, candidate]);
    if (base !== undefined) return base;
  }
  return head;
}
