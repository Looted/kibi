/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

/**
 * Decisions of the receipt-refresh workflow
 * (.github/workflows/receipt-refresh.yml), kept out of inline shell so they
 * are unit tested.
 *
 * Usage (reads GH_TOKEN, GH_REPO, GITHUB_OUTPUT and RUNNER_TEMP from the
 * environment; the base branch defaults to develop):
 *   bun scripts/receipt-refresh.ts pending
 *     Writes `exists=true` to GITHUB_OUTPUT when an open pull request from a
 *     receipt-refresh/ branch into the base branch already exists, else
 *     `exists=false`. Fails when GH_TOKEN is empty, so a missing secret is
 *     named instead of surfacing as a push or pull request error later.
 *   bun scripts/receipt-refresh.ts eligible
 *     Reads PULL and HEAD_SHA. Writes `eligible=true` to GITHUB_OUTPUT only
 *     when that pull request is open, comes from this repository, carries the
 *     `train` label and is still at that head, else `eligible=false`.
 *   bun scripts/receipt-refresh.ts identity [directory]
 *     Sets git's user.name and user.email, in that checkout or the current
 *     one, to the owner of GH_TOKEN, read with `gh api user` (the login stands
 *     in for a missing display name, and the email is the owner's noreply
 *     address).
 *   bun scripts/receipt-refresh.ts collect
 *     Reads which .kb/ files the prove run changed. Writes `changed=true|false`
 *     to GITHUB_OUTPUT; when files changed also writes the receipt files to
 *     $RUNNER_TEMP/receipt-refresh/files.txt (one path per line) and the pull
 *     request body to $RUNNER_TEMP/receipt-refresh/body.md. Fails, naming the
 *     paths, when anything under .kb/ other than a test's receipt file
 *     changed, so nothing but receipts is ever proposed.
 *   bun scripts/receipt-refresh.ts apply <from> <to>
 *     Copies the receipt files under <from> (.kb/tests/<name>.md) over the
 *     checkout <to>. The files were written by a run of pull request code, so
 *     nothing is copied unless every one of them is such a file, replaces a
 *     file the checkout already has, and differs from it only in its proof
 *     receipts.
 */

import { execFile } from "node:child_process";
import {
  appendFileSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { withoutReceipts } from "../actions/merge-train/receipts.mts";

const execFileAsync = promisify(execFile);

/** Branch prefix of the pull requests this workflow opens. */
const BRANCH_PREFIX = "receipt-refresh/";

const RECEIPT_FILE = /^\.kb\/tests\/([^/]+)\.md$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Whether a list of pull requests (the `gh api repos/.../pulls` shape, already
 * limited to open ones into the base branch) holds one from a refresh branch.
 */
export function hasOpenRefreshPullRequest(pulls: unknown): boolean {
  if (!Array.isArray(pulls)) return false;
  return pulls.some((pull) => {
    const head = isRecord(pull) ? pull.head : undefined;
    const ref = isRecord(head) ? head.ref : undefined;
    return typeof ref === "string" && ref.startsWith(BRANCH_PREFIX);
  });
}

/** Paths in `git status --porcelain=v1 -z` output, sorted. */
export function parsePorcelainPaths(stdout: string): string[] {
  const paths: string[] = [];
  const entries = stdout.split("\0");
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index] as string;
    if (entry.length < 4) continue;
    paths.push(entry.slice(3));
    // A rename or copy carries its source path as the next entry.
    if (entry[0] === "R" || entry[0] === "C") index += 1;
  }
  return paths.sort();
}

type RefreshChanges = Readonly<{
  /** Receipt files of tests, repository-relative. */
  files: string[];
  /** The tests those receipt files belong to. */
  testIds: string[];
  /** Changed paths that are not a test's receipt file. */
  unexpected: string[];
}>;

/** Split changed `.kb/` paths into receipt files and everything else. */
export function classifyChanges(paths: readonly string[]): RefreshChanges {
  const files: string[] = [];
  const testIds: string[] = [];
  const unexpected: string[] = [];
  for (const file of paths) {
    const id = RECEIPT_FILE.exec(file)?.[1];
    if (id === undefined) unexpected.push(file);
    else {
      files.push(file);
      testIds.push(id);
    }
  }
  return { files, testIds, unexpected };
}

