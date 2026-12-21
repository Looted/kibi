import {
  escapeAtom,
  toPrologAtom,
  toPrologNumber,
  toPrologString,
} from "../../prolog/codec.js";
import type { RelationshipInput } from "./types.js";

const ATOM_FIELDS = [
  "status",
  "owner",
  "priority",
  "severity",
  "symbol_role",
  "granularity_reason",
  "verification_scope",
  "verification_perspective",
  "fact_kind",
  "operator",
  "value_type",
  "polarity",
  "expects",
  "firmness",
  "required_evidence",
] as const;

const STRING_FIELDS = [
  "id",
  "title",
  "created_at",
  "updated_at",
  "source",
  "text_ref",
  "semantic_text",
] as const;

function serializeValue(key: string, value: unknown): string {
  if (key === "id" && typeof value === "string") {
    return `'${escapeAtom(value)}'`;
  }
  if (
    key === "rule_ir" ||
    key === "argument_constants" ||
    key === "argument_aliases" ||
    key === "semantic_inventory" ||
    key === "pair_reviews" ||
    key === "proof_contract" ||
    key === "proof_bindings" ||
    key === "proof_receipts" ||
    key === "origin"
  ) {
    return toPrologString(JSON.stringify(value));
  }
  if (Array.isArray(value)) return JSON.stringify(value);
  if (typeof value === "string") {
    return ATOM_FIELDS.includes(key as (typeof ATOM_FIELDS)[number])
      ? toPrologAtom(value)
      : toPrologString(value);
  }
  if (typeof value === "number") return toPrologNumber(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  return toPrologString(String(value));
}

export function buildPropertyList(
  entity: Readonly<Record<string, unknown>>,
): string {
  const pairs = Object.entries(entity).flatMap(([key, value]) => {
    if (key === "type" || value === undefined || value === null) return [];
    return [`${key}=${serializeValue(key, value)}`];
  });
  return `[${pairs.join(", ")}]`;
}

export function buildRelationshipMetadata(rel: RelationshipInput): string {
  const pairs = Object.entries(rel).flatMap(([key, value]) => {
    if (key === "type" || key === "from" || key === "to") return [];
    if (typeof value === "number") return [`${key}=${toPrologNumber(value)}`];
    return [`${key}=${toPrologString(String(value))}`];
  });
  return `[${pairs.join(", ")}]`;
}

const PROLOG_ESCAPE_SEQUENCES: Readonly<Record<string, string>> = {
  n: "\n",
  r: "\r",
  t: "\t",
};

function unquotePrologItem(raw: string): string {
  const trimmed = raw.trim();
  const match = /^(['"])(.*)\1$/s.exec(trimmed);
  if (match === null) return trimmed;
  const quote = match[1] as string;
  const inner = match[2] as string;
  return inner.replace(
    new RegExp(`${quote}${quote}|\\\\(.)`, "gs"),
    (_token, escapedChar: string | undefined) =>
      escapedChar === undefined
        ? quote
        : (PROLOG_ESCAPE_SEQUENCES[escapedChar] ?? escapedChar),
  );
}

export function parsePrologList(list: string): string[] {
  const match = list.trim().match(/^\[(.*)\]$/s);
  if (match === null) return [];
  const body = match[1] as string;
  const items: string[] = [];
  let depth = 0;
  let quote: "'" | '"' | null = null;
  let escaped = false;
  let current = "";
  for (const char of body) {
    if (quote !== null) {
      current += char;
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === quote) {
        quote = null;
      }
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      current += char;
      continue;
    }
    if (char === "[") depth += 1;
    if (char === "]") depth -= 1;
    if (char === "," && depth === 0) {
      items.push(unquotePrologItem(current));
      current = "";
    } else {
      current += char;
    }
  }
  if (quote !== null || depth !== 0) return [];
  if (current.trim()) items.push(unquotePrologItem(current));
  return items;
}
