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

import type {
  SearchRerankCandidate,
  SearchRerankRequirement,
} from "@getkibi/plugin-sdk";

import type { Band } from "./bands.js";

/** Below this probability an anchored first card turns weak into governing. */
const ANCHOR_ABSENT = 0.5;

/** A path with forward slashes and no leading `./`. */
export function normalizePath(file: string): string {
  return file.replaceAll("\\", "/").replace(/^(?:\.\/)+/, "");
}

/** The non-empty normalized paths. */
export function contextFiles(paths: readonly string[] = []): string[] {
  return paths.map(normalizePath).filter(Boolean);
}

/** Whether one path ends with the other at a path-segment boundary. */
function sameFile(a: string, b: string): boolean {
  return a === b || a.endsWith(`/${b}`) || b.endsWith(`/${a}`);
}

/** The requirements implemented in one of the files, matched by whole trailing path segments. */
export function linkedRequirements(
  files: readonly string[],
  requirements: readonly SearchRerankRequirement[],
): Set<string> {
  const matches = (source: string) => {
    const key = normalizePath(source);
    return (
      key !== "" &&
      files.some((file) => sameFile(key, file))
    );
  };
  return new Set(
    requirements
      .filter((requirement) => requirement.sourceFiles.some(matches))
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
