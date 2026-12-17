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
 * Diff mode of the exit audit (report-only spike): the tied exits that are
 * new, or whose predicate changed, between a git ref and the working tree.
 * The ref is checked out into a throwaway worktree, audited with the same
 * walker, and the two audits are compared by exit id.
 */

import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {
  type AuditedExit,
  type ExitAudit,
  auditClaimExits,
} from "./claim-exits.js";

/**
 * - `new`        the exit's site (container, kind, shape, position) is absent
 *                from the base
 * - `changed`    the site exists in the base with another predicate
 * - `newly_tied` the same exit existed in the base but touched no quantified
 *                collection there
 */
export type ExitChange = "new" | "changed" | "newly_tied";

export interface ExitDiffRow extends AuditedExit {
  readonly change: ExitChange;
}

export interface ExitDiff {
  readonly base: string;
  readonly requirements: ReadonlyArray<{
    readonly requirement: string;
    readonly rows: readonly ExitDiffRow[];
  }>;
  /** Tied exits of the working tree, and how many of them are listed. */
  readonly tied: number;
  readonly reported: number;
}

function git(cwd: string, args: string[]): string {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

/** Re-point workspace links of `node_modules` into the worktree. */
function linkDependencies(workspace: string, worktree: string): void {
  const source = path.join(workspace, "node_modules");
  if (!fs.existsSync(source)) return;
  const target = path.join(worktree, "node_modules");
  fs.mkdirSync(target, { recursive: true });
  const place = (from: string, to: string): void => {
    let real: string;
    try {
      real = fs.realpathSync(from);
    } catch {
      return;
    }
    const inside = path.relative(workspace, real);
    const workspaceLink =
      !inside.startsWith("..") &&
      !path.isAbsolute(inside) &&
      !inside.startsWith(`node_modules${path.sep}`);
    fs.symlinkSync(workspaceLink ? path.join(worktree, inside) : real, to);
  };
  for (const entry of fs.readdirSync(source)) {
    const from = path.join(source, entry);
    if (entry.startsWith("@") && fs.statSync(from).isDirectory()) {
      fs.mkdirSync(path.join(target, entry), { recursive: true });
      for (const child of fs.readdirSync(from))
        place(path.join(from, child), path.join(target, entry, child));
    } else place(from, path.join(target, entry));
  }
  // Built declarations let a call into another package resolve to its source.
  const packages = path.join(workspace, "packages");
  if (!fs.existsSync(packages)) return;
  for (const name of fs.readdirSync(packages)) {
    const dist = path.join(packages, name, "dist");
    const copy = path.join(worktree, "packages", name, "dist");
    if (!fs.existsSync(dist) || fs.existsSync(copy)) continue;
    fs.cpSync(dist, copy, {
      recursive: true,
      filter: (src) =>
        fs.statSync(src).isDirectory() ||
        src.endsWith(".d.ts") ||
        src.endsWith("package.json"),
    });
  }
}

/** The audit of `ref`, checked out into a temporary worktree. */
export function auditAtRef(
  workspaceRoot: string,
  ref: string,
  options: { only?: readonly string[] } = {},
): ExitAudit {
  const top = git(workspaceRoot, ["rev-parse", "--show-toplevel"]);
  const relative = path.relative(
    fs.realpathSync(top),
    fs.realpathSync(workspaceRoot),
  );
  const holder = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-exits-base-"));
  const worktree = path.join(holder, "wt");
  try {
    git(top, ["worktree", "add", "--detach", worktree, ref]);
    const base = path.join(worktree, relative);
    linkDependencies(workspaceRoot, base);
    return auditClaimExits(fs.realpathSync(base), options);
  } finally {
    try {
      git(top, ["worktree", "remove", "--force", worktree]);
    } catch {
      // the directory is removed below either way
    }
    fs.rmSync(holder, { recursive: true, force: true });
    try {
      git(top, ["worktree", "prune"]);
    } catch {
      // nothing to prune
    }
  }
}

/** Compare two audits: the tied exits of `head` that `base` does not account for. */
export function diffAudits(
  base: ExitAudit,
  head: ExitAudit,
  ref: string,
): ExitDiff {
  const tiedBefore = new Set<string>();
  const sitesBefore = new Map<string, Set<string>>();
  const idsBefore = new Set<string>();
  for (const report of base.requirements)
    for (const row of report.rows) {
      const key = `${report.requirement}\u0000`;
      idsBefore.add(key + row.exitId);
      if (row.tie) tiedBefore.add(key + row.exitId);
      const sites = sitesBefore.get(key + row.siteId) ?? new Set<string>();
      sites.add(row.exitId);
      sitesBefore.set(key + row.siteId, sites);
    }
  for (const report of base.requirements)
    for (const id of report.untiedIds)
      idsBefore.add(`${report.requirement}\u0000${id}`);
  let tied = 0;
  const requirements: Array<{
    requirement: string;
    rows: ExitDiffRow[];
  }> = [];
  for (const report of head.requirements) {
    const rows: ExitDiffRow[] = [];
    for (const row of report.rows) {
      if (!row.tie) continue;
      tied++;
      const key = `${report.requirement}\u0000`;
      if (tiedBefore.has(key + row.exitId)) continue;
      const change: ExitChange = idsBefore.has(key + row.exitId)
        ? "newly_tied"
        : sitesBefore.has(key + row.siteId)
          ? "changed"
          : "new";
      rows.push({ ...row, change });
    }
    if (rows.length > 0)
      requirements.push({ requirement: report.requirement, rows });
  }
  return {
    base: ref,
    requirements,
    tied,
    reported: requirements.reduce((n, r) => n + r.rows.length, 0),
  };
}

/** Tied exits new or changed between `ref` and the working tree. */
export function diffClaimExits(
  workspaceRoot: string,
  ref: string,
  options: { only?: readonly string[] } = {},
): ExitDiff {
  const head = auditClaimExits(workspaceRoot, options);
  const base = auditAtRef(workspaceRoot, ref, options);
  return diffAudits(base, head, ref);
}
