/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

/**
 * Code that changed after the change a requirement records.
 *
 * A firm requirement says what the code does as of some change: the one its
 * origin cites (a pull request number or a commit), else the commit that
 * added the requirement. When the code linked to it has a behaviour change in
 * Git after that, the requirement may be stale: a later change may have
 * replaced it on purpose. Kibi cannot tell which from the text, but it can
 * see the commit, so it says so wherever it shows the requirement, before an
 * agent relies on it. Only the person settles it (a `holds` confirmation of a
 * recorded contradiction, or a requirement that supersedes this one).
 *
 * Commits whose Conventional Commits type says they change no behaviour
 * (chore, style, refactor, ci, build, docs, test) are not counted, nor are
 * commits that only rename identifiers in the code. Every Git
 * failure reads as "nothing known": this never blocks and never throws.
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { readCodeContradictions } from "./code-contradictions.js";
import { detectNameRenames, renameWords } from "./declaration-names.js";
import {
  firmEditStatementHash,
  readRequirementStatement,
  requirementStatementFromDocument,
  resolveRequirementDocumentPath,
} from "./firm-edit-review.js";

/** A source file and, when known, the line range of a symbol linked to the requirement. */
export type LinkedCode = {
  sourceFile: string;
  line?: number;
  endLine?: number;
};

export type CodeChange = {
  /** Abbreviated commit id. */
  commit: string;
  subject: string;
  /** Committer date, ISO 8601. */
  date: string;
  /** Changeset or changelog files the commit touched, which usually say why. */
  notes: string[];
  /** The first code lines the commit added or removed in the linked code. */
  lines: string[];
};

export type CodeChangedAfter = {
  /** What the requirement records: the cited reference, or `added`. */
  anchor: string;
  /** The newest behaviour change first, at most MAX_CHANGES. */
  changes: CodeChange[];
};

const MAX_CHANGES = 3;
const GIT_TIMEOUT_MS = 3000;
const REQUIREMENT_ID = /^REQ-[A-Za-z0-9._-]+$/;
/** Conventional Commits types that, by convention, change no behaviour. */
const NO_BEHAVIOUR =
  /^(chore|style|refactor|ci|build|docs|test)(\([^)]*\))?!?:/i;
const NOTE_FILE = /(^|\/)(\.changeset\/[^/]+\.md|CHANGELOG(\.[a-z]+)?)$/i;

function git(
  workspaceRoot: string,
  args: readonly string[],
): string | undefined {
  try {
    const result = spawnSync("git", args as string[], {
      cwd: workspaceRoot,
      encoding: "utf8",
      timeout: GIT_TIMEOUT_MS,
      stdio: ["ignore", "pipe", "ignore"],
      maxBuffer: 4 * 1024 * 1024,
    });
    return result.status === 0 ? result.stdout : undefined;
  } catch {
    // No Git, or it could not run: nothing is known.
    return undefined;
  }
}

