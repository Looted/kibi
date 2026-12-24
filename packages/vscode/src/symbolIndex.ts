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
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { load as loadYaml } from "js-yaml";

export interface SymbolEntry {
  id: string;
  title: string;
  /** Absolute path of the source file where this symbol lives, if available. */
  sourceFile?: string | undefined;
  /** 1-based line number of the symbol declaration within sourceFile. */
  sourceLine?: number | undefined;
  /** Typed links from the manifest's `relationships:` list. */
  relationships?: Array<{ type: string; target: string }>;
  /**
   * Optional array of entity IDs this symbol is linked to.
   * @deprecated Older manifests only; current ones write `relationships`.
   */
  links?: string[];
}

export interface SymbolIndex {
  /** title (lowercased) → SymbolEntry[] */
  byTitle: Map<string, SymbolEntry[]>;
  /** absolute source file path → SymbolEntry[] */
  byFile: Map<string, SymbolEntry[]>;
  /** symbol id → SymbolEntry */
  byId: Map<string, SymbolEntry>;
}

export function buildIndex(
  manifestPath: string,
  workspaceRoot: string,
  coordinatesPath?: string,
): SymbolIndex {
  const byTitle = new Map<string, SymbolEntry[]>();
  const byFile = new Map<string, SymbolEntry[]>();
  const byId = new Map<string, SymbolEntry>();

  // A missing or unreadable manifest gives an empty index.
  let rawSymbols: Array<Record<string, unknown>>;
  try {
    rawSymbols = parseSymbolsManifest(fs.readFileSync(manifestPath, "utf8"));
  } catch {
    return { byTitle, byFile, byId };
  }

  const coordinateOverlay = loadCoordinatesOverlay(
    coordinatesPath ??
      path.join(path.dirname(manifestPath), "symbol-coordinates.yaml"),
  );

  for (const sym of rawSymbols) {
    // Every parsed item has an id; the title line is optional.
    const id = sym.id as string;
    const title = (sym.title as string | undefined) ?? "";
    if (!id || !title) continue;

    const overlay = coordinateOverlay[id];
    const rawSource = String(
      (typeof overlay?.sourceFile === "string" ? overlay.sourceFile : null) ??
        sym.sourceFile ??
        sym.source ??
        "",
    );
    let sourceFile: string | undefined;
    if (rawSource && !rawSource.startsWith("http")) {
      sourceFile = path.isAbsolute(rawSource)
        ? rawSource
        : path.resolve(workspaceRoot, rawSource);
    }

    // The manifest parser stores sourceLine only as a number.
    const sourceLine =
      typeof overlay?.sourceLine === "number"
        ? overlay.sourceLine
        : (sym.sourceLine as number | undefined);

    // Parsed items always carry a links list.
    const rawLinks = Array.isArray(overlay?.links) ? overlay.links : sym.links;
    const links = (rawLinks as unknown[]).map((l) => String(l));
    // Parsed items always carry a relationships list; an item of it that
    // names no target links nothing.
    const relationships = (
      sym.relationships as Array<{ type?: string; target?: string }>
    ).flatMap(({ type, target }) =>
      target ? [{ type: type ?? "relates_to", target }] : [],
    );

    const entry: SymbolEntry = {
      id,
      title,
      sourceFile,
      sourceLine,
      relationships,
      links,
    };
    byId.set(id, entry);

    const titleKey = title.toLowerCase();
    if (!byTitle.has(titleKey)) byTitle.set(titleKey, []);
    const arr = byTitle.get(titleKey);
    if (arr) arr.push(entry);

    if (sourceFile) {
      if (!byFile.has(sourceFile)) byFile.set(sourceFile, []);
      const farr = byFile.get(sourceFile);
      if (farr) farr.push(entry);
    }
  }

  return { byTitle, byFile, byId };
}

/**
 * Every link the manifest records for a symbol: its typed relationships,
 * then legacy `links` to entities no relationship already names.
 */
export function symbolRelationships(
  symbol: SymbolEntry,
): Array<{ type: string; from: string; to: string }> {
  const typed = (symbol.relationships ?? []).map(({ type, target }) => ({
    type,
    from: symbol.id,
    to: target,
  }));
  const named = new Set(typed.map((rel) => rel.to));
  const legacy = (symbol.links ?? [])
    .filter((target) => !named.has(target))
    .map((target) => ({ type: "relates_to", from: symbol.id, to: target }));
  return [...typed, ...legacy];
}

/**
 * The `coordinates` map of symbol-coordinates.yaml: per symbol id, values
 * that override the manifest. A missing or unreadable file has none.
 */
