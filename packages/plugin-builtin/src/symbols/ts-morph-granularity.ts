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

import type { SourceSymbolKind } from "@getkibi/plugin-sdk";
import { collectTsMorphIndex } from "./ts-morph-index.js";
import { createTextProject } from "./ts-morph-runtime.js";
import { chooseScriptKind } from "./ts-morph-shared.js";

export interface GranularitySymbolCandidate {
  readonly name: string;
  readonly kind: SourceSymbolKind;
  readonly exported?: boolean;
}

/**
 * Collect addressable symbol candidates (exported and unexported top-level
 * declarations, non-private class members, unique nested `<Outer>.<inner>`
 * helpers, and unique bare method names) from the single two-view TS index.
 */
export function collectGranularityCandidates(
  filePath: string,
  content: string,
): GranularitySymbolCandidate[] {
  // Without a tsconfig path the project reads no tsconfig files.
  // The suffix keeps an in-memory file from colliding with a directory or
  // another source file at the same path.
  const source = createTextProject().createSourceFile(
    `${filePath}::granularity`,
    content,
    {
      overwrite: true,
      scriptKind: chooseScriptKind(filePath),
    },
  );
  const indexed = collectTsMorphIndex(source, {
    exportedOnly: false,
    includeV2Fields: false,
    strict: false,
  });
  const found: GranularitySymbolCandidate[] = [];
  const seen = new Set<string>();
  const methodCounts = new Map<string, { count: number; exported: boolean }>();

  for (const entry of indexed) {
    if (entry.name === "<anonymous>") continue;
    if (
      (entry.kind === "property" || entry.kind === "accessor") &&
      !entry.containerName
    )
      continue;
    if (entry.kind === "method") {
      const bare =
        entry.containerName && entry.name.startsWith(`${entry.containerName}.`)
          ? entry.name.slice(entry.containerName.length + 1)
          : entry.name;
      const prev = methodCounts.get(bare);
      methodCounts.set(bare, {
        count: (prev?.count ?? 0) + 1,
        exported: (prev?.exported ?? false) || entry.exported,
      });
      if (!entry.containerName) continue;
    }
    const key = `${entry.name}:${entry.kind}`;
    if (!seen.has(key)) {
      seen.add(key);
      found.push({
        name: entry.name,
        kind: entry.kind,
        ...(entry.exported ? {} : { exported: false }),
      });
    }
  }
  for (const [name, info] of methodCounts) {
    if (info.count === 1 && !seen.has(`${name}:method`)) {
      found.push({
        name,
        kind: "method",
        ...(info.exported ? {} : { exported: false }),
      });
    }
  }
  return found.sort((left, right) => left.name.localeCompare(right.name));
}
