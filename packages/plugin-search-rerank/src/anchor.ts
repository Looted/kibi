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
 * implemented in a file the search names is evidence that a rule applies. The
 * lack of such a link is evidence of nothing, so it never lowers a band.
 */

import path from "node:path";

import type {
  SearchRerankCandidate,
  SearchRerankRequirement,
} from "@getkibi/plugin-sdk";

import type { Band } from "./bands.js";

/** Below this probability an anchored first card turns weak into governing. */
const ANCHOR_ABSENT = 0.5;

/**
 * A file as its path from the workspace root, with forward slashes; empty when
 * it lies outside the root or is the root. Windows paths ignore case.
 */
export function normalizePath(
  file: string,
  workspaceRoot: string,
  system: string = process.platform,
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
  system?: string,
): Set<string> {
  const named = new Set(files);
  return new Set(
    requirements
      .filter((requirement) =>
        requirement.sourceFiles.some((source) =>
          named.has(normalizePath(source, workspaceRoot, system)),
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
