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
      "checks:with_kb_schema_version(2, checks:check_all_json(J))",
      "discovery:coverage_report_json(J)",
      "domain_subjects:subject_domain_json('k', J)",
      "true",
      "aggregate_all(count, kb_entity(_, req, _), N)",
    ]) {
      expect([goal, isConcurrentReadGoal(goal)]).toStrictEqual([goal, true]);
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
