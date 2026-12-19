import { execFileSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/**
 * Fixture builders that default to the awkward end of every dimension a Kibi
 * route quantifies over, so a test that uses them gets those points without
 * asking: an entity file whose name is not its id, Kibi installed in a member
 * folder of a monorepo, absolute and backslash paths, edits that only delete,
 * no locale, a peer that never answers, and files Git does not track yet.
 * Each option can be set back to the plain case.
 */

export const LOCALE_VARIABLES = [
  "LANG",
  "LC_ALL",
  "LC_CTYPE",
  "LC_COLLATE",
  "LC_MESSAGES",
  "LANGUAGE",
] as const;

/** `env` with every locale variable removed, as in cron, hooks and containers. */
export function withoutLocale(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const copy: NodeJS.ProcessEnv = { ...env };
  for (const name of LOCALE_VARIABLES) Reflect.deleteProperty(copy, name);
  return copy;
}

export type PathForm = "relative" | "absolute" | "backslash";

export const PATH_FORMS: readonly PathForm[] = [
  "relative",
  "absolute",
  "backslash",
];

/** The same workspace file spelled the three ways an agent or a user writes it. */
export function pathForms(
  root: string,
  relative: string,
): Record<PathForm, string> {
  const posix = relative.split(/[\\/]/).join("/");
  return {
    relative: posix,
    absolute: path.posix.join(root.split(path.sep).join("/"), posix),
    backslash: posix.split("/").join("\\"),
  };
}

/** A file stem that is not the entity's id (`REQ-key-expiry` -> `key-expiry`). */
export function stemDifferingFromId(id: string): string {
  const stem = id.replace(/^[A-Z]+-/, "");
  return stem === id ? `${id}-file` : stem;
}

export type AwkwardOptions = Readonly<{
  /** Name the entity file after something other than its id. Default true. */
  stemDiffersFromId?: boolean;
  /** Where Kibi is installed. Default `member-folder`. */
  layout?: InstallLayout;
}>;

export type InstallLayout = "root" | "member-folder";

export const MEMBER_FOLDER = "packages/app";

export type AwkwardRepo = Readonly<{
  root: string;
  git(...args: string[]): string;
  commitAll(message: string): void;
  write(relative: string, content: string): void;
  read(relative: string): string;
}>;

const GIT_ENV = {
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_TERMINAL_PROMPT: "0",
  GIT_AUTHOR_NAME: "Fixture",
  GIT_AUTHOR_EMAIL: "fixture@example.com",
  GIT_COMMITTER_NAME: "Fixture",
  GIT_COMMITTER_EMAIL: "fixture@example.com",
};

export function createAwkwardRepo(root?: string): AwkwardRepo {
  const directory = root ?? mkdtempSync(path.join(tmpdir(), "kibi-awkward-"));
  mkdirSync(directory, { recursive: true });
  const git = (...args: string[]): string =>
    execFileSync(
      "git",
      ["-c", "core.hooksPath=/dev/null", "-c", "commit.gpgsign=false", ...args],
      { cwd: directory, encoding: "utf8", env: { ...process.env, ...GIT_ENV } },
    );
  git("init", "-q", "-b", "main");
  return {
    root: directory,
    git,
    commitAll(message) {
      git("add", "-A");
      git("commit", "-q", "--allow-empty", "-m", message);
    },
    write(relative, content) {
      const target = path.join(directory, relative);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, content);
    },
    read(relative) {
      return readFileSync(path.join(directory, relative), "utf8");
    },
  };
}

export type RequirementFixture = Readonly<{
  id: string;
  title: string;
  statement: string;
  /** Extra front matter lines, for example `firmness: firm`. */
  frontMatter?: readonly string[];
}>;

/** Writes a requirement document and returns its repository-relative path. */
export function writeRequirement(
  repo: AwkwardRepo,
  requirement: RequirementFixture,
  options: AwkwardOptions = {},
): string {
  const stem =
    options.stemDiffersFromId === false
      ? requirement.id
      : stemDifferingFromId(requirement.id);
  const relative = `.kb/requirements/${stem}.md`;
  const lines = [
    "---",
    `id: ${requirement.id}`,
    `title: ${requirement.title}`,
    "status: open",
    `semantic_text: ${requirement.statement}`,
    ...(requirement.frontMatter ?? []),
    "---",
    "",
    requirement.statement,
    "",
  ];
  repo.write(relative, lines.join("\n"));
  return relative;
}

/**
 * Makes `kibi` resolvable the way a monorepo installs it: the repository root
 * has no package.json, and the member folder declares the CLI and holds its
 * `node_modules/.bin/kibi`. Returns the bin path.
 */
export function installKibi(
  repo: AwkwardRepo,
  cliEntry: string,
  options: AwkwardOptions = {},
): string {
  const folder =
    (options.layout ?? "member-folder") === "root" ? "" : MEMBER_FOLDER;
  const base = path.join(repo.root, folder);
  mkdirSync(path.join(base, "node_modules", ".bin"), { recursive: true });
  writeFileSync(
    path.join(base, "package.json"),
    `${JSON.stringify({ name: "fixture-app", private: true, devDependencies: { "@getkibi/cli": "*" } }, null, 2)}\n`,
  );
  const bin = path.join(base, "node_modules", ".bin", "kibi");
  symlinkSync(path.resolve(cliEntry), bin);
  chmodSync(path.resolve(cliEntry), 0o755);
  return bin;
}

/** Removes every line of `relative` that matches `pattern` (a deletion-only edit). */
export function deleteLines(
  repo: AwkwardRepo,
  relative: string,
  pattern: RegExp,
): void {
  const kept = repo
    .read(relative)
    .split("\n")
    .filter((line) => !pattern.test(line));
  repo.write(relative, kept.join("\n"));
}

/** Files Git has never seen. */
export function addUntracked(
  repo: AwkwardRepo,
  files: Readonly<Record<string, string>>,
): void {
  for (const [relative, content] of Object.entries(files)) {
    repo.write(relative, content);
  }
}

/**
 * A program that stays alive, reads whatever it is sent and never answers: an
 * installed host, plugin or MCP server that is up but silent. Returns the path
 * of a node script; run it with `node <script>`.
 */
export function writeSilentPeer(directory: string): string {
  mkdirSync(directory, { recursive: true });
  const script = path.join(directory, "silent-peer.cjs");
  writeFileSync(
    script,
    [
      "process.stdin.on('data', () => {});",
      "process.stdin.resume();",
      "setInterval(() => {}, 1000);",
      "",
    ].join("\n"),
  );
  return script;
}

/** Process ids whose command line names `marker`, excluding this process. */
export function findProcesses(marker: string): number[] {
  try {
    return execFileSync("pgrep", ["-f", marker], { encoding: "utf8" })
      .split("\n")
      .map((line) => Number(line.trim()))
      .filter((pid) => Number.isInteger(pid) && pid > 0 && pid !== process.pid);
  } catch {
    return [];
  }
}

/**
 * Stops processes without ending them (SIGSTOP): sockets stay open, nothing
 * is ever answered. Returns the function that resumes them.
 */
export function freezeProcesses(pids: readonly number[]): () => void {
  for (const pid of pids) process.kill(pid, "SIGSTOP");
  return () => {
    for (const pid of pids) {
      try {
        process.kill(pid, "SIGCONT");
      } catch {
        // already gone
      }
    }
  };
}
