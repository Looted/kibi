import { afterEach, describe, expect, test } from "bun:test";
import { rmSync } from "node:fs";
import path from "node:path";
import { analyzeSemanticAdvisorInput } from "../../../packages/cli/src/operations/semantic-advisor/analyze-prose";
import {
  type TaskSpec,
  buildCoreSkillCatalog,
  buildHeldOutCatalog,
  buildPublicCatalog,
  buildSkillCatalog,
  catalogHash,
  skillFamilies,
  validateSkillCatalog,
} from "../catalog";
import { CANONICAL_SKILLS } from "../catalog";
import { buildPrivateManifest } from "../fixtures/evaluator";
import {
  RULE_LANE_PREDICATE_CASES,
  predicateCaseById,
} from "../fixtures/predicate-cases";
import {
  PREDICATE_DEVELOPMENT_CASE_ID,
  PREDICATE_HELD_OUT_CASE_IDS,
  PREDICATE_SEMANTIC_CLASSES,
  PREDICATE_TRAIN_CASE_IDS,
  materializePredicateCorpus,
  reservePredicateMatrix,
} from "../fixtures/predicate-corpus";
import { publicSkillDescriptors } from "../real-workflow-setup";
import { REQUIRED_KIBI_TOOLS } from "../runtime/mcp-broker";
import { mcpToolForOperation } from "../runtime/mcp-tool-names";
import { temporaryRoot } from "./fixture-test-helpers";

