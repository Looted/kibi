/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

/**
 * Which engine goals may run beside each other.
 *
 * The engine runs reads on several Prolog threads at once and every other
 * goal alone. A goal counts as a read only when every predicate it calls is
 * known to leave the store, the entity index and the shared memo tables in a
 * state another reader can use (see the audit table in docs/engine.md). A
 * predicate this module does not know makes the goal exclusive, so a new
 * write predicate is safe before anyone lists it here.
 */

/**
 * Comments and quoted text in Prolog source: a `%` line comment, a block
 * comment, or a quoted atom, string or back-quoted text, where a backslash
 * escapes the next character and a doubled quote stands for itself. An
 * unterminated comment or quote runs to the end of the goal, unless it ends
 * in a lone backslash: that text stays visible to the checks.
 */
const PROLOG_DATA =
  /%[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|'(?:[^'\\]|\\[\s\S]|'')*(?:'|$)|"(?:[^"\\]|\\[\s\S]|"")*(?:"|$)|`(?:[^`\\]|\\[\s\S]|``)*(?:`|$)/g;

/** Blank out comments and quoted data, keeping line breaks and offsets. */
export function maskPrologData(goal: string): string {
  return goal.replace(PROLOG_DATA, (data) => data.replace(/[^\n]/g, " "));
}

/** Control constructs and pure built-ins a read goal may use. */
const PURE_CALLEES: ReadonlySet<string> = new Set([
  "findall",
  "aggregate_all",
  "forall",
  "once",
  "member",
  "memberchk",
  "true",
  "fail",
  "length",
  "sort",
  "msort",
  "predsort",
  "nth0",
  "nth1",
  "append",
  "reverse",
  "sum_list",
  "max_list",
  "min_list",
  "list_to_set",
  "atom_json_dict",
  "atom_string",
  "atom_length",
  "atom_concat",
  "atom_number",
  "string_concat",
  "string_length",
  "number_codes",
  "term_to_atom",
  "term_string",
  "format",
  "with_output_to",
  "json_write_dict",
  "dict_pairs",
  "get_dict",
  "put_dict",
  "is_dict",
  "limit",
  "offset",
  "distinct",
  "order_by",
]);

/** Kibi predicates of kb.pl that only read the store and its indexes. */
const KB_READ_CALLEES: ReadonlySet<string> = new Set([
  "kb_entity",
  "kb_entities_by_source",
  "kb_entities_in_source",
  "kb_entities_by_tag",
  "kb_entity_ids",
  "kb_indexed_sources",
  "kb_query_entities",
  "kb_query_proof_contracts",
  "kb_search_entities",
  "kb_list_search_candidates",
  "kb_relationship",
  "kb_relationship_edges",
  "kb_negative_path_facts",
  "kb_domain_contradiction_pairs_examined",
  "kb_graph",
  "kb_storage_status",
]);

/** Modules whose `_json` predicates are reports over the store. */
const REPORT_MODULES: ReadonlySet<string> = new Set([
  "checks",
  "status",
  "discovery",
  "domain_subjects",
  "semantic_quality",
  "claim_obligations",
  "code_certificates",
  "requirement_proof",
]);

/** Predicates of a report module that stage or write, never a read. */
const REPORT_WRITE_NAME =
  /what_if|preview|assert|retract|commit|save|write|delete|upsert|stage|attach|detach|compact|checkpoint|export|migrate/;

/** A predicate that names itself a module-qualified call or a plain call. */
const CALL = /\b([a-z][A-Za-z0-9_]*)(?::([a-z][A-Za-z0-9_]*))?\s*\(/g;

/** A `kb_` atom that is not called: a zero-arity write such as `kb_save`. */
const KB_ATOM = /(?<![:\w])(kb_[A-Za-z0-9_]*)\b(?!\s*\()/g;

function isReadCall(module: string, name: string | undefined): boolean {
  if (name === undefined) {
    return PURE_CALLEES.has(module) || KB_READ_CALLEES.has(module);
  }
  return (
    REPORT_MODULES.has(module) &&
    !REPORT_WRITE_NAME.test(name) &&
    /^[a-z][A-Za-z0-9_]*$/.test(name)
  );
}

/**
 * True when `goal` may run on a read connection beside other reads: every
 * predicate it calls is a known read. Wrappers such as
 * `checks:with_kb_schema_version/2` pass, and the goals they carry are
 * checked the same way.
 */
export function isConcurrentReadGoal(goal: string): boolean {
  const code = maskPrologData(goal);
  for (const match of code.matchAll(CALL)) {
    const [, first, second] = match as unknown as [string, string, string?];
    if (!isReadCall(first, second)) return false;
  }
  for (const match of code.matchAll(KB_ATOM)) {
    const atom = (match as unknown as [string, string])[1];
    if (!KB_READ_CALLEES.has(atom)) return false;
  }
  return true;
}
