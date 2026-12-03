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
 * (chore, style, refactor, ci, build, docs, test) are not counted. Every Git
 * failure reads as "nothing known": this never blocks and never throws.
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { readCodeContradictions } from "./code-contradictions.js";
import {
  firmEditStatementHash,
  readRequirementStatement,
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
): CodeChange[] | undefined {
  const format = "--format=%h%x1f%cI%x1f%s";
  const ranged =
    code.line !== undefined &&
    code.endLine !== undefined &&
    code.endLine >= code.line
      ? git(workspaceRoot, [
          "log",
          format,
          "-s",
          `-L${code.line},${code.endLine}:${code.sourceFile}`,
          `${anchor}..HEAD`,
        ])
      : undefined;
  const out =
    ranged ??
    git(workspaceRoot, [
      "log",
      format,
      `${anchor}..HEAD`,
      "--",
      code.sourceFile,
    ]);
  if (out === undefined) return undefined;
  return out
    .split("\n")
    .map((line) => line.split("\x1f"))
    .filter(
      (parts) =>
        parts.length === 3 && parts[0] && !NO_BEHAVIOUR.test(parts[2] ?? ""),
    )
    .map(([commit, date, subject]) => ({
      commit: commit as string,
      date: date as string,
      subject: (subject as string).trim(),
      notes: [],
    }));
}

const memo = new Map<string, CodeChangedAfter | null>();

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
      `.kb/requirements/${requirementId}.md`,
    ])?.trim();
    if (added) anchor = { commit: added, label: "added" };
  }
  let result: CodeChangedAfter | undefined;
  if (anchor !== undefined) {
    const seen = new Map<string, CodeChange>();
    for (const code of linkedCode) {
      for (const change of changesSince(workspaceRoot, anchor.commit, code) ??
        [])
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
  return `its code changed ${since}: ${newest.commit} ${newest.subject}${more}${notes}`;
}

/** For tests: forget computed results. */
export function clearCodeChangeMemo(): void {
  memo.clear();
}

/** The requirement document's text, or undefined. */
export function readRequirementDocument(
  workspaceRoot: string,
  requirementId: string,
): string | undefined {
  if (!REQUIREMENT_ID.test(requirementId)) return undefined;
  try {
    return fs.readFileSync(
      path.join(workspaceRoot, ".kb", "requirements", `${requirementId}.md`),
      "utf8",
    );
  } catch {
    return undefined;
  }
}
