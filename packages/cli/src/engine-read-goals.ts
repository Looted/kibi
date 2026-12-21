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

/** Whether a matched single-quoted token has a real unescaped closing quote. */
function isClosedSingleQuotedAtom(token: string): boolean {
  if (token.length < 2 || !token.startsWith("'") || !token.endsWith("'")) {
    return false;
  }
  let backslashes = 0;
  for (let i = token.length - 2; i >= 1 && token[i] === "\\"; i -= 1) {
    backslashes += 1;
  }
  return backslashes % 2 === 0;
}

/**
 * True when `goal` places a single-quoted atom in a callable functor
 * (`'shell'(...)`) or 0-arity goal (`true, 'halt'`, `once('kb_save')`,
 * `findall(X, 'halt', Xs)`, `user:'halt'`) position. Single-quoted atoms inside
 * normal predicate argument lists (`kb_assert_entity('REQ-1', ...)`) or `[...]`
 * lists are data terms, not goals.
 */
export function hasQuotedCallableGoal(goal: string): boolean {
  type Frame =
    | { readonly kind: "list" | "dict" | "group" | "args" | "meta_all" }
    | { readonly kind: "meta_second"; argIndex: number };

  const spans: Array<{ start: number; end: number; closedSingle: boolean }> =
    [];
  goal.replace(PROLOG_DATA, (data, offset: number) => {
    spans.push({
      start: offset,
      end: offset + data.length,
      closedSingle: isClosedSingleQuotedAtom(data),
    });
    return data;
  });

  const masked = maskPrologData(goal);
  const stack: Frame[] = [];
  let spanIdx = 0;

  const isGoalContext = (): boolean => {
    const top = stack[stack.length - 1];
    if (top === undefined) return true;
    if (top.kind === "group" || top.kind === "meta_all") return true;
    if (top.kind === "meta_second" && top.argIndex === 1) return true;
    return false;
  };

  for (let i = 0; i < masked.length; i += 1) {
    const active = spans[spanIdx];
    if (active !== undefined && i === active.start) {
      if (active.closedSingle) {
        const after = masked.slice(active.end);
        const before = masked.slice(0, active.start);
        if (/^\s*\(/.test(after)) {
          return true;
        }
        if (
          isGoalContext() &&
          /^\s*(?:$|[,;)]|->|\*->)/.test(after) &&
          /(?:^|[,;(:]|->|\*->|\\\+)\s*$/.test(before)
        ) {
          return true;
        }
      }
      i = active.end - 1;
      spanIdx += 1;
      continue;
    }

    const ch = masked[i];
    if (ch === "[") {
      stack.push({ kind: "list" });
    } else if (ch === "{") {
      stack.push({ kind: "dict" });
    } else if (ch === "(") {
      const before = masked.slice(0, i);
      const functor = /([A-Za-z_][A-Za-z0-9_]*)\s*$/.exec(before)?.[1];
      if (functor === undefined) {
        stack.push({ kind: "group" });
      } else if (
        functor === "once" ||
        functor === "rdf_transaction" ||
        functor === "forall" ||
        functor === "call"
      ) {
        stack.push({ kind: "meta_all" });
      } else if (functor === "findall" || functor === "aggregate_all") {
        stack.push({ kind: "meta_second", argIndex: 0 });
      } else {
        stack.push({ kind: "args" });
      }
    } else if (ch === ")" || ch === "]" || ch === "}") {
      stack.pop();
    } else if (ch === ",") {
      const top = stack[stack.length - 1];
      if (top?.kind === "meta_second") {
        top.argIndex += 1;
      }
    }
  }
  return false;
}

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
  return reads !== undefined && reads.has(name);
}

/**
 * True when `goal` may run on a read connection beside other reads: every
 * predicate it calls is a known read. Wrappers such as
 * `checks:with_kb_schema_version/2` pass, and the goals they carry are
 * checked the same way.
 */
export function isConcurrentReadGoal(goal: string): boolean {
  if (hasQuotedCallableGoal(goal)) return false;
  const code = maskPrologData(goal);
  if (/=\.\.|\b(?:halt|abort|break)\b/.test(code)) return false;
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