/** The pull request description: why it exists and which tests it refreshes. */
export function pullRequestBody(
  testIds: readonly string[],
  runUrl?: string,
): string {
  const lines = [
    "Proof receipts expire seven days after they were recorded. These tests' passing receipts would have expired within two days, which turns the proof gate red on develop and on every pull request with no commit having changed anything. `kibi prove --all --expiring-within 48` re-proved them on the develop tip and passed.",
    "",
    "Only the receipt files below changed. The age limit and the gate are unchanged.",
    "",
    `Refreshed tests (${testIds.length}):`,
    "",
    ...testIds.map((id) => `- ${id}`),
  ];
  if (runUrl) lines.push("", `Run: ${runUrl}`);
  return `${lines.join("\n")}\n`;
}

/** Commit identity of a GitHub user object (`gh api user`). */
export function commitIdentity(user: unknown): {
  name: string;
  email: string;
} {
  const fields = isRecord(user) ? user : {};
  const { login, id } = fields;
  if (typeof login !== "string" || login === "" || typeof id !== "number")
    throw new Error("gh api user did not return a login and a numeric id");
  const name =
    typeof fields.name === "string" && fields.name.trim() !== ""
      ? fields.name.trim()
      : login;
  return { name, email: `${id}+${login}@users.noreply.github.com` };
}

/** Every entry under `dir` that is not a directory, as `/`-separated paths. */
function entriesUnder(dir: string, prefix = ""): string[] {
  return readdirSync(path.join(dir, prefix), { withFileTypes: true }).flatMap(
    (entry) => {
      const file = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
      return entry.isDirectory() ? entriesUnder(dir, file) : [file];
    },
  );
}

/** A regular file reached from `root` through real directories only. */
function isPlainFile(root: string, file: string): boolean {
  const names = file.split("/");
  return names.every((_, index) => {
    const stat = lstatSync(path.join(root, ...names.slice(0, index + 1)), {
      throwIfNoEntry: false,
    });
    return index === names.length - 1 ? stat?.isFile() : stat?.isDirectory();
  });
}

/**
 * Copy the receipt files under `from` over the checkout `to`, or nothing:
 * throws, naming the first path, when one is not a test's receipt file, does
 * not replace a file of the checkout, or changes more than its receipts.
 */
export function applyReceipts(from: string, to: string): string[] {
  const files = entriesUnder(from).sort();
  const writes = files.map((file) => {
    if (!RECEIPT_FILE.test(file) || !isPlainFile(from, file))
      throw new Error(`${file} is not a test's receipt file`);
    if (!isPlainFile(to, file))
      throw new Error(`${file} is not a file of the checkout`);
    const content = readFileSync(path.join(from, file), "utf8");
    const current = readFileSync(path.join(to, file), "utf8");
    if (withoutReceipts(content) !== withoutReceipts(current))
      throw new Error(`${file} changes more than its proof receipts`);
    return [path.join(to, file), content] as const;
  });
  for (const [target, content] of writes) writeFileSync(target, content);
  return files;
}

/** The label that boards a pull request on the merge train. */
const TRAIN_LABEL = "train";

/**
 * Why a pull request (the `gh api repos/.../pulls/<n>` shape) may not have its
 * receipts re-proved at `head`, or null when it may.
 */
export function ineligibility(
  pull: unknown,
  repo: string,
  head: string,
): string | null {
  const fields = isRecord(pull) ? pull : {};
  const from = isRecord(fields.head) ? fields.head : {};
  const fromRepo = isRecord(from.repo) ? from.repo.full_name : undefined;
  if (fields.state !== "open") return "it is not open";
  if (fromRepo !== repo) return "it comes from another repository";
  const labels = Array.isArray(fields.labels) ? fields.labels : [];
  if (!labels.some((label) => isRecord(label) && label.name === TRAIN_LABEL))
    return `it does not carry the ${TRAIN_LABEL} label`;
  if (from.sha !== head) return "its head is not the one to re-prove";
  return null;
}

type Run = (command: string, args: readonly string[]) => Promise<string>;

async function run(command: string, args: readonly string[]): Promise<string> {
  const { stdout } = await execFileAsync(command, [...args], {
    maxBuffer: 64 * 1024 * 1024,
  });
  return stdout;
}