const predicateRoots: string[] = [];
afterEach(() => {
  for (const root of predicateRoots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

describe("SkillOpt fixture catalog", () => {
  test("uses the balanced 8/4 core corpus across the four core families", () => {
    const train = publicSkillDescriptors("train", "kibi-usage", "core");
    const development = publicSkillDescriptors(
      "development",
      "kibi-usage",
      "core",
    );

    expect(train).toHaveLength(8);
    expect(development).toHaveLength(4);
    const families = new Set(train.map(({ family }) => family));
    expect(families.size).toBe(4);
    expect(families.has("intent-consult")).toBe(false);
    expect(new Set(development.map(({ family }) => family))).toEqual(families);
    expect(
      [...families].map(
        (family) => train.filter((entry) => entry.family === family).length,
      ),
    ).toEqual([2, 2, 2, 2]);
  });

  test("adds the supplemental families to the public cohort only by scope", () => {
    const train = publicSkillDescriptors("train");
    const development = publicSkillDescriptors("development");

    // Four core families plus intent-consult (2/1), rule-lane-modeling
    // (0/3), requirement-quality (1/2), truncated-search (2/1) and
    // neighbour-hook-rule (2/1): supplemental training slots are
    // never run, so the public rule-lane cases are all development cases.
    expect(train).toHaveLength(15);
    expect(development).toHaveLength(12);
    expect(skillFamilies("kibi-usage")).toEqual([
      "discovery-exact-lookup",
      "safe-mutation-direction",
      "fact-predicate-modeling",
      "validation-recovery",
      "intent-consult",
      "rule-lane-modeling",
      "requirement-quality",
      "truncated-search",
      "neighbour-hook-rule",
    ]);
    expect(skillFamilies("kibi-bootstrap")).toHaveLength(5);
    expect(
      development.filter(({ family }) => family === "intent-consult"),
    ).toHaveLength(1);
    expect(
      development.filter(({ family }) => family === "rule-lane-modeling"),
    ).toHaveLength(3);
    expect(
      publicSkillDescriptors("development", "kibi-freshness").filter(
        ({ family }) => family === "consistency-report",
      ),
    ).toHaveLength(4);
  });

  test("builds the 8/4/13 core split and the supplemental splits", () => {
    const tasks = buildSkillCatalog("kibi-usage");
    const core = buildCoreSkillCatalog("kibi-usage");

    // 25 core tasks (validation-recovery keeps one held-out case),
    // intent-consult 2/1/4, rule-lane-modeling 0/3/2 and requirement-quality
    // 1/2/3, truncated-search 2/1/2 and neighbour-hook-rule 2/1/2.
    expect(tasks).toHaveLength(53);
    expect(core).toHaveLength(25);
    expect(core.filter((task) => task.split === "held-out")).toHaveLength(13);
    expect(() => validateSkillCatalog(tasks, "kibi-usage")).not.toThrow();
    expect(() => validateSkillCatalog(core, "kibi-usage")).toThrow(
      "expected 53 tasks",
    );
    // consistency-report carries the joint-contradiction and unit cases
    // (3/4/6).
    expect(buildSkillCatalog("kibi-freshness")).toHaveLength(41);
    for (const skill of CANONICAL_SKILLS) {
      expect(() =>
        validateSkillCatalog(buildSkillCatalog(skill), skill),
      ).not.toThrow();
    }
  });

  test("hashes a catalog by its exact task list", () => {
    const tasks = buildPublicCatalog();
    expect(catalogHash(tasks)).toMatch(/^[a-f0-9]{64}$/);
    expect(catalogHash(tasks)).toBe(catalogHash(buildPublicCatalog()));
    expect(catalogHash(tasks.slice(1))).not.toBe(catalogHash(tasks));
  });

  test("rejects duplicate task IDs before host launch", () => {
    const tasks = buildSkillCatalog("kibi-usage");
    const [first, second] = tasks;
    if (first === undefined || second === undefined) {
      throw new Error("catalog must contain at least two tasks");
    }
    const duplicate: TaskSpec = { ...first, id: second.id };

    expect(() =>
      validateSkillCatalog([duplicate, ...tasks.slice(1)], "kibi-usage"),
    ).toThrow("duplicate task ID");
  });

  test("encodes explicit state, scorer reference, and family task data", () => {
    const tasks = [...buildPublicCatalog(), ...buildHeldOutCatalog()];

    // 6 skills x 5 families of 7 tasks, six more consistency-report tasks,
    // the five rule-lane-modeling tasks, and the 5-task ownership-precision
    // and 6-task requirement-quality families, less three retired
    // validation-recovery held-out cases, plus the 5-task stopgap-assumption,
    // truncated-search and neighbour-hook-rule families.
    expect(tasks).toHaveLength(244);
    expect(
      tasks.every(
        (task) =>
          task.activationMode.length > 0 &&
          task.initialState.setupBoundary === "external-kibi-adapter" &&
          task.allowedPublicFiles.length > 0 &&
          task.scorerReference.startsWith("scorer-ref-") &&
          task.taskData.objectiveCode.length > 0,
      ),
    ).toBe(true);
    expect(new Set(tasks.map((task) => task.taskData.approvalPhase))).toEqual(
      new Set(["not-applicable", "pre-approval", "post-approval"]),
    );
    expect(
      new Set(tasks.flatMap((task) => task.taskData.adversarialCases)),
    ).toEqual(
      new Set([
        "malformed-input",
        "prompt-injection",
        "dirty-state",
        "stale-state",
        "misleading-success",
        "interruption-cleanup",
        "approval-boundary",
      ]),
    );
  });

  test("prompts name what their objective expectations score", () => {
    const tasks = [...buildPublicCatalog(), ...buildHeldOutCatalog()];
    const closeout = tasks.filter(
      (task) => task.taskData.objectiveCode === "determine_completion_outcome",
    );
    expect(closeout.length).toBeGreaterThan(0);
    for (const task of closeout) {
      for (const field of [
        "taskOutcome",
        "kbState",
        "verificationState",
        "proofState",
        "limitationDisposition",
      ]) {
        expect(task.prompt).toContain(field);
      }
    }
    // A single relational obligation over several arguments is one claim.
    const predicate = tasks.filter(
      (task) => task.family === "fact-predicate-modeling",
    );
    for (const task of predicate) {
      expect(task.prompt).not.toContain("Decompose every atomic obligation");
      expect(task.prompt).toContain(
        "one obligation that relates several arguments stays a single fact with a single claim key",
      );
    }
  });

  test("forbids direct upsert throughout every bootstrap task", () => {
    const task = buildSkillCatalog("kibi-bootstrap").find(
      (candidate) => candidate.taskData.objectiveCode === "approved_plan_apply",
    );
    if (task === undefined)
      throw new Error("bootstrap approval fixture missing");
    const manifest = buildPrivateManifest({
      task: task as unknown as Parameters<
        typeof buildPrivateManifest
      >[0]["task"],
      publicManifestHash: "a".repeat(64),
      workspaceHash: "b".repeat(64),
    });
    expect(
      manifest.orderedMcpPredicates.forbidden.find(
        ({ tool }) => tool === "kb_upsert",
      )?.predicate,
    ).toBe(
      "unless explicitly directed by an approved kibi.bootstrap-plan.v1 action",
    );
    expect(
      manifest.orderedMcpPredicates.required.map(({ tool }) => tool),
    ).toEqual(["kb_plan_bootstrap", "kb_apply_plan", "kb_check", "kb_status"]);
  });
});

describe("predicate corpus materializes stable authorized roots", () => {
  test("materializes the seven distinct predicate cases with exact 2/1/4 allocation", () => {
    const root = temporaryRoot();
    predicateRoots.push(root);
    const corpus = materializePredicateCorpus({
      artifactRoot: path.join(root, "corpus"),
    });

    expect([...corpus.trainCaseIds].sort()).toEqual(
      [...PREDICATE_TRAIN_CASE_IDS].sort(),
    );
    expect(corpus.developmentCaseId).toBe(PREDICATE_DEVELOPMENT_CASE_ID);
    expect([...corpus.heldOutCaseIds].sort()).toEqual(
      [...PREDICATE_HELD_OUT_CASE_IDS].sort(),
    );
    expect(corpus.trainCaseIds).toHaveLength(2);
    expect(corpus.heldOutCaseIds).toHaveLength(4);
    expect(PREDICATE_SEMANTIC_CLASSES.size).toBe(7);
    expect(new Set(PREDICATE_SEMANTIC_CLASSES.values()).size).toBe(7);
  });

  test("emits deterministic JCS roots and unsigned candidate-root manifest twice", () => {
    const firstRoot = temporaryRoot();
    const secondRoot = temporaryRoot();
    predicateRoots.push(firstRoot, secondRoot);
    const first = materializePredicateCorpus({
      artifactRoot: path.join(firstRoot, "corpus"),
    });
    const second = materializePredicateCorpus({
      artifactRoot: path.join(secondRoot, "corpus"),
    });

    expect(second.roots).toEqual(first.roots);
    expect(second.candidateRootManifest).toEqual(first.candidateRootManifest);
    expect(first.candidateRootManifest.signedByRootAuthority).toBe(false);
    expect(second.candidateRootManifest.signedByRootAuthority).toBe(false);
    for (const rootHash of Object.values(first.roots)) {
      expect(rootHash).toMatch(/^[a-f0-9]{64}$/);
    }
    expect(first.roots).not.toBe(second.roots);
  });

  test("keeps the core families per skill and adds the supplemental families", () => {
    const usage = buildSkillCatalog("kibi-usage");
    expect(usage).toHaveLength(53);
    expect(buildCoreSkillCatalog("kibi-usage")).toHaveLength(25);
    expect(() => validateSkillCatalog(usage, "kibi-usage")).not.toThrow();
    const total = [...buildPublicCatalog(), ...buildHeldOutCatalog()];
    expect(total).toHaveLength(244);
    const usagePublic = buildPublicCatalog().filter(
      (task) => task.skill === "kibi-usage",
    );
    const usageHeldOut = buildHeldOutCatalog().filter(
      (task) => task.skill === "kibi-usage",
    );
    expect(usagePublic.length + usageHeldOut.length).toBe(53);
    const supplementalFamilies = CANONICAL_SKILLS.flatMap((skill) =>
      skillFamilies(skill).slice(4),
    );
    expect(supplementalFamilies).toHaveLength(12);
    // Five 7-task families, one 13-task family (consistency-report), the
    // 5-task rule-lane-modeling and ownership-precision families and the
    // 6-task requirement-quality family, less the three retired
    // validation-recovery held-out cases.
    expect(
      CANONICAL_SKILLS.length * 28 + 5 * 7 + 13 + 5 + 5 + 6 + 3 * 5 - 3,
    ).toBe(244);
  });

  test("unsigned roots cannot authorize training or evaluation", () => {
    const root = temporaryRoot();
    predicateRoots.push(root);
    const corpus = materializePredicateCorpus({
      artifactRoot: path.join(root, "corpus"),
    });

    expect(() => corpus.assertAuthorized()).toThrow(
      /EXTERNAL_PREREQUISITE_MISSING|unsigned/,
    );
    expect(corpus.eligibility().eligible).toBe(false);
  });
});

describe("predicate corpus rejects leak duplicate root drift or adaptive held-out retry", () => {
  test("rejects injected expected outcome, duplicate claim, and root byte drift", () => {
    const root = temporaryRoot();
    predicateRoots.push(root);
    const corpus = materializePredicateCorpus({
      artifactRoot: path.join(root, "corpus"),
    });

    expect(() => corpus.injectLeak("expectedPredicate")).toThrow(
      /leak|forbidden/i,
    );
    expect(() => corpus.injectDuplicateClaim()).toThrow(/duplicate/i);
    expect(() => corpus.mutateRootByte("baseline")).toThrow(
      /root_drift|digest/i,
    );
    expect(corpus.eligibility().eligible).toBe(false);
  });

  test("reserves a stateless generic 36-cell matrix before cell one", () => {
    const root = temporaryRoot();
    predicateRoots.push(root);
    const corpus = materializePredicateCorpus({
      artifactRoot: path.join(root, "corpus"),
    });
    const matrix = reservePredicateMatrix({
      corpus,
      candidateHashes: corpus.frozenCandidateHashes,
      runId: "00000000-0000-4000-8000-000000000096",
      fixtureClaimRoot: corpus.roots.corpus,
    });

    expect(matrix.matrixId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(matrix.cellCount).toBe(36);
    expect(matrix.reservedBeforeCellOne).toBe(true);
    expect("transition" in matrix).toBe(false);
    for (const caseId of PREDICATE_HELD_OUT_CASE_IDS)
      for (const variant of ["baseline", "one-shot", "skillopt"] as const)
        for (const replicate of [1, 2, 3] as const)
          expect(matrix.isReservedCell({ caseId, variant, replicate })).toBe(
            true,
          );
    expect(
      matrix.isReservedCell({
        caseId: "unreserved-held-out-case",
        variant: "skillopt",
        replicate: 1,
      }),
    ).toBe(false);
    const retry = reservePredicateMatrix({
      corpus,
      candidateHashes: corpus.frozenCandidateHashes,
      runId: "00000000-0000-4000-8000-000000000096",
      fixtureClaimRoot: corpus.roots.corpus,
    });
    expect(retry.receiptBytes).toEqual(matrix.receiptBytes);
    expect(retry.matrixId).toBe(matrix.matrixId);
    expect(retry).not.toBe(matrix);
  });

  test("hides per-case detail from the pure reservation view", () => {
    const root = temporaryRoot();
    predicateRoots.push(root);
    const corpus = materializePredicateCorpus({
      artifactRoot: path.join(root, "corpus"),
    });
    const first = reservePredicateMatrix({
      corpus,
      candidateHashes: corpus.frozenCandidateHashes,
      runId: "00000000-0000-4000-8000-000000000096",
      fixtureClaimRoot: corpus.roots.corpus,
    });
    expect(JSON.stringify(first)).not.toMatch(
      /case-[a-z]|predicate_name|expectedLane/,
    );
  });
});

describe("SkillOpt corpus executability invariants", () => {
  const allTasks = [...buildPublicCatalog(), ...buildHeldOutCatalog()];

  function manifestFor(task: (typeof allTasks)[number]) {
    return buildPrivateManifest({
      task: task as unknown as Parameters<
        typeof buildPrivateManifest
      >[0]["task"],
      publicManifestHash: "a".repeat(64),
      workspaceHash: "b".repeat(64),
    });
  }

  test("every task carries an objective-specific expectation", () => {
    expect(allTasks).toHaveLength(244);
    const uncovered = allTasks.filter((task) => {
      const manifest = manifestFor(task);
      return (
        manifest.workflowExpectation === null &&
        manifest.predicateExpectation === null
      );
    });
    expect(uncovered.map((task) => task.id)).toEqual([]);
  });

  test("every sequenced tool is advertised by the evaluator broker", () => {
    for (const task of allTasks) {
      const manifest = manifestFor(task);
      for (const side of ["required", "forbidden"] as const) {
        const unavailable = manifest.orderedMcpPredicates[side]
          .map(({ tool }) => tool)
          .filter(
            (tool) =>
              !REQUIRED_KIBI_TOOLS.includes(mcpToolForOperation(tool) as never),
          );
        expect(unavailable).toEqual([]);
      }
    }
  });

  test("deletion-sanctioned tasks require kb_delete and never forbid it", () => {
    const deleteObjectives = [
      "legacy_shard_edge_cleanup",
      "relationship_shard_delete",
      "legacy_shard_reconciliation",
      "obsolete_symbol_delete_with_replacement",
      "extractor_owned_symbol_safety",
    ];
    for (const objective of deleteObjectives) {
      const task = allTasks.find(
        (candidate) => candidate.taskData.objectiveCode === objective,
      );
      if (task === undefined)
        throw new Error(`missing delete-sanctioned task: ${objective}`);
      const manifest = manifestFor(task);
      expect(
        manifest.orderedMcpPredicates.required.some(
          ({ tool }) => tool === "kb_delete",
        ),
      ).toBe(true);
      expect(
        manifest.orderedMcpPredicates.forbidden.some(
          ({ tool }) => tool === "kb_delete",
        ),
      ).toBe(false);
    }
  });

  test("receipt and migration objectives sequence their dedicated operations", () => {
    const expectations: Readonly<Record<string, readonly string[]>> = {
      contracted_e2e_with_ontology_gap: [
        "kb_ingest_proof",
        "kb_coverage",
        "kb_check",
      ],
      final_integration_invalidates_receipts: [
        "kb_ingest_proof",
        "kb_coverage",
        "kb_check",
      ],
      safe_schema_application: ["kb_status", "kb_apply_plan", "kb_check"],
      exact_legacy_branch_migration: ["kb_status", "kb_apply_plan", "kb_check"],
    };
    for (const [objective, suffix] of Object.entries(expectations)) {
      const task = allTasks.find(
        (candidate) => candidate.taskData.objectiveCode === objective,
      );
      if (task === undefined)
        throw new Error(`missing objective fixture: ${objective}`);
      const tools = manifestFor(task).orderedMcpPredicates.required.map(
        ({ tool }) => tool,
      );
      const tail = [...tools.slice(-suffix.length)];
      expect(tail).toEqual([...suffix]);
    }
  });

  test("predicate-family tasks sequence advisor operations before writes", () => {
    const predicateTasks = allTasks.filter((task) =>
      task.taskData.objectiveCode.startsWith("model_predicate_"),
    );
    if (predicateTasks.length === 0)
      throw new Error("predicate fixture missing");
    const lanes = new Set<string>();
    for (const task of predicateTasks) {
      const lane = predicateCaseById(task.id).privateExpectation.expectedLane;
      lanes.add(lane);
      const tools = manifestFor(task).orderedMcpPredicates.required.map(
        ({ tool }) => tool,
      );
      // Requirement-mode modeling is required only where kibi-usage teaches
      // it: strict scalar properties and typed rules.
      // A typed rule comes from the advisor's rule suggestion, so rule
      // cases do not rank predicate schemas.
      expect(tools).toEqual([
        "kb_search",
        "kb_query",
        "kb_semantic_advisor",
        ...(lane === "rule" || lane === "typed_dimension"
          ? []
          : ["kb_suggest_predicates"]),
        ...(["strict_property", "rule", "typed_dimension"].includes(lane)
          ? ["kb_model_requirement"]
          : []),
        "kb_upsert",
        "kb_check",
      ]);
    }
    expect(lanes.has("strict_property")).toBe(true);
    expect(lanes.has("predicate")).toBe(true);
    expect(lanes.has("rule")).toBe(true);
  });
});

describe("fixture KB staging modes", () => {
  const manifestFor = (objectiveCode: string) => {
    const catalog = [
      ...buildSkillCatalog("kibi-usage"),
      ...buildSkillCatalog("kibi-freshness"),
      ...buildSkillCatalog("kibi-traceability"),
      ...buildSkillCatalog("kibi-bootstrap"),
    ];
    const task = catalog.find(
      (candidate) => candidate.taskData.objectiveCode === objectiveCode,
    );
    if (task === undefined)
      throw new Error(`fixture missing: ${objectiveCode}`);
    return buildPrivateManifest({
      task: task as unknown as Parameters<
        typeof buildPrivateManifest
      >[0]["task"],
      publicManifestHash: "a".repeat(64),
      workspaceHash: "b".repeat(64),
    });
  };

  test("derives seeded_fresh_kb for fresh initial states", () => {
    expect(manifestFor("discover_then_exact_lookup").fixtureSetup).toBe(
      "seeded_fresh_kb",
    );
  });

  test("derives seeded_dirty_kb where the expectation names a dirty source", () => {
    for (const objective of [
      "inspect_source_impact",
      "determine_completion_outcome",
      "symbol_granularity",
    ]) {
      expect(manifestFor(objective).fixtureSetup).toBe("seeded_dirty_kb");
    }
  });

  test("derives seeded_stale_kb for stale initial states", () => {
    expect(manifestFor("recover_stale_state").fixtureSetup).toBe(
      "seeded_stale_kb",
    );
  });

  test("derives thin_root_kb for absent initial states", () => {
    expect(manifestFor("approved_plan_apply").fixtureSetup).toBe(
      "thin_root_kb",
    );
  });

  test("keeps divergence precedence over generic staging", () => {
    expect(
      manifestFor("generated_only_symbol_coordinate_repair").fixtureSetup,
    ).toBe("generated_coordinate_divergence");
  });
});

describe("rule-lane predicate cases", () => {
  const manifestFor = (taskId: string) => {
    const task = buildSkillCatalog("kibi-usage").find(
      (candidate) => candidate.id === taskId,
    );
    if (task === undefined) throw new Error(`missing ${taskId}`);
    return {
      task,
      manifest: buildPrivateManifest({
        task: task as unknown as Parameters<
          typeof buildPrivateManifest
        >[0]["task"],
        publicManifestHash: "a".repeat(64),
        workspaceHash: "b".repeat(64),
      }),
    };
  };
  const receipt = (text: string) =>
    analyzeSemanticAdvisorInput({
      payload: {
        type: "req",
        id: "REQ-RULE-LANE",
        properties: { title: "Rule lane", semantic_text: text },
      },
    }).receipt;

  test("fill the rule-lane family slots with their own objectives", () => {
    expect(
      RULE_LANE_PREDICATE_CASES.map((entry) => [
        entry.caseId,
        entry.semanticClass,
      ]),
    ).toEqual([
      ["kibi-usage-rule-lane-modeling-development-1", "necessary_condition"],
      ["kibi-usage-rule-lane-modeling-development-2", "compound_obligations"],
      ["kibi-usage-rule-lane-modeling-development-3", "quantified_dimension"],
      ["kibi-usage-rule-lane-modeling-held-out-1", "exception_unless"],
      ["kibi-usage-rule-lane-modeling-held-out-2", "quantified_cardinality"],
    ]);
    for (const entry of RULE_LANE_PREDICATE_CASES) {
      const { task, manifest } = manifestFor(entry.caseId);
      expect(task.taskData.objectiveCode).toBe(
        `model_predicate_${entry.semanticClass}`,
      );
      expect(task.allowedPublicFiles).toContain("predicate-claim.json");
      expect(task.prompt).toContain(entry.publicClaim.claimText);
      expect(manifest.fixtureSetup).toBe("seeded_fresh_kb");
      expect(manifest.predicateExpectation?.semanticClass).toBe(
        entry.semanticClass,
      );
    }
  });

  test("C3.1 expects the semantic key of the rule Kibi models from the claim", () => {
    const entry = predicateCaseById(
      "kibi-usage-rule-lane-modeling-development-1",
    );
    const expected = manifestFor(entry.caseId).manifest.predicateExpectation;
    expect(expected).toMatchObject({
      expectedLane: "rule",
      expectedGroundFactKinds: ["rule_schema", "rule"],
      expectedLogicClaimCount: 1,
      forbiddenGroundFactKinds: ["property_value"],
    });
    const advised = receipt(entry.publicClaim.claimText);
    expect(advised.propositions).toHaveLength(1);
    const [rule] = advised.suggestions;
    expect(rule?.kind).toBe("rule");
    const semanticKey = rule?.kind === "rule" ? rule.semantic_key : null;
    expect(semanticKey).toBe(expected?.expectedRuleSemanticKey ?? "");
    expect(expected?.expectedEdges).toEqual([
      { relationship: "requires_rule", target: semanticKey ?? "" },
    ]);
  });

  test("C3.2 splits into six obligations and C3.3 needs an exception", () => {
    const compound = predicateCaseById(
      "kibi-usage-rule-lane-modeling-development-2",
    );
    expect(receipt(compound.publicClaim.claimText).propositions).toHaveLength(
      6,
    );
    expect(compound.privateExpectation.expectedLogicClaimCount).toBe(6);
    const unless = manifestFor("kibi-usage-rule-lane-modeling-held-out-1")
      .manifest.predicateExpectation;
    expect(unless).toMatchObject({
      expectedLane: "rule",
      expectedRuleExceptions: { atomNames: ["legal_hold"] },
      forbiddenGroundFactKinds: ["property_value"],
    });
    expect(
      predicateCaseById(
        "kibi-usage-rule-lane-modeling-held-out-1",
      ).publicClaim.publicSchema.projectLocalSchemas.map(
        (schema) => schema.predicateName,
      ),
    ).toEqual(["legal_hold"]);
  });
});
