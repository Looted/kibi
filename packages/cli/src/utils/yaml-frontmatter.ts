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

import { Document, isCollection, parseDocument, stringify } from "yaml";

export interface StringifyYamlOptions {
  /** Maximum line width; `0` or `-1` disables wrapping (default `0`). */
  lineWidth?: number;
  /** Sort mapping keys lexicographically (default `false`). */
  sortKeys?: boolean;
  /** Number of spaces per indentation level (default `2`). */
  indent?: number;
  /** Disable YAML anchors/aliases for duplicate objects (default `true`). */
  noRefs?: boolean;
  /** Depth at which collections switch to flow style (matching js-yaml flowLevel). */
  flowLevel?: number;
}

export interface FrontmatterParseResult {
  data: Record<string, unknown>;
  content: string;
  hasFrontmatter: boolean;
  frontmatter: string;
}

/**
 * Canonical YAML parser for Kibi.
 *
 * Uses `yaml` v2 (YAML 1.2) with the `timestamp` tag enabled so unquoted ISO
 * timestamps continue to parse as `Date` instances and normalize cleanly to
 * ISO-8601 strings where callers expect them, while YAML 1.2 scalars (`yes`,
 * `no`, `on`, `off`) stay strings.
 */
export function parseYaml(text: string): unknown {
  if (!text || !text.trim()) {
    return undefined;
  }
  const normalized = text.replace(/\r\n?/g, "\n");
  const doc = parseDocument(normalized, {
    customTags: ["timestamp"],
    merge: true,
    strict: false,
  });
  if (doc.errors.length > 0) {
    throw doc.errors[0];
  }
  const tagWarning = doc.warnings.find(
    (warning) => warning.code === "TAG_RESOLVE_FAILED",
  );
  if (tagWarning) {
    throw tagWarning;
  }
  return doc.toJS();
}

/**
 * Canonical YAML serializer for Kibi.
 */
export function stringifyYaml(
  value: unknown,
  options: StringifyYamlOptions = {},
): string {
  const lineWidth =
    options.lineWidth === undefined || options.lineWidth < 0
      ? 0
      : options.lineWidth;
  const stringifyOpts = {
    lineWidth,
    indent: options.indent ?? 2,
    sortMapEntries: options.sortKeys ?? false,
    aliasDuplicateObjects: options.noRefs === false,
    flowCollectionPadding: false,
    singleQuote: true,
    customTags: ["timestamp"] as ("timestamp")[],
  };
  if (options.flowLevel !== undefined && options.flowLevel >= 0) {
    const doc = new Document(value, {
      sortMapEntries: stringifyOpts.sortMapEntries,
      aliasDuplicateObjects: stringifyOpts.aliasDuplicateObjects,
      customTags: ["timestamp"],
    });
    const maxBlockDepth = options.flowLevel;
    const markFlow = (node: unknown, depth: number): void => {
      if (!isCollection(node)) return;
      if (depth >= maxBlockDepth) {
        node.flow = true;
      }
      for (const item of node.items) {
        if (item && typeof item === "object" && "value" in item) {
          markFlow((item as { value: unknown }).value, depth + 1);
        } else {
          markFlow(item, depth + 1);
        }
      }
    };
    markFlow(doc.contents, 0);
    return doc.toString(stringifyOpts);
  }
  return stringify(value, stringifyOpts);
}

/**
 * Splits and parses YAML frontmatter from a Markdown document without
 * `gray-matter`.
 */
export function parseFrontmatter(markdown: string): FrontmatterParseResult {
  const normalized = markdown.startsWith("\uFEFF")
    ? markdown.slice(1)
    : markdown;
  const match = /^---[ \t]*\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/.exec(
    normalized,
  );
  if (!match) {
    const emptyMatch = /^---[ \t]*\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/.exec(
      normalized,
    );
    if (emptyMatch) {
      return {
        data: {},
        content: normalized.slice(emptyMatch[0].length),
        hasFrontmatter: true,
        frontmatter: "",
      };
    }
    return {
      data: {},
      content: normalized,
      hasFrontmatter: false,
      frontmatter: "",
    };
  }
  const frontmatter = match[1] ?? "";
  const content = normalized.slice(match[0].length);
  const parsed = parseYaml(frontmatter);
  const data =
    parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  return {
    data,
    content,
    hasFrontmatter: true,
    frontmatter,
  };
}