/** The `ref` of the requirement's origin, as written in its front matter. */
export function originRef(documentText: string): string | undefined {
  const end = documentText.indexOf("\n---", 3);
  const head = end === -1 ? documentText : documentText.slice(0, end);
  const flow = /^origin:\s*\{[^}]*\bref:\s*(['"]?)([^,'"}]+)\1/m.exec(head);
  if (flow) return flow[2]?.trim();
  const block = /^origin:\s*\n((?:[ \t]+.*\n?)*)/m.exec(head);
  const ref = block
    ? /^[ \t]+ref:\s*(['"]?)(.*?)\1\s*$/m.exec(block[1] ?? "")
    : null;
  return ref?.[2]?.trim() || undefined;
}

/**
 * When the person stated the requirement, from its origin's `recorded_at`;
 * NaN, which is neither before nor after anything, when it names no time.
 */
function originRecordedAt(documentText: string): number {
  const head = documentText.split("\n---", 1)[0] as string;
  const written =
    /^origin:(?:\s*\{[^}]*?|\s*\n(?:[ \t].*\n)*?[ \t]+)\brecorded_at:\s*['"]?([^,'"}\s]+)/m.exec(
      head,
    )?.[1];
  return Date.parse(written as string);
}

/**
 * True when `commit` has no parent and was authored after the requirement was
 * stated: an import of work whose history Git does not hold (a squashed or
 * one-commit copy), which says nothing about which came first. A root commit
 * made before the statement still shows code that was there before it.
 */
export function isLaterRootCommit(
  workspaceRoot: string,
  commit: string,
  documentText: string,
): boolean {
  const shown = git(workspaceRoot, [
    "show",
    "-s",
    "--format=%aI%x1f%P",
    commit,
  ]);
  const [authored, parents] = String(shown).trim().split("\x1f");
  return (
    parents === "" &&
    Date.parse(authored as string) > originRecordedAt(documentText)
  );
}

/** Commits a reference names: pull request numbers (`#892`) and commit ids. */
function resolveAnchor(
  workspaceRoot: string,
  ref: string,
): { commit: string; label: string } | undefined {
  const candidates: { commit: string; label: string }[] = [];
  for (const [, number] of ref.matchAll(/#(\d+)\b/g)) {
    const found = git(workspaceRoot, [
      "log",
      "-1",
      "--format=%H",
      "-E",
      `--grep=\\(#${number}\\)`,
      `--grep=^Merge pull request #${number}( |$)`,
      "HEAD",
    ])?.trim();
    if (found) candidates.push({ commit: found, label: `#${number}` });
  }
  for (const [sha] of ref.matchAll(/\b[0-9a-f]{7,40}\b/gi)) {
    const found = git(workspaceRoot, [
      "rev-parse",
      "--verify",
      "--quiet",
      `${sha}^{commit}`,
    ])?.trim();
    if (found) candidates.push({ commit: found, label: sha.slice(0, 8) });
  }
  if (candidates.length <= 1) return candidates[0];
  // The newest change the reference names is the one the requirement is current as of.
  const times = candidates.map((c) =>
    Number(
      git(workspaceRoot, ["show", "-s", "--format=%ct", c.commit])?.trim() ?? 0,
    ),
  );
  let best = 0;
  for (let i = 1; i < candidates.length; i++)
    if ((times[i] ?? 0) > (times[best] ?? 0)) best = i;
  return candidates[best];
}

function changesSince(
  workspaceRoot: string,
  anchor: string,
  code: LinkedCode,
  statementTerms: ReadonlySet<string>,
): CodeChange[] | undefined {
  // Each commit's header line starts with a record separator, so its patch lines can be told apart.
  const format = "--format=\x1e%h\x1f%cI\x1f%s";
  const ranged =
    code.line !== undefined &&
    code.endLine !== undefined &&
    code.endLine >= code.line
      ? git(workspaceRoot, [
          "log",
          format,
          `-L${code.line},${code.endLine}:${code.sourceFile}`,
          `${anchor}..HEAD`,
        ])
      : undefined;
  const out =
    ranged ??
    git(workspaceRoot, [
      "log",
      format,
      "-p",
      "--unified=0",
      `${anchor}..HEAD`,
      "--",
      code.sourceFile,
    ]);
  if (out === undefined) return undefined;
  const changes: CodeChange[] = [];
  for (const block of out.split("\x1e").slice(1)) {
    const [header = "", ...body] = block.split("\n");
    const [commit, date, subject = ""] = header.split("\x1f");
    if (!commit || !date || NO_BEHAVIOUR.test(subject)) continue;
    const lines = changedCodeLines(body);
    // A commit that only renames identifiers in the code leaves its behaviour as it was.
    if (onlyRenamesIdentifiers(workspaceRoot, commit, body)) continue;
    // A change counts for this requirement only when its changed code shares a term with the statement: a
    // commit that changed one field of a shared symbol leaves the requirements about its other fields alone.
    if (
      !lines.some((line) =>
        termsOf(line).some((term) => statementTerms.has(term)),
      )
    )
      continue;
    changes.push({
      commit,
      date,
      subject: subject.trim(),
      notes: [],
      lines: lines.slice(0, 4),
    });
  }
  return changes;
}

/** Most files of a commit read to find the names it renamed. */
const RENAME_FILES = 20;

/** Most output of one `git cat-file --batch` call: every file of a commit, before and after, at its largest. */
const BATCH_BUFFER = 4 * 1024 * 1024 * RENAME_FILES * 2;

/** The texts of `specs` (`<rev>:<path>`) in one `git cat-file --batch` call; undefined when any is missing or too large. */
function blobTexts(
  workspaceRoot: string,
  specs: readonly string[],
): string[] | undefined {
  if (specs.length === 0) return [];
  const result = spawnSync("git", ["cat-file", "--batch"], {
    cwd: workspaceRoot,
    input: `${specs.join("\n")}\n`,
    timeout: GIT_TIMEOUT_MS,
    stdio: ["pipe", "pipe", "ignore"],
    maxBuffer: BATCH_BUFFER,
  });
  if (result.status !== 0) return undefined;
  const out = result.stdout as Buffer;
  const texts: string[] = [];
  let at = 0;
  for (let i = 0; i < specs.length; i++) {
    const eol = out.indexOf(10, at);
    const [, type, size] = out.toString("latin1", at, eol).split(" ");
    const length = Number(size);
    // A line that is not `<id> blob <size>` is a missing file or one that is no file.
    if (eol === -1 || type !== "blob" || !(length <= MAX_BLOB))
      return undefined;
    texts.push(out.toString("utf8", eol + 1, eol + 1 + length));
    at = eol + 1 + length + 1;
  }
  return texts;
}

/** Largest file text read for a rename check, as `git` buffers it for one file. */
const MAX_BLOB = 4 * 1024 * 1024;

/**
 * The names a commit renamed, found from its files as they were before the
 * commit and after it (at most `RENAME_FILES` files, read with one `git show`
 * and one `git cat-file --batch`). A commit's files never change, so the
 * answer is kept for the process: every requirement linked to code that
 * commit changed shares it. Undefined when Git cannot say.
 */
function commitRenames(
  workspaceRoot: string,
  commit: string,
): ReturnType<typeof detectNameRenames> | undefined {
  const key = `${path.resolve(workspaceRoot)}\0${commit}`;
  if (renamesMemo.has(key)) return renamesMemo.get(key) ?? undefined;
  const renames = readCommitRenames(workspaceRoot, commit);
  renamesMemo.set(key, renames ?? null);
  return renames;
}

function readCommitRenames(
  workspaceRoot: string,
  commit: string,
): ReturnType<typeof detectNameRenames> | undefined {
  const listed = git(workspaceRoot, [
    "show",
    "--name-status",
    "--format=",
    "-M",
    commit,
  ]);
  if (listed === undefined) return undefined;
  const specs: string[] = [];
  const slots: { before?: number; after?: number }[] = [];
  for (const row of listed
    .split("\n")
    .filter((line) => line.trim() !== "")
    .slice(0, RENAME_FILES)) {
    const [status = "", from = "", to = from] = row.split("\t");
    const slot: { before?: number; after?: number } = {};
    if (!status.startsWith("A")) {
      slot.before = specs.length;
      specs.push(`${commit}^:${from}`);
    }
    if (!status.startsWith("D")) {
      slot.after = specs.length;
      specs.push(`${commit}:${to}`);
    }
    slots.push(slot);
  }
  const texts = blobTexts(workspaceRoot, specs);
  if (texts === undefined) return undefined;
  const text = (index: number | undefined) =>
    index === undefined ? "" : (texts[index] as string);
  return detectNameRenames(
    slots.map((slot) => text(slot.before)),
    slots.map((slot) => text(slot.after)),
  );
}

const renamesMemo = new Map<
  string,
  ReturnType<typeof detectNameRenames> | null
>();

/**
 * True when a commit's changes to the code are the same once the names it
 * renamed (functions, constants, classes, methods and helpers in any file the
 * commit touches) are written as their new names: removed lines, with each
 * old name replaced, equal the added lines. A commit that also changes
 * anything else is not a rename.
 */
function onlyRenamesIdentifiers(
  workspaceRoot: string,
  commit: string,
  patch: readonly string[],
): boolean {
  const { added, removed } = patchSides(patch);
  if (added.length === 0 || removed.length === 0) return false;
  const renames = commitRenames(workspaceRoot, commit);
  if (renames === undefined || renames.length === 0) return false;
  const mapped = removed.map((line) => renameWords(line, renames));
  return (
    plainCode(mapped) !== plainCode(removed) &&
    plainCode(mapped) === plainCode(added)
  );
}

/** The added lines and the removed lines of a patch, each only where they hold code. */
function patchSides(patch: readonly string[]): {
  added: string[];
  removed: string[];
} {
  const side = (mark: string) =>
    changedCodeLines(
      patch.filter(
        (line) => line.startsWith(mark) && !/^(\+\+\+|---)( |$)/.test(line),
      ),
    );
  return { added: side("+"), removed: side("-") };
}

/** The added and removed lines of a patch that hold code, not only a comment or whitespace. */
function changedCodeLines(patch: readonly string[]): string[] {
  return patch
    .filter((line) => /^[+-]/.test(line) && !/^(\+\+\+|---)( |$)/.test(line))
    .map((line) => line.slice(1).trim())
    .filter((line) => line.length > 0 && !/^(\/\/|\/\*|\*|#|<!--)/.test(line));
}

/** Words that say nothing about which requirement a line is about: English glue and common code keywords. */
const STOP_TERMS = new Set(
  "a an and are as at be but by can for from has have if in into is it its may must not of on or so such than that the then this to when where which while will with without should shall also only each every all any none some more most less same other true false null undefined return const let var function export import default_export new class type interface async await from string number boolean object array value values".split(
    " ",
  ),
);

/**
 * The terms of a line or statement: lowercased words of three or more
 * characters, whole identifiers and quoted values kept whole, the parts of an
 * identifier split on case and underscores (`MAX_RETRIES` gives `max` and
 * `retries`, `shouldRetry` gives `should` and `retry`), and every number, so
 * a changed limit (`3` to `5`) counts for a statement that names the limit.
 */
function termsOf(text: string): string[] {
  const identifiers =
    text.match(/[A-Za-z0-9_][A-Za-z0-9_.-]*[A-Za-z0-9_]/g) ?? [];
  const words = identifiers.flatMap((identifier) => {
    const whole = identifier.toLowerCase();
    const dotted = whole.includes(".") ? whole.split(".") : [];
    const parts = identifier
      .split(/_+|(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/)
      .map((part) => part.toLowerCase());
    return [whole, ...dotted, ...(parts.length > 1 ? parts : [])];
  });
  const numbers =
    text.match(/(?<![A-Za-z0-9_.])\d+(?:\.\d+)?(?![A-Za-z0-9_])/g) ?? [];
  return [
    ...words.filter((term) => term.length >= 3 && !STOP_TERMS.has(term)),
    ...numbers,
  ];
}

const memo = new Map<string, CodeChangedAfter | null>();

type RecordAnchor = { commit: string; label: string };

const anchorMemo = new Map<string, RecordAnchor | null>();

/**
 * The change a requirement records: the one its origin cites, else the commit
 * that added its document, unless its statement was restated in a newer one.
 * Cached per HEAD, so the places that need it share one lookup.
 */
function recordAnchor(
  workspaceRoot: string,
  requirementId: string,
  documentText: string,
): RecordAnchor | undefined {
  const head = git(workspaceRoot, [
    "rev-parse",
    "--verify",
    "--quiet",
    "HEAD",
  ])?.trim();
  if (!head) return undefined;
  const key = `${path.resolve(workspaceRoot)}\0${head}\0${requirementId}\0${firmEditStatementHash(documentText)}`;
  const cached = anchorMemo.get(key);
  if (cached !== undefined) return cached ?? undefined;
  const ref = originRef(documentText);
  let anchor =
    ref === undefined ? undefined : resolveAnchor(workspaceRoot, ref);
  if (anchor === undefined) {
    const added = git(workspaceRoot, [
      "log",
      "-1",
      "--diff-filter=A",
      "--format=%H",
      "--",
      resolveRequirementDocumentPath(workspaceRoot, requirementId) as string,
    ])?.trim();
    if (added) anchor = { commit: added, label: "added" };
  }
  const restated = lastRestated(workspaceRoot, requirementId);
  if (
    restated !== undefined &&
    (anchor === undefined ||
      commitTime(workspaceRoot, restated.commit) >
        commitTime(workspaceRoot, anchor.commit))
  )
    anchor = restated;
  anchorMemo.set(key, anchor ?? null);
  return anchor;
}

/** What the code's history says about a requirement that is not in doubt. */
export type CodeHistory = {
  file: string;
  /** True when `commit` was chosen among the commits that touched the edited lines, false when among those that touched the file. */
  span: boolean;
  /** Abbreviated id, subject and committer date (day) of the commit that introduced the current behaviour of the edited lines (the file when their lines are unknown): the newest one whose change is more than formatting, preferring one whose changed lines share a term with the requirement. */
  commit: string;
  subject: string;
  date: string;
  /** The last commit that touched the same lines, set only when it is not `commit`. */
  lastCommit?: string;
  lastSubject?: string;
  /** Committer date (day) of the change the requirement records. */
  recordedDate: string;
};

/** A line range (1-based, inclusive) of `sourceFile` at HEAD. */
export type LineSpan = { line: number; endLine: number };

/** The most commits `lastTouching` reads, newest first. */
const HISTORY_COMMITS = 20;

/** The note's remark that the last commit touching the code is not the cited one; empty when it is. */
export function describeLastTouch(history: CodeHistory): string {
  return history.lastCommit === undefined
    ? ""
    : ` (last touched by ${history.lastCommit} "${history.lastSubject ?? ""}", formatting or another change)`;
}

/** A patch line's code with whitespace, quote style, trailing commas and semicolons removed. */
function plainCode(lines: readonly string[]): string {
  return lines
    .join("\n")
    .replace(/\s+/g, "")
    .replace(/['"`]/g, '"')
    .replace(/;/g, "")
    .replace(/,+(?=[)\]}]|$)/g, "");
}

/**
 * True when a commit's patch changes no code: its added and removed lines are
 * the same once whitespace, quote style, trailing commas and semicolons are
 * ignored, or the same lines in another order, or only comments and blank lines.
 */
function isFormattingOnly(patch: readonly string[]): boolean {
  const { added, removed } = patchSides(patch);
  if (added.length === 0 && removed.length === 0) return true;
  if (plainCode(added) === plainCode(removed)) return true;
  const sorted = (lines: readonly string[]) =>
    lines.map((line) => plainCode([line])).sort();
  return sorted(added).join("\n") === sorted(removed).join("\n");
}

/**
 * The commit that introduced the current behaviour of `spans` (line ranges of
 * `sourceFile` at HEAD) and the last commit that touched them, each as
 * `%h\x1f%cs\x1f%s`; the same for the file when no valid span is given or Git
 * cannot follow the ranges (past the end of the file, a file that is not at
 * HEAD). `span` says which one answered.
 *
 * Reads the newest `HISTORY_COMMITS` commits with their patches, skips those
 * that only reformat, and takes the newest remaining one whose changed lines
 * share a term with `statementTerms`, else the newest remaining one, else (all
 * are formatting) the last commit. At most three `git` calls (the ranges, the
 * file, and the last commit alone when the file's patches are too large).
 */
function lastTouching(
  workspaceRoot: string,
  sourceFile: string,
  spans: readonly LineSpan[],
  statementTerms: ReadonlySet<string>,
  revision = "HEAD",
): { cited: string; last: string; span: boolean } | undefined {
  const ranges = spans
    .filter(
      (span) =>
        Number.isInteger(span.line) &&
        Number.isInteger(span.endLine) &&
        span.line >= 1 &&
        span.endLine >= span.line,
    )
    .slice(0, 8)
    .flatMap((span) => ["-L", `${span.line},${span.endLine}:${sourceFile}`]);
  // Each commit's header line starts with a record separator, so its patch lines can be told apart.
  const format = "--format=\x1e%h\x1f%cs\x1f%s";
  const count = `-n${HISTORY_COMMITS}`;
  const select = (out: string | undefined, span: boolean) => {
    const blocks = (out?.split("\x1e").slice(1) ?? []).map((block) => {
      const [header = "", ...body] = block.split("\n");
      return { header: header.trim(), body };
    });
    const last = blocks[0]?.header;
    if (!last) return undefined;
    const behaviour = blocks.filter((block) => !isFormattingOnly(block.body));
    const cited =
      behaviour.find((block) =>
        changedCodeLines(block.body).some((line) =>
          termsOf(line).some((term) => statementTerms.has(term)),
        ),
      ) ?? behaviour[0];
    return { cited: cited?.header ?? last, last, span };
  };
  if (ranges.length > 0) {
    // `-L` follows the ranges back through the file's history from HEAD and prints each commit's diff of them.
    const found = select(
      git(workspaceRoot, ["log", count, format, ...ranges, revision]),
      true,
    );
    if (found) return found;
  }
  const found = select(
    git(workspaceRoot, [
      "log",
      count,
      format,
      "-p",
      "--unified=0",
      revision,
      "--",
      sourceFile,
    ]),
    false,
  );
  if (found) return found;
  const last = git(workspaceRoot, [
    "log",
    "-1",
    "--format=%h\x1f%cs\x1f%s",
    revision,
    "--",
    sourceFile,
  ])?.trim();
  return last ? { cited: last, last, span: false } : undefined;
}

/** True when `commit` is an ancestor of `anchor` and not the same commit. */
function strictlyBefore(
  workspaceRoot: string,
  commit: string,
  anchor: string,
): boolean {
  const older = git(workspaceRoot, [
    "rev-list",
    "--count",
    `${commit}..${anchor}`,
  ])?.trim();
  const newer = git(workspaceRoot, [
    "rev-list",
    "--count",
    `${anchor}..${commit}`,
  ])?.trim();
  return older !== undefined && older !== "0" && newer === "0";
}

/**
 * The default branch of `remote` as this clone records it: the ref its
 * `HEAD` names, when that ref exists. Undefined when the clone records none:
 * no `remote/HEAD`, or one naming a branch that is gone (say, renamed and
 * pruned). No branch is guessed from its name, and nothing is fetched.
 */
export function recordedDefaultBranch(
  workspaceRoot: string,
  remote = "origin",
): string | undefined {
  const head = `refs/remotes/${remote}/HEAD`;
  // Resolves only when the ref HEAD names exists.
  if (git(workspaceRoot, ["rev-parse", "--verify", "-q", head]) === undefined)
    return undefined;
  return git(workspaceRoot, ["symbolic-ref", "-q", head])?.trim();
}

/**
 * True when the clone records a default branch of `origin` (see
 * `recordedDefaultBranch`) and `commit` is not on it, so the commit is work
 * that is still unmerged. Where it records none, no commit counts as unmerged.
 */
function isUnmerged(workspaceRoot: string, commit: string): boolean {
  const branch = recordedDefaultBranch(workspaceRoot);
  return (
    branch !== undefined &&
    git(workspaceRoot, ["merge-base", "--is-ancestor", commit, branch]) ===
      undefined
  );
}

/**
 * The commit that introduced the current behaviour of `spans` (the edited
 * code's lines in `sourceFile`; the whole file when none are given or they
 * cannot be followed; see `lastTouching`), when that commit is strictly older
 * than the change the requirement records and the file has not changed since
 * that change: the code cannot have drifted from the requirement, because the
 * requirement was written after the code last changed. The last commit that touched them is carried too when it differs.
 * A commit that is not yet on the default branch (see `isUnmerged`) is part of
 * the work in progress, not history the record can have missed.
 * Undefined when the file has no history, the anchor is unknown, any commit
 * changed the file after the anchor, the commit is unmerged, or Git is
 * unavailable. At most twelve `git`
 * calls beyond the shared anchor lookup; never throws.
 */
export function codeHistoryBeforeRecord(
  workspaceRoot: string,
  requirementId: string,
  documentText: string,
  sourceFile: string,
  spans: readonly LineSpan[] = [],
): CodeHistory | undefined {
  if (!REQUIREMENT_ID.test(requirementId) || sourceFile.trim() === "")
    return undefined;
  const anchor = recordAnchor(workspaceRoot, requirementId, documentText);
  if (anchor === undefined) return undefined;
  // A record in a commit with no parent (every commit of a one-commit clone)
  // has nothing strictly older, so the file's history is not read for it.
  // rationale: with no parent no commit is strictly older, so the check below
  // answers the same and this only spares Git calls; Git naming the commit
  // above, it does not fail here.
  // Stryker disable MethodExpression,StringLiteral,ConditionalExpression,LogicalOperator,ArrayDeclaration,OptionalChaining
  const [recorded, parents] =
    git(workspaceRoot, ["show", "-s", "--format=%cs%x1f%P", anchor.commit])
      ?.trim()
      .split("\x1f") ?? [];
  if (!recorded || !parents) return undefined;
  // Stryker restore MethodExpression,StringLiteral,ConditionalExpression,LogicalOperator,ArrayDeclaration,OptionalChaining
  const since = git(workspaceRoot, [
    "rev-list",
    "--count",
    `${anchor.commit}..HEAD`,
    "--",
    sourceFile,
  ])?.trim();
  if (since !== "0") return undefined;
  const found = lastTouching(
    workspaceRoot,
    sourceFile,
    spans,
    new Set(
      termsOf(
        readRequirementStatement(workspaceRoot, requirementId) ?? documentText,
      ),
    ),
  );
  if (!found) return undefined;
  const [commit, date, ...subject] = found.cited.split("\x1f");
  const [lastCommit, , ...lastSubject] = found.last.split("\x1f");
  if (!commit || !date || !recorded) return undefined;
  // Code committed together with the record (or with the restated statement)
  // was not made before it, so only a strictly older commit is history.
  if (!strictlyBefore(workspaceRoot, commit, anchor.commit)) return undefined;
  if (isUnmerged(workspaceRoot, commit)) return undefined;
  // A statement restated since is current as of that commit, not as of the
  // day it was first stated.
  if (
    !anchor.label.startsWith("restated") &&
    isLaterRootCommit(workspaceRoot, commit, documentText)
  )
    return undefined;
  return {
    file: sourceFile,
    span: found.span,
    commit,
    subject: subject.join("\x1f").trim(),
    date,
    ...(lastCommit && lastCommit !== commit
      ? { lastCommit, lastSubject: lastSubject.join("\x1f").trim() }
      : {}),
    recordedDate: recorded,
  };
}

/** The commit that introduced the current behaviour of some code. */
export type CodeOrigin = { commit: string; subject: string; date: string };

/** How a conflict text names the commit behind the code: `abc1234 "subject"`. */
export function describeCodeOrigin(
  origin: Pick<CodeOrigin, "commit" | "subject">,
): string {
  return `${origin.commit} "${origin.subject}"`;
}

/**
 * The commit that introduced the current behaviour of `spans` in `sourceFile`
 * (the file when none are given), preferring one whose changed lines share a
 * term with `statement`, whenever it was made; undefined when the file has no
 * history or Git is unavailable.
 */
export function codeOriginOf(
  workspaceRoot: string,
  sourceFile: string,
  spans: readonly LineSpan[],
  statement: string,
  revision = "HEAD",
): CodeOrigin | undefined {
  // Git refuses an empty or unknown path, which leaves nothing to cite.
  const found = lastTouching(
    workspaceRoot,
    sourceFile,
    spans,
    new Set(termsOf(statement)),
    revision,
  );
  if (found === undefined) return undefined;
  const [commit, date, ...subject] = found.cited.split("\x1f") as [
    string,
    string,
    ...string[],
  ];
  return { commit, date, subject: subject.join("\x1f") };
}

/** The code a contradiction is about, as `HEAD` has its lines. */
export type ContradictedCode = {
  requirementId: string;
  sourceFile: string;
  startLine: number;
  endLine: number;
};

/** Where line `line` of `HEAD` stood in `from`, by the hunks between them. */
function lineBefore(
  hunks: readonly (readonly [number, number, number, number])[],
  line: number,
  edge: "start" | "end",
): number {
  let shift = 0;
  for (const [was, removed, now, added] of hunks) {
    if (line >= now && line < now + added) {
      // Lines put in where none were lie between `was` and the line after it.
      if (removed === 0) return edge === "start" ? was + 1 : was;
      return edge === "start" ? was : was + removed - 1;
    }
    // A hunk that only removes names the line it follows.
    if (line <= now) break;
    shift += added - removed;
  }
  return line - shift;
}

/** The path `sourceFile` had in commit `from`, where Git sees it renamed. */
function pathIn(
  workspaceRoot: string,
  from: string,
  sourceFile: string,
): string {
  // Each entry is the status, the old path and the new one, NUL separated.
  const renames = git(workspaceRoot, [
    "diff",
    "--name-status",
    "-z",
    "-M",
    "--relative",
    "--diff-filter=R",
    "--end-of-options",
    from,
    "HEAD",
  ]);
  // rationale: without an answer there is no entry to find.
  // Stryker disable next-line StringLiteral
  const fields = (renames ?? "").split("\0");
  // rationale: a step past the last entry finds no path, so the bound is free.
  // Stryker disable next-line EqualityOperator,ArithmeticOperator
  for (let at = 0; at + 2 < fields.length; at += 3)
    if (fields[at + 2] === sourceFile) return fields[at + 1] as string;
  return sourceFile;
}

/**
 * The commit that last gave `code` its behaviour as commit `revision` has it,
 * under the name and at the lines the code had there; undefined when none of
 * its lines were there yet or Git cannot say. Unknown lines (0) read the whole
 * file, and lines Git cannot compare stay as they are.
 */
function originAt(
  workspaceRoot: string,
  revision: string,
  code: ContradictedCode,
  statement: string,
): CodeOrigin | undefined {
  const { sourceFile, startLine, endLine } = code;
  const before = pathIn(workspaceRoot, revision, sourceFile);
  const diff = git(workspaceRoot, [
    "diff",
    "-U0",
    "-M",
    "--no-ext-diff",
    "--end-of-options",
    revision,
    "HEAD",
    "--",
    before,
    sourceFile,
  ]);
  const hunks = [
    // rationale: any text without a hunk header reads as no hunk.
    // Stryker disable next-line StringLiteral
    ...(diff ?? "").matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm),
  ].map(
    ([, was, removed = "1", now, added = "1"]) =>
      [Number(was), Number(removed), Number(now), Number(added)] as const,
  );
  const line = lineBefore(hunks, startLine, "start");
  // rationale: every edge but "start" is the end.
  // Stryker disable next-line StringLiteral
  const end = lineBefore(hunks, endLine, "end");
  return end < line
    ? undefined
    : codeOriginOf(
        workspaceRoot,
        before,
        [{ line, endLine: end }],
        statement,
        revision,
      );
}

/**
 * The commit that changed the code of `code` since `anchor` and is already on
 * origin's default branch: someone else's work, not this branch's. Undefined
 * when there is none, or the clone records no default branch.
 */
function laterSharedOrigin(
  workspaceRoot: string,
  anchor: string,
  code: ContradictedCode,
  statement: string,
): CodeOrigin | undefined {
  const branch = recordedDefaultBranch(workspaceRoot);
  // rationale: Git resolves no merge base with a missing name either.
  // Stryker disable next-line ConditionalExpression
  if (branch === undefined) return undefined;
  const shared = git(workspaceRoot, ["merge-base", "HEAD", branch])?.trim();
  if (!shared) return undefined;
  const origin = originAt(workspaceRoot, shared, code, statement);
  if (origin === undefined) return undefined;
  const recorded = git(workspaceRoot, [
    "merge-base",
    "--is-ancestor",
    origin.commit,
    anchor,
  ]);
  return recorded === undefined ? origin : undefined;
}

/**
 * The commit behind the behaviour a contradiction is about: the one that
 * introduced the code's current behaviour, leaving out this branch's own work.
 * That is a later commit already on origin's default branch, else the last one
 * that changed the code at or before the change the requirement records. Where
 * neither has the code, as for code written since, or no record is committed,
 * the code's last commit answers. Undefined while the code is in no commit.
 */
export function behaviourBeforeRecord(
  workspaceRoot: string,
  code: ContradictedCode,
): CodeOrigin | undefined {
  const { requirementId, sourceFile, startLine, endLine } = code;
  const document = readRequirementDocument(workspaceRoot, requirementId);
  const anchor =
    document === undefined
      ? undefined
      : recordAnchor(workspaceRoot, requirementId, document);
  // rationale: only the choice among equally touched lines reads it.
  // Stryker disable next-line StringLiteral
  const statement =
    readRequirementStatement(workspaceRoot, requirementId) ?? "";
  const known =
    anchor &&
    (laterSharedOrigin(workspaceRoot, anchor.commit, code, statement) ??
      originAt(workspaceRoot, anchor.commit, code, statement));
  return (
    known ??
    codeOriginOf(
      workspaceRoot,
      sourceFile,
      [{ line: startLine, endLine }],
      statement,
    )
  );
}

/**
 * The commit a recorded contradiction names: the one it carries, else the one
 * `behaviourBeforeRecord` reads.
 */
export function contradictionOrigin(
  workspaceRoot: string,
  record: ContradictedCode & {
    behaviourCommit?: string;
    behaviourSubject?: string;
  },
): Pick<CodeOrigin, "commit" | "subject"> | undefined {
  return record.behaviourCommit === undefined
    ? behaviourBeforeRecord(workspaceRoot, record)
    : {
        commit: record.behaviourCommit,
        subject: record.behaviourSubject ?? "",
      };
}

/**
 * The words a conflict text adds after naming contradicted code: the commit
 * behind the contradicted behaviour and that commit's subject; empty when Git
 * cannot say. It is called current while a commit the record carries is the
 * last to have changed the file, or one read for the record is still the one
 * the code's lines got their behaviour from.
 */
export function contradictedCodeNote(
  workspaceRoot: string,
  record: Parameters<typeof contradictionOrigin>[1],
): string {
  const origin = contradictionOrigin(workspaceRoot, record);
  if (origin === undefined) return "";
  const current =
    record.behaviourCommit === undefined
      ? // rationale: a commit found before the record means HEAD has history.
        // Stryker disable next-line OptionalChaining
        codeOriginOf(
          workspaceRoot,
          record.sourceFile,
          [{ line: record.startLine, endLine: record.endLine }],
          // rationale: only the choice among equally touched lines reads it.
          // Stryker disable next-line StringLiteral
          readRequirementStatement(workspaceRoot, record.requirementId) ?? "",
        )?.commit === origin.commit
      : git(workspaceRoot, [
          "rev-list",
          "--count",
          "--end-of-options",
          `${origin.commit}..HEAD`,
          "--",
          record.sourceFile,
        ])?.trim() === "0";
  return ` (${current ? "current" : "contradicted"} behaviour from ${describeCodeOrigin(origin)})`;
}

/**
 * True when turning `before` into `after` (a symbol's code as HEAD has it and
 * as the edit leaves it) changes a code line, not a comment or only the names
 * in it, that shares a term or a number with `statement`.
 */
export function editTouchesStatement(
  before: string,
  after: string,
  statement: string,
): boolean {
  const code = (text: string) =>
    changedCodeLines(text.split("\n").map((line) => `+${line}`));
  // rationale: the comparison below reads an empty rename list either way.
  // Stryker disable next-line ArrayDeclaration
  const renames = detectNameRenames([before], [after]) ?? [];
  const unmatched = (from: readonly string[], to: readonly string[]) => {
    const left = new Map<string, number>();
    for (const line of to) {
      const key = plainCode([line]);
      left.set(key, (left.get(key) ?? 0) + 1);
    }
    return from.filter((line) => {
      const key = plainCode([line]);
      const count = left.get(key) ?? 0;
      left.set(key, count - 1);
      return count <= 0;
    });
  };
  const old = code(before).map((line) =>
    // rationale: renaming with an empty list leaves a line as it is.
    // Stryker disable next-line ConditionalExpression
    renames.length === 0 ? line : renameWords(line, renames),
  );
  const next = code(after);
  const terms = new Set(termsOf(statement));
  return [...unmatched(old, next), ...unmatched(next, old)].some((line) =>
    termsOf(line).some((term) => terms.has(term)),
  );
}

/**
 * True when no commit holds the requirement's record yet (it was written in
 * this work tree and not committed), so every commit of its code is older
 * than it.
 */
export function isUncommittedRecord(
  workspaceRoot: string,
  requirementId: string,
  documentText: string,
): boolean {
  return (
    REQUIREMENT_ID.test(requirementId) &&
    recordAnchor(workspaceRoot, requirementId, documentText) === undefined
  );
}

/**
 * The behaviour changes to the requirement's linked code after the change it
 * records, newest first; undefined when there are none, nothing is linked,
 * the anchor cannot be found, or the person has confirmed since that the
 * requirement holds. `linkedCode` lists the requirement's implementing
 * symbols (see `linkedCodeOf` in knowledge-index).
 */
export function codeChangedAfterRecord(
  workspaceRoot: string,
  requirementId: string,
  documentText: string,
  linkedCode: readonly LinkedCode[],
): CodeChangedAfter | undefined {
  if (!REQUIREMENT_ID.test(requirementId) || linkedCode.length === 0)
    return undefined;
  const head = git(workspaceRoot, [
    "rev-parse",
    "--verify",
    "--quiet",
    "HEAD",
  ])?.trim();
  if (!head) return undefined;
  const key = `${path.resolve(workspaceRoot)}\0${head}\0${requirementId}\0${firmEditStatementHash(documentText)}`;
  const cached = memo.get(key);
  if (cached !== undefined) return cached ?? undefined;

  const anchor = recordAnchor(workspaceRoot, requirementId, documentText);
  let result: CodeChangedAfter | undefined;
  if (anchor !== undefined) {
    const seen = new Map<string, CodeChange>();
    const terms = new Set(
      termsOf(
        readRequirementStatement(workspaceRoot, requirementId) ?? documentText,
      ),
    );
    for (const code of linkedCode) {
      for (const change of changesSince(
        workspaceRoot,
        anchor.commit,
        code,
        terms,
      ) ?? [])
        seen.set(change.commit, change);
    }
    const changes = [...seen.values()]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, MAX_CHANGES);
    if (
      changes.length > 0 &&
      !confirmedSince(workspaceRoot, requirementId, changes[0]?.date as string)
    ) {
      for (const change of changes) {
        change.notes = (
          git(workspaceRoot, [
            "show",
            "--name-only",
            "--format=",
            change.commit,
          ]) ?? ""
        )
          .split("\n")
          .map((f) => f.trim())
          .filter((f) => NOTE_FILE.test(f))
          .slice(0, 2);
      }
      result = { anchor: anchor.label, changes };
    }
  }
  memo.set(key, result ?? null);
  return result;
}

/** Commits of a requirement's history read for a restated statement. */
const RESTATED_SCAN = 20;

function commitTime(workspaceRoot: string, commit: string): number {
  return Number(
    git(workspaceRoot, ["show", "-s", "--format=%ct", commit])?.trim() ?? 0,
  );
}

/**
 * The newest commit that changed the requirement's statement after it was
 * added: the record is current as of that change, so code changed in the
 * same commit or before it is what the new statement already describes.
 * The commit that added the requirement does not count, because a record
 * written from history (onboarding) is added after the code it describes.
 */
function lastRestated(
  workspaceRoot: string,
  requirementId: string,
): { commit: string; label: string } | undefined {
  const file = resolveRequirementDocumentPath(
    workspaceRoot,
    requirementId,
  ) as string;
  const commits = (
    git(workspaceRoot, [
      "log",
      `-${RESTATED_SCAN}`,
      "--format=%H",
      "HEAD",
      "--",
      file,
    ]) ?? ""
  )
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const statementAt = (rev: string): string | undefined => {
    const text = git(workspaceRoot, ["show", `${rev}:${file}`]);
    return text === undefined
      ? undefined
      : requirementStatementFromDocument(text);
  };
  for (const commit of commits) {
    const before = statementAt(`${commit}^`);
    if (before === undefined) return undefined;
    const after = statementAt(commit);
    if (
      after !== undefined &&
      firmEditStatementHash(after) !== firmEditStatementHash(before)
    )
      return { commit, label: `restated in ${commit.slice(0, 8)}` };
  }
  return undefined;
}

/** The person confirmed the requirement holds (a confirmed contradiction of its current statement) after `since`. */
function confirmedSince(
  workspaceRoot: string,
  requirementId: string,
  since: string,
): boolean {
  const statement = readRequirementStatement(workspaceRoot, requirementId);
  if (statement === undefined) return false;
  const hash = firmEditStatementHash(statement);
  const after = Date.parse(since);
  return readCodeContradictions(workspaceRoot, requirementId).some(
    (record) =>
      record.statementHash === hash &&
      record.confirmed !== undefined &&
      Date.parse(record.confirmed.recordedAt) >= after,
  );
}

/** One line naming the changes, for the places a requirement is shown. */
export function describeCodeChange(change: CodeChangedAfter): string {
  const newest = change.changes[0] as CodeChange;
  const more =
    change.changes.length > 1 ? ` and ${change.changes.length - 1} more` : "";
  const notes =
    newest.notes.length > 0 ? `; see ${newest.notes.join(", ")}` : "";
  const since =
    change.anchor === "added"
      ? "after it was added"
      : `after the change it records (${change.anchor})`;
  const shown = newest.lines
    .slice(0, 2)
    .map((line) => (line.length > 80 ? `${line.slice(0, 80)}…` : line))
    .join(" | ");
  const lines = shown ? ` (changed: ${shown})` : "";
  return `its code changed ${since}: ${newest.commit} ${newest.subject}${lines}${more}${notes}`;
}

/** For tests: forget computed results. */
export function clearCodeChangeMemo(): void {
  memo.clear();
  anchorMemo.clear();
  renamesMemo.clear();
}

/** The requirement document's text, or undefined. */
export function readRequirementDocument(
  workspaceRoot: string,
  requirementId: string,
): string | undefined {
  const rel = resolveRequirementDocumentPath(workspaceRoot, requirementId);
  try {
    return fs.readFileSync(path.join(workspaceRoot, rel as string), "utf8");
  } catch {
    return undefined;
  }
}

/** Words that start or fill a line of code without naming what changed. */
const CODE_FILLER = new Set([
  "return",
  "const",
  "let",
  "var",
  "function",
  "export",
  "async",
  "await",
  "import",
  "from",
  "if",
  "else",
  "new",
  "this",
  "true",
  "false",
  "null",
  "undefined",
  "class",
  "type",
  "interface",
  "default",
  "throw",
  "for",
  "while",
  "case",
  "break",
]);

/** Longest the short form of a code change may be. */
const MAX_SHORT_CHANGE = 70;

/**
 * The short form of a code change for a row with little room: the newest
 * commit's abbreviated id and up to three names its changed lines mention,
 * `947338e9 changed countRefunds, assertQuota`, within MAX_SHORT_CHANGE
 * characters.
 */
export function describeCodeChangeShort(change: CodeChangedAfter): string {
  const newest = change.changes[0] as CodeChange;
  const terms: string[] = [];
  for (const line of newest.lines)
    for (const word of line.match(/[A-Za-z_$][\w$]{2,}/g) ?? [])
      if (!CODE_FILLER.has(word) && !terms.includes(word)) terms.push(word);
  let text = newest.commit;
  for (const term of terms.slice(0, 3)) {
    const next = `${text}${text === newest.commit ? " changed " : ", "}${term}`;
    if (next.length > MAX_SHORT_CHANGE) break;
    text = next;
  }
  return text;
}
