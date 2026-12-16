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

import { type YAMLMap, isMap, isScalar, isSeq, parseDocument } from "yaml";

export type ManifestRetarget = Readonly<{
  /** The symbol whose relationship moves. */
  symbolId: string;
  type: string;
  from: string;
  to: string;
}>;

/**
 * The symbol manifest with each listed relationship pointing at its new
 * target. The document is patched in place, so comments, ordering and every
 * other record keep their bytes. A relationship that already names the new
 * target is dropped instead of duplicated. Returns the text unchanged, and
 * `moved` empty, when the manifest holds none of them.
 */
export function retargetManifestRelationships(
  text: string,
  moves: readonly ManifestRetarget[],
): { body: string; moved: readonly ManifestRetarget[] } {
  const document = parseDocument(text);
  const [parseError] = document.errors;
  if (parseError !== undefined)
    throw new Error(
      `Symbol manifest contains invalid YAML: ${parseError.message}`,
    );
  const symbols = document.get("symbols");
  if (!isSeq(symbols)) return { body: text, moved: [] };
  const moved: ManifestRetarget[] = [];
  for (const move of moves) {
    const symbol = symbols.items.find(
      (item): item is YAMLMap =>
        isMap(item) && String(item.get("id")) === move.symbolId,
    );
    if (symbol === undefined) continue;
    const relationships = symbol.get("relationships");
    if (isSeq(relationships)) {
      for (const [index, item] of [
        ...relationships.items.entries(),
      ].reverse()) {
        if (!isMap(item)) continue;
        const key = item.has("target") ? "target" : "to";
        if (
          item.get("type") !== move.type ||
          String(item.get(key)) !== move.from
        )
          continue;
        const already = relationships.items.some(
          (other) =>
            other !== item &&
            isMap(other) &&
            other.get("type") === move.type &&
            String(other.get(other.has("target") ? "target" : "to")) ===
              move.to,
        );
        if (already) relationships.delete(index);
        else item.set(key, move.to);
        moved.push(move);
      }
    }
    // A legacy `links:` list declares implements edges too.
    const links = symbol.get("links");
    if (move.type === "implements" && isSeq(links)) {
      for (const item of links.items) {
        if (isScalar(item) && item.value === move.from) {
          item.value = move.to;
          moved.push(move);
        }
      }
    }
  }
  return moved.length === 0
    ? { body: text, moved }
    : { body: document.toString({ lineWidth: 0 }), moved };
}