function loadCoordinatesOverlay(
  coordinatesPath: string,
): Record<string, Record<string, unknown> | null | undefined> {
  try {
    // An empty file parses to undefined, and reading from it throws into the
    // catch below.
    const parsed = loadYaml(fs.readFileSync(coordinatesPath, "utf8")) as {
      coordinates?: Record<string, Record<string, unknown> | null>;
    };
    return parsed.coordinates ?? {};
  } catch {
    return {};
  }
}

function parseSymbolsManifest(content: string): Array<Record<string, unknown>> {
  const lines = content.split(/\r?\n/);
  const symbols: Array<Record<string, unknown>> = [];

  let inSymbols = false;
  let current: Record<string, unknown> | null = null;
  let inLinks = false;
  // Indentation of the open `relationships:` key, and its item being read.
  let relationsIndent: number | null = null;
  let relation: Record<string, string> | null = null;

  const pushCurrent = () => {
    if (current) symbols.push(current);
  };

  const unquote = (value: string): string => {
    const trimmed = value.trim();
    if (
      (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'"))
    ) {
      return trimmed.slice(1, -1);
    }
    return trimmed;
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) continue;

    if (!inSymbols) {
      if (trimmed === "symbols:") inSymbols = true;
      continue;
    }

    const itemMatch = trimmed.match(/^-+\s*id:\s*(.+)$/);
    if (itemMatch) {
      const idValue = itemMatch[1];
      if (idValue === undefined) continue;
      pushCurrent();
      current = {
        id: unquote(idValue),
        links: [],
        // rationale: an item that names no target links nothing
        // Stryker disable next-line ArrayDeclaration
        relationships: [],
      };
      inLinks = false;
      relationsIndent = null;
      continue;
    }

    if (!current) continue;

    const indent = line.length - trimmed.length;
    if (relationsIndent !== null) {
      // The list ends at the next key of the symbol itself.
      if (indent > relationsIndent || trimmed.startsWith("-")) {
        const field = trimmed.match(/^(-\s+)?(type|target):(.+)/);
        if (trimmed.startsWith("-")) {
          relation = {};
          (current.relationships as Array<Record<string, string>>).push(
            relation,
          );
        }
        if (field && relation) {
          relation[field[2] as string] = unquote(field[3] as string);
        }
        continue;
      }
      relationsIndent = null;
    }

    if (trimmed === "relationships:") {
      relationsIndent = indent;
      relation = null;
      continue;
    }

    if (trimmed === "links:") {
      inLinks = true;
      continue;
    }

    if (inLinks) {
      const linkMatch = trimmed.match(/^-+\s*(.+)$/);
      if (linkMatch) {
        const linkValue = linkMatch[1];
        if (linkValue !== undefined && Array.isArray(current.links)) {
          current.links.push(unquote(linkValue));
        }
        continue;
      }
      inLinks = false;
    }

    const titleMatch = trimmed.match(/^title:\s*(.+)$/);
    if (titleMatch) {
      const titleValue = titleMatch[1];
      if (titleValue !== undefined) {
        current.title = unquote(titleValue);
      }
      continue;
    }

    const sourceMatch = trimmed.match(/^(sourceFile|source):\s*(.+)$/);
    if (sourceMatch) {
      const sourceKey = sourceMatch[1];
      const sourceValue = sourceMatch[2];
      if (sourceKey !== undefined && sourceValue !== undefined) {
        current[sourceKey] = unquote(sourceValue);
      }
      continue;
    }

    const sourceLineMatch = trimmed.match(/^sourceLine:\s*(\d+)$/);
    if (sourceLineMatch) {
      current.sourceLine = Number(sourceLineMatch[1]);
    }
  }

  pushCurrent();
  return symbols;
}

/** Run `kibi query --relationships <id> --format json` and return the parsed result. */
export function queryRelationshipsViaCli(
  symbolId: string,
  workspaceRoot: string,
): Array<{ type: string; from: string; to: string }> {
  // Try candidates in order: system PATH first, then dev source tree fallback
  // No shell: the id comes from a workspace file and stays one argument.
  const query = ["query", "--relationships", symbolId, "--format", "json"];
  const candidates: Array<[file: string, args: string[]]> = [
    ["kibi", query],
    ["bun", ["run", "packages/cli/bin/kibi", ...query]],
  ];

  for (const [file, args] of candidates) {
    try {
      const output = execFileSync(file, args, {
        cwd: workspaceRoot,
        encoding: "utf8",
        timeout: 10000,
        stdio: ["ignore", "pipe", "ignore"],
      });
      return JSON.parse(output) as Array<{
        type: string;
        from: string;
        to: string;
      }>;
    } catch {
      // ignore, try next candidate
    }
  }

  return [];
}

// Named exports are already performed inline above. No additional export list needed.
