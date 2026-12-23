import { describe, expect, test } from "bun:test";
import {
  isConcurrentReadGoal,
  maskPrologData,
} from "../src/engine-read-goals.js";

describe("isConcurrentReadGoal", () => {
  test("accepts the typed reads the engine and the operations send", () => {
    for (const goal of [
      "kb_query_entities(none, none, [], none, 10, 0, Rows, Count, Consumed)",
      "kb_search_entities(req, 'x', 10, 0, Rows, Count)",
      "findall(Id, kb_entity(Id, req, _), Ids)",
      "kb_relationship(implements, A, B)",
      "kb_relationship_edges([implements], Ids, Edges)",
      "kb_entity_ids(Ids)",
      "kb_graph(G)",
      "kb_negative_path_facts(Ids, Rows)",
      "status:kb_status_json(JsonString)",
      "checks:check_all_json(JsonString)",
      "checks:check_selected_json(['symbol-coverage'], JsonString)",
      "checks:with_kb_schema_version(2, checks:check_all_json(J))",
      "discovery:coverage_report_json(J)",
      "discovery:coverage_evidence_json([], per_contract, _{}, 's', 't', 900, J)",
      "discovery:evidence_floor_json(per_contract, _{'TEST-001': 'sha1', 'TEST-002': ['a', 'b']}, 's', 't', 900, J)",
      "discovery:evidence_floor_json(per_contract, _{}, 's', 't', 900, J)",
      "discovery:find_gaps_json(none, [], [], [], none, 100, 0, J)",
      "discovery:graph_expand_json([], [], 'outgoing', 1, [], 200, 500, J)",
      "discovery:search_answer_verdicts_json(['REQ-x'], J)",
      "discovery:unapproved_implemented_json(all, J)",
      "discovery:test_receipt_states_json(per_contract, _{}, 's', 't', 900, J)",
      "discovery:requirement_proof_json('REQ-x', _{}, J)",
      "discovery:symbol_proof_json('SYM-x', _{}, J)",
      "discovery:ask_schemas_json(all, none, 0, J)",
      "discovery:ask_predicate_json(all, 'p', none, none, all, none, 0, J)",
      "discovery:ask_property_json('k', none, all, 0, J)",
      "discovery:ask_fact_kind_json('subject', 0, J)",
      "domain_subjects:subject_domain_json('k', J)",
      "domain_subjects:positive_scenario_gaps_json(J)",
      "claim_obligations:proof_contract_claim_issues_json(J)",
      "claim_obligations:proof_contract_claim_candidates_json(J)",
      "claim_obligations:claim_model_check_json('k', '{}', '{}', J)",
      "claim_obligations:test_claim_obligations_json('T', '[]', 'k', J)",
      "code_certificates:code_certificate_check_json('{}', J)",
      "true",
      "aggregate_all(count, kb_entity(_, req, _), N)",
    ]) {
      expect([goal, isConcurrentReadGoal(goal)]).toStrictEqual([goal, true]);
    }
  });

  test("runs an unreviewed report-module predicate alone", () => {
    // Default-deny: a report module allows only its listed read predicates,
    // so a predicate nobody has reviewed is exclusive before anyone lists it,
    // and a write predicate of a report module never rides along with a read.
    for (const goal of [
      "status:some_unknown_predicate(X)",
      "semantic_quality:set_ontology_quality_overrides(0.5, 3)",
      "status:kb_status_json(J), semantic_quality:set_ontology_quality_overrides(0.5, 3)",
      "discovery:coverage_report_json(J), discovery:some_unknown_predicate(X)",
      "requirement_proof:inventory_entry_status(X, Y)",
      "checks:check_all_json(J), checks:some_unknown_predicate(X)",
    ]) {
      expect([goal, isConcurrentReadGoal(goal)]).toStrictEqual([goal, false]);
    }
  });

  test("refuses writes, staging, module loads and unknown predicates", () => {
    for (const goal of [
      "kb_assert_entity(req, [])",
      "kb_retract_relationship(a, b, c)",
      "kb_commit_upsert(a, b, c, d, e)",
      "kb_preview_upsert_contradiction(a, b, c)",
      "kb_save",
      "kb_sync_checkpoint",
      "kb_attach('/x')",
      "kb_storage_export('/x')",
      "rdf_transaction((kb_entity(a, b, c)))",
      "use_module('/x/discovery.pl')",
      "checks:what_if_analysis_json(E, J)",
      "discovery:write_thing(J)",
      "kb:kb_entity(a, b, c)",
      "kb_entity(a, b, c), unknown_pred(X)",
      "findall(X, (kb_entity(X, _, _), kb_assert_entity(x, [])), L)",
      "assertz(foo(1))",
    ]) {
      expect([goal, isConcurrentReadGoal(goal)]).toStrictEqual([goal, false]);
    }
  });

  test("blocks allowlist bypass attempts (whitespace colons, quoted functors, zero-arity qualified goals, predsort)", () => {
    for (const goal of [
      "kb : kb_entity(a, b, c)",
      "evil : findall(X, true, L)",
      "checks : check_all_json(J)",
      "semantic_quality:'set_ontology_quality_overrides'(0.5, 3)",
      "semantic_quality : 'set_ontology_quality_overrides'(0.5, 3)",
      "'semantic_quality':set_ontology_quality_overrides(0.5, 3)",
      "'kb_assert_entity'(req, [])",
      "'kb_assert_entity' (req, [])",
      "derived_chr:clear_chr_facts",
      "checks:check_all_json(J), derived_chr:clear_chr_facts",
      "predsort(my_cmp, L, S)",
      "kb_entity(X, Y, {kb: derived_chr:clear_chr_facts})",
      "discovery:coverage_report_json(J), x(_{a: 1}, kb:kb_entity(A, B, C))",
      "f(_{a: m:kb_entity(A, B, C)})",
    ]) {
      expect([goal, isConcurrentReadGoal(goal)]).toStrictEqual([goal, false]);
    }
  });

  test("ignores names inside quoted text and comments", () => {
    expect(
      isConcurrentReadGoal("kb_entity('kb_save(x)', req, _) % kb_save(y)"),
    ).toBe(true);
    expect(isConcurrentReadGoal('kb_entity("kb_assert_entity(", req, _)')).toBe(
      true,
    );
    expect(isConcurrentReadGoal("kb_entity(_, req, _) /* kb_save */")).toBe(
      true,
    );
  });

  test("masks quoted data and comments but keeps offsets", () => {
    expect(maskPrologData("a('b') % c\nd")).toBe("a(   )    \nd");
  });
});

describe("quoted text that does not close", () => {
  test("runs to the end of the goal", () => {
    expect(maskPrologData("a('b, c")).toBe("a(     ");
    expect(maskPrologData("a('b''c")).toBe("a(     ");
  });

  test("is left as written when the goal ends in a lone backslash", () => {
    expect(maskPrologData("a('b\\")).toBe("a('b\\");
    // What follows the unread quote is still scanned.
    expect(maskPrologData('a(\'"b"c\\')).toBe("a('   c\\");
  });

  test("closes at its last doubled quote before a lone backslash", () => {
    expect(maskPrologData("'a''b\\")).toBe("   'b\\");
  });
});

describe("goals of millions of characters", () => {
  test("are masked and classified without running out of stack", () => {
    for (const body of ["a", "\\n", '""']) {
      const goal = `kb_entity("${body.repeat(8_000_000)}", T, P)`;
      expect(maskPrologData(goal)).toHaveLength(goal.length);
      expect(isConcurrentReadGoal(goal)).toBe(true);
    }
  }, 30_000);
});
