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

import { load } from "js-yaml";
import {
  Document,
  type Node,
  Scalar,
  type Tags,
  isCollection,
  isScalar,
  parseDocument,
  stringify,
  visit,
} from "yaml";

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
 * Canonical YAML reader for Kibi.
 *
 * Uses `js-yaml`: every command reads the symbol manifest and the
 * relationship shards, and it parses them several times faster than `yaml` v2.
 * `yaml` v2 writes files and edits the ones whose comments and layout must
 * survive. Unquoted ISO timestamps read as `Date`, and `yes`, `no`, `on` and
 * `off` stay strings. A mapping entry whose key was left out or reads as null is
 * refused; a quoted `''` or "null" is a key like any other.
 */
export function parseYaml(text: string): unknown {
  if (!text || !text.trim()) {
    return undefined;
  }
  const value = load(text);
  if (mayHaveBlankKey(value, new Set())) refuseBlankKeys(text);
  return value;
}

/** `js-yaml` reads a null key as the key "null". */
function mayHaveBlankKey(value: unknown, seen: Set<object>): boolean {
  if (value === null || typeof value !== "object" || seen.has(value)) {
    return false;
  }
  seen.add(value);
  if (Array.isArray(value)) {
    return value.some((item) => mayHaveBlankKey(item, seen));
  }
  return Object.entries(value).some(
    ([key, item]) =>
      key === "" || key === "null" || mayHaveBlankKey(item, seen),
  );
}

/** Tells a lost key from a quoted one, which only the syntax tree can. */
function refuseBlankKeys(text: string): void {
  visit(parseDocument(text, { strict: false }), {
    Pair(_, pair) {
      const { key } = pair;
      const quoted =
        isScalar(key) &&
        (key.type === Scalar.QUOTE_SINGLE || key.type === Scalar.QUOTE_DOUBLE);
      const value: unknown = isScalar(key) ? key.value : key;
      if (value === null || (value === "" && !quoted)) {
        throw new Error(
          "incomplete explicit mapping pair: a mapping entry has an empty or null key",
        );
      }
    },
  });
}

/**
 * Text that is quoted on writing because some reader would take it for
 * something else than a string when left plain, though `yaml` v2 reads it as
 * one: what `js-yaml` resolves, and the booleans and base-60 numbers that
 * YAML 1.1 readers resolve.
 */
const QUOTED_FOR_READER = {
  tag: "tag:kibi,2026:quoted-for-other-readers",
  default: true,
  test: /^(?:[-+]?0b[01_]+|[-+]0[ox][0-9a-fA-F_]+|<<|\uFEFF[\s\S]*|y|Y|yes|Yes|YES|n|N|no|No|NO|on|On|ON|off|Off|OFF|[-+]?[0-9][0-9_]*(?::[0-9_]+)+(?:\.[0-9_]*)?)$/,
  identify: () => false,
  resolve: (text: string) => text,
};

/**
 * The node of a value Kibi writes into a document it edits in place, quoted as
 * `stringifyYaml` quotes it. The writer's own option would requote the
 * authored text around it too.
 */
export function writtenNode(doc: Document, value: unknown): Node {
  const node = doc.createNode(value, { aliasDuplicateObjects: false });
  visit(node, {
    Scalar(_, scalar) {
      const { value: text } = scalar;
      if (typeof text === "string" && QUOTED_FOR_READER.test.test(text)) {
        scalar.type = Scalar.QUOTE_SINGLE;
      }
    },
  });
  return node;
}

const TIMESTAMP_TAG = "tag:yaml.org,2002:timestamp";

/**
 * The YAML 1.1 timestamp tag, writing a `Date` as its full ISO-8601 UTC form.
 * The stock tag drops the `Z` and zero milliseconds, so other readers would
 * take the rewritten value for local time.
 */
function utcTimestampTags(tags: Tags): Tags {
  const stock = new Document(null, {
    customTags: ["timestamp"],
  }).schema.tags.find((tag) => tag.tag === TIMESTAMP_TAG);
  return [
    ...tags,
    {
      ...(stock as Extract<typeof stock, { collection?: never }>),
      stringify: (item) => (item.value as Date).toISOString(),
    },
  ];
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
    customTags: utcTimestampTags,
    compat: [QUOTED_FOR_READER],
  };
  if (options.flowLevel !== undefined && options.flowLevel >= 0) {
    const doc = new Document(value, {
      sortMapEntries: stringifyOpts.sortMapEntries,
      aliasDuplicateObjects: stringifyOpts.aliasDuplicateObjects,
      customTags: utcTimestampTags,
      compat: [QUOTED_FOR_READER],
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
  // The empty block is tried first: the lazy body of the general form would
  // otherwise run past it to a later `---` rule and read the body as YAML.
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
  const match =
    /^---[ \t]*\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/.exec(
      normalized,
    );
  if (!match) {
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
