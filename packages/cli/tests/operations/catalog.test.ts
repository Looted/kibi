import { describe, expect, test } from "bun:test";

import { OPERATION_CATALOG, getSpec, listSpecs } from "@getkibi/cli/operations";
import { applyPlanSpec } from "../../src/public/operations/specs/planning.js";

const EXPECTED_CLI_NAMES = {
  kb_query: "query",
  kb_search: "search",
  kb_status: "status",
  kb_skills_list: "skills list",
  kb_skills_load: "skills load",
  kb_skills_read: "skills read",
  kb_skills: "skill",
  kb_find_gaps: "find-gaps",
  kb_coverage: "coverage",
  kb_graph: "graph",
  kb_semantic_advisor: "semantic-advisor",
  kb_model_requirement: "model-requirement",
  kb_suggest_predicates: "suggest-predicates",
  kb_model: "model",
  kb_plan_bootstrap: "plan-bootstrap",
  kb_validate_upsert: "validate-upsert",
  kb_upsert: "upsert",
  kb_record: "record",
  kb_delete: "delete",
  kb_supersede: "supersede",
  kb_check: "check",
  kb_sparql_remote: "sparql-remote",
  kb_compile_intent: "compile-intent",
  kb_apply_plan: "apply-plan",
  kb_ingest_proof: "ingest-proof",
  kb_prepare_impact_review: "prepare-impact-review",
  kb_author_impact_review: "author-impact-review",
  kb_review_firm_edit: "review-firm-edit",
} as const;

const PROLOG_FREE_OPERATIONS = new Set([
  "kb_skills_list",
  "kb_skills_load",
  "kb_skills_read",
  "kb_skills",
  "kb_status",
  "kb_semantic_advisor",
  "kb_plan_bootstrap",
  "kb_sparql_remote",
  "kb_prepare_impact_review",
  "kb_author_impact_review",
  "kb_review_firm_edit",
]);

const VALID_EFFECTS = new Set([
  "local-read",
  "kb-read",
  "workspace-read",
  "network-read",
  "kb-write",
  "workspace-write",
]);

describe("public operation catalog", () => {
  test("contains exactly the 28 unique operations and CLI routes", () => {
    expect(OPERATION_CATALOG).toHaveLength(28);
    expect(new Set(OPERATION_CATALOG.map(({ name }) => name)).size).toBe(28);
    expect(
      Object.fromEntries(
        OPERATION_CATALOG.map(({ name, cliName }) => [name, cliName]),
      ),
    ).toEqual(EXPECTED_CLI_NAMES);
  });

  test("declares Prolog requirements and valid non-empty effects", () => {
    for (const spec of OPERATION_CATALOG) {
      expect(spec.requiresProlog).toBe(!PROLOG_FREE_OPERATIONS.has(spec.name));
      expect(spec.effects.length).toBeGreaterThan(0);
      for (const effect of spec.effects) {
        expect(VALID_EFFECTS.has(effect)).toBe(true);
      }
    }
  });

  test("exposes immutable list and exact lookup helpers", () => {
    expect(listSpecs()).toHaveLength(OPERATION_CATALOG.length);
    for (const spec of OPERATION_CATALOG) {
      const decorated = getSpec(spec.name);
      expect(decorated).toMatchObject({
        name: spec.name,
        resultVersion: `kibi.${spec.name}.v1`,
      });
      expect(decorated.outputSchema).toBeDefined();
    }
  });

  test("accepts either an approved plan or a typed recovery journal", () => {
    const schema = applyPlanSpec.businessInputSchema as Record<string, unknown>;
    expect(Array.isArray(schema.oneOf)).toBe(true);
    expect(schema.properties).toMatchObject({
      recoveryJournalId: {
        type: "string",
        pattern: "^[A-Za-z0-9._-]+$",
      },
    });
  });
});
