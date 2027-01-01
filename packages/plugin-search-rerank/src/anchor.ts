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
 * The code anchor of a confidence band: a leading card whose requirement is
 * implemented in a file the search names, or one with uncommitted edits, is
 * evidence that a rule applies. The lack of such a link is evidence of nothing,
 * so it never lowers a band.
 */

import { realpathSync } from "node:fs";
import path from "node:path";

import type {
  SearchRerankCandidate,
  SearchRerankRequirement,
} from "@getkibi/plugin-sdk";

import type { Band } from "./bands.js";

/** Below this probability an anchored first card turns weak into governing. */
const ANCHOR_ABSENT = 0.5;

/**
 * A path from the workspace root as it is written, with forward slashes; empty
 * when it lies outside the root or is the root. Windows paths ignore case.
 */
function lexicalPath(
  file: string,
  workspaceRoot: string,
  system: string,
): string {
  const flavour = system === "win32" ? path.win32 : path.posix;
  const relative = flavour.relative(
    workspaceRoot,
    flavour.resolve(workspaceRoot, file.replaceAll("\\", "/")),
  );
  const key = relative.replaceAll("\\", "/");
  // Another drive leaves the path absolute.
  if (key === ".." || key.startsWith("../") || flavour.isAbsolute(relative))
    return "";
  return system === "win32" ? key.toLowerCase() : key;
}

/** The path with its symlinks followed; undefined when nothing is there. */
function physicalPath(file: string): string | undefined {
  try {
    return realpathSync(file);
  } catch {
    // A missing file can only be read as it is written.
  }
  return undefined;
}

/**
 * A file as its path from the workspace root. A file that exists must also lie
 * inside the root once symlinks are followed. An absolute path that reaches the
 * root only through symlinks, as in a symlinked workspace, is read where it
 * really is.
 */
export function normalizePath(
  file: string,
  workspaceRoot: string,
  system: string = process.platform,
): string {
  const written = lexicalPath(file, workspaceRoot, system);
  // The disk is the host's, whatever system the paths are compared as.
  const found = physicalPath(
    path.resolve(workspaceRoot, file.replaceAll("\\", "/")),
  );
  if (found === undefined) return written;
  const real = lexicalPath(
    found,
    physicalPath(workspaceRoot) ?? workspaceRoot,
    system,
  );
  if (real === "") return "";
  return written || (path.isAbsolute(file) ? real : "");
}

/** The named files inside the workspace, as paths from its root. */
export function contextFiles(
  paths: readonly string[] | undefined,
  workspaceRoot: string,
  system?: string,
): string[] {
  return (paths ?? [])
    .map((file) => normalizePath(file, workspaceRoot, system))
    .filter(Boolean);
}

/** The requirements implemented in one of the files, matched by whole path. */
export function linkedRequirements(
  files: readonly string[],
  requirements: readonly SearchRerankRequirement[],
  workspaceRoot: string,
  system: string = process.platform,
): Set<string> {
  // The named files are already checked on disk; a recorded source is a path.
  const named = new Set(files);
  return new Set(
    requirements
      .filter((requirement) =>
        requirement.sourceFiles.some((source) =>
          named.has(lexicalPath(source, workspaceRoot, system)),
        ),
      )
      .map((requirement) => requirement.id),
  );
}

/** The band after the links of the leading cards, best first, are read. */
export function anchorBand(
  band: Band,
  absent: number,
  cards: readonly Pick<SearchRerankCandidate, "id" | "folded">[],
  linked: ReadonlySet<string>,
): Band {
  const anchored = (card: (typeof cards)[number]) =>
    [card.id, ...(card.folded ?? [])].some((id) => linked.has(id));
  if (band === "no_rule")
    return cards.slice(0, 3).some(anchored) ? "weak" : band;
  // A governing band stays itself either way.
  return absent < ANCHOR_ABSENT && cards.slice(0, 1).some(anchored)
    ? "governing"
    : band;
}
