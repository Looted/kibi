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

/** Where a comment or a quoted text can begin. */
const DATA_OPENER = /%|\/\*|['"`]/g;

/** What can end a quoted text, or escape the character after it. */
const QUOTE_STOPS: Readonly<Record<string, RegExp>> = {
  "'": /['\\]/g,
  '"': /["\\]/g,
  "`": /[`\\]/g,
};

/**
 * The end of the quoted text that opens at `start`, where a backslash escapes
 * the next character and a doubled quote stands for itself. An unterminated
 * quote runs to the end of the goal, unless it ends in a lone backslash: then
 * it closes at its last doubled quote, or is no quoted text at all.
 */
function quoteEnd(goal: string, start: number): number | undefined {
  const quote = goal[start] as string;
  const stops = QUOTE_STOPS[quote] as RegExp;
  let pair: number | undefined;
  stops.lastIndex = start + 1;
  for (let stop = stops.exec(goal); stop !== null; stop = stops.exec(goal)) {
    const at = stop.index;
    if (stop[0] === "\\") {
      if (at + 1 === goal.length) {
        return pair === undefined ? undefined : pair + 1;
      }
    } else if (goal[at + 1] === quote) {
      pair = at;
    } else {
      return at + 1;
    }
    stops.lastIndex = at + 2;
  }
  return goal.length;
}

/**
 * `goal` with every comment and quoted text replaced. The goal is scanned by
 * hand: a regular expression for a quoted text runs out of stack on one of a
 * few million characters.
 */
function replacePrologData(
  goal: string,
  replacement: (data: string) => string,
): string {
  const parts: string[] = [];
  let copied = 0;
  DATA_OPENER.lastIndex = 0;
  for (
    let opener = DATA_OPENER.exec(goal);
    opener !== null;
    opener = DATA_OPENER.exec(goal)
  ) {
    const start = opener.index;
    let end: number | undefined;
    if (opener[0] === "%") {
      const newline = goal.indexOf("\n", start);
      end = newline < 0 ? goal.length : newline;
    } else if (opener[0] === "/*") {
      const close = goal.indexOf("*/", start + 2);
      end = close < 0 ? goal.length : close + 2;
    } else {
      end = quoteEnd(goal, start);
    }
    if (end === undefined) {
      DATA_OPENER.lastIndex = start + 1;
      continue;
    }
    parts.push(goal.slice(copied, start), replacement(goal.slice(start, end)));
    copied = end;
    DATA_OPENER.lastIndex = end;
  }
  parts.push(goal.slice(copied));
  return parts.join("");
}

/** As many spaces as `data` has characters, keeping its line breaks. */
function blank(data: string): string {
  return data
    .split("\n")
    .map((line) => " ".repeat(line.length))
    .join("\n");
}

/** Blank out comments and quoted data, keeping line breaks and offsets. */
export function maskPrologData(goal: string): string {
  return replacePrologData(goal, blank);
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

/**
 * The read predicates of each report module, reviewed one by one against the
 * audit table in docs/engine.md: each listed predicate only reads the store,
 * the entity index and the memo tables another reader can use. A
 * module-qualified call is a read only when its predicate is listed for its
 * module here; any other predicate of a report module, reviewed or not, makes
 * the goal exclusive, so a new write predicate is safe before anyone lists
 * it. Modules with no listed predicate (semantic_quality, requirement_proof)
 * have no read calls at all: their goals run alone.
 */
const REPORT_READ_CALLEES: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  [
    "checks",
    new Set([
      "check_all_json",
      "check_selected_json",
      // Sets the thread_local kb_schema_version_override/1 around the goal it
      // carries, which is checked the same way.
      "with_kb_schema_version",
    ]),
  ],
  ["status", new Set(["kb_status_json"])],
  [
    "discovery",
    new Set([
      "ask_fact_kind_json",
      "ask_predicate_json",
      "ask_property_json",
      "ask_schemas_json",
      "coverage_evidence_json",
      "coverage_memo_page_json",
      "coverage_report_json",
      "evidence_floor_json",
      "find_gaps_json",
      "graph_expand_json",
      "requirement_proof_json",
      "search_answer_verdicts_json",
      "symbol_proof_json",
      "test_receipt_states_json",
      "unapproved_implemented_json",
    ]),
  ],
  [
    "domain_subjects",
    new Set(["positive_scenario_gaps_json", "subject_domain_json"]),
  ],
  [
    "claim_obligations",
    new Set([
      "claim_model_check_json",
      "proof_contract_claim_candidates_json",
      "proof_contract_claim_issues_json",
      "test_claim_obligations_json",
    ]),
  ],
  ["code_certificates", new Set(["code_certificate_check_json"])],
]);

/** A predicate that names itself a module-qualified call or a plain call. */
const CALL = /\b([a-z][A-Za-z0-9_]*)(?::([a-z][A-Za-z0-9_]*))?\s*\(/g;

/** A `kb_` atom that is not called: a zero-arity write such as `kb_save`. */
const KB_ATOM = /(?<![:\w])(kb_[A-Za-z0-9_]*)\b(?!\s*\()/g;

function isReadCall(module: string, name: string | undefined): boolean {
  if (name === undefined) {
    return PURE_CALLEES.has(module) || KB_READ_CALLEES.has(module);
  }
  const reads = REPORT_READ_CALLEES.get(module);
  return reads?.has(name) === true;
}

/**
 * Mask comments and double/back-quoted strings to spaces, while replacing
 * single-quoted atoms with a sentinel (`@`, padded to keep offsets) so quoted
 * functors or module qualifiers (`'pred'(...)`, `mod:'pred'(...)`,
 * `'mod':pred(...)`) remain detectable instead of vanishing into whitespace.
 */
function maskWithQuotedAtomSentinel(goal: string): string {
  return replacePrologData(goal, (data) =>
    data.startsWith("'") ? `@${blank(data).slice(1)}` : blank(data),
  );
}

/**
 * True when what precedes `colon` is `{` or `,` and then a key: a quoted atom
 * or a word. Read backwards: matching from the goal's start for every colon
 * takes time quadratic in the goal.
 */
function followsKey(masked: string, colon: number): boolean {
  let at = colon - 1;
  const skip = (pattern: RegExp) => {
    while (at >= 0 && pattern.test(masked[at] as string)) at -= 1;
  };
  skip(/\s/);
  if (masked[at] === "@") at -= 1;
  else {
    const end = at;
    skip(/\w/);
    if (at === end) return false;
  }
  skip(/\s/);
  return masked[at] === "{" || masked[at] === ",";
}

/**
 * The offsets of the colons that separate a key from its value in a dict
 * (`_{'TEST-001': Sha}`): data, not a module qualification.
 */
function dictKeyColons(masked: string): ReadonlySet<number> {
  const colons = new Set<number>();
  const open: boolean[] = [];
  for (let index = 0; index < masked.length; index += 1) {
    const char = masked[index] as string;
    if (char === "{") open.push(/\w/.test(masked[index - 1] ?? ""));
    else if (char === "(" || char === "[") open.push(false);
    else if (char === ")" || char === "]" || char === "}") open.pop();
    else if (
      char === ":" &&
      open.at(-1) === true &&
      followsKey(masked, index)
    ) {
      colons.add(index);
    }
  }
  return colons;
}

/** A quoted atom followed by `(`. */
const QUOTED_CALL = /@\s*\(/;

/** A quoted atom on either side of a `:`; the group is what precedes it. */
const QUOTED_QUALIFIER = /(@\s*):|:(?=\s*@)/g;

/**
 * True when `goal` may run on a read connection beside other reads: every
 * predicate it calls is a known read. Wrappers such as
 * `checks:with_kb_schema_version/2` pass, and the goals they carry are
 * checked the same way.
 */
export function isConcurrentReadGoal(goal: string): boolean {
  const sentinel = maskWithQuotedAtomSentinel(goal);
  const keys = dictKeyColons(sentinel);
  if (QUOTED_CALL.test(sentinel)) return false;
  for (const match of sentinel.matchAll(QUOTED_QUALIFIER)) {
    if (!keys.has(match.index + (match[1]?.length ?? 0))) return false;
  }
  const code = maskPrologData(goal);
  const allowedColons = new Set<number>(keys);
  for (const match of code.matchAll(CALL)) {
    const [, first, second] = match as unknown as [string, string, string?];
    if (!isReadCall(first, second)) return false;
    if (second !== undefined && match.index !== undefined) {
      allowedColons.add(match.index + first.length);
    }
  }
  // Reject any `:` that is not part of an allowlisted `mod:pred(` call
  // (blocks whitespace-separated `mod : pred(...)` and zero-arity
  // module-qualified goals such as `derived_chr:clear_chr_facts`).
  for (
    let index = code.indexOf(":");
    index !== -1;
    index = code.indexOf(":", index + 1)
  ) {
    if (!allowedColons.has(index)) return false;
  }
  for (const match of code.matchAll(KB_ATOM)) {
    const atom = (match as unknown as [string, string])[1];
    if (!KB_READ_CALLEES.has(atom)) return false;
  }
  return true;
}