function setOutput(env: NodeJS.ProcessEnv, name: string, value: string): void {
  if (env.GITHUB_OUTPUT)
    appendFileSync(env.GITHUB_OUTPUT, `${name}=${value}\n`);
}

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

export async function main(
  argv: readonly string[],
  env: NodeJS.ProcessEnv = process.env,
  exec: Run = run,
): Promise<number> {
  const [command] = argv;
  try {
    if (command === "pending") {
      if (!env.GH_TOKEN)
        throw new Error(
          "GH_TOKEN is empty: the KIBI_MERGE_TOKEN secret is not set, and pushes and pull requests made with the default token start no workflows",
        );
      const base = env.BASE ?? "develop";
      const stdout = await exec("gh", [
        "api",
        "--paginate",
        "--slurp",
        `repos/${required(env, "GH_REPO")}/pulls?state=open&base=${base}&per_page=100`,
      ]);
      const pages: unknown = JSON.parse(stdout);
      const exists = hasOpenRefreshPullRequest(
        Array.isArray(pages) ? pages.flat() : pages,
      );
      process.stdout.write(
        exists
          ? `an open ${BRANCH_PREFIX} pull request into ${base} already exists; nothing to do\n`
          : `no open ${BRANCH_PREFIX} pull request into ${base}\n`,
      );
      setOutput(env, "exists", String(exists));
      return 0;
    }
    if (command === "eligible") {
      const repo = required(env, "GH_REPO");
      const pull = env.PULL ?? "";
      const head = env.HEAD_SHA ?? "";
      let why: string | null = "`pull` is not a pull request number";
      if (/^[1-9]\d*$/.test(pull))
        why = /^[0-9a-f]{40}$/.test(head)
          ? ineligibility(
              JSON.parse(
                await exec("gh", ["api", `repos/${repo}/pulls/${pull}`]),
              ),
              repo,
              head,
            )
          : "`head` is not a full commit sha";
      process.stdout.write(
        why === null
          ? `re-proving pull request ${pull} at ${head}\n`
          : `nothing to do: ${why}\n`,
      );
      setOutput(env, "eligible", String(why === null));
      return 0;
    }
    if (command === "identity") {
      const { name, email } = commitIdentity(
        JSON.parse(await exec("gh", ["api", "user"])),
      );
      const at = argv[1] === undefined ? [] : ["-C", argv[1]];
      await exec("git", [...at, "config", "user.name", name]);
      await exec("git", [...at, "config", "user.email", email]);
      process.stdout.write(`committing as ${name} <${email}>\n`);
      return 0;
    }
    if (command === "apply") {
      const [, from, to] = argv;
      if (!from || !to) throw new Error("apply needs <from> and <to>");
      const files = applyReceipts(from, to);
      process.stdout.write(`${files.length} receipt file(s) applied\n`);
      return 0;
    }
    if (command === "collect") {
      const status = await exec("git", [
        "status",
        "--porcelain=v1",
        "-z",
        "--untracked-files=all",
        "--",
        ".kb",
      ]);
      const changes = classifyChanges(parsePorcelainPaths(status));
      if (changes.unexpected.length > 0)
        throw new Error(
          `the prove run changed .kb/ files that are not a test's receipt: ${changes.unexpected.join(", ")}`,
        );
      if (changes.files.length === 0) {
        process.stdout.write("no receipt changed; nothing to propose\n");
        setOutput(env, "changed", "false");
        return 0;
      }
      const out = path.join(required(env, "RUNNER_TEMP"), "receipt-refresh");
      mkdirSync(out, { recursive: true });
      writeFileSync(
        path.join(out, "files.txt"),
        `${changes.files.join("\n")}\n`,
      );
      const runUrl =
        env.GITHUB_SERVER_URL && env.GITHUB_REPOSITORY && env.GITHUB_RUN_ID
          ? `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`
          : undefined;
      writeFileSync(
        path.join(out, "body.md"),
        pullRequestBody(changes.testIds, runUrl),
      );
      process.stdout.write(`${changes.files.length} receipt(s) refreshed\n`);
      setOutput(env, "changed", "true");
      return 0;
    }
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n`);
    return 1;
  }
  process.stderr.write(
    "usage: receipt-refresh.ts pending | eligible | identity [directory] | collect | apply <from> <to>\n",
  );
  return 2;
}

if (import.meta.main) process.exitCode = await main(process.argv.slice(2));
