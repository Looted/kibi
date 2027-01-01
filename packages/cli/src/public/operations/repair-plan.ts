import { createHash } from "node:crypto";

export const REPAIR_PLAN_VERSION = "kibi.repair-plan.v1" as const;

type RepairPhaseDefinition = {
  readonly order: number;
  readonly objective: string;
  readonly workflowSteps: readonly string[];
  readonly validationRules: readonly string[];
  readonly writePolicy:
    | "analysis_then_sequential_upsert"
    | "review_then_sequential_upsert"
    | "sequential_upsert"
    | "execute_then_append_receipt"
    | "refresh_then_sync"
    | "runtime_recovery";
};

const REPAIR_PHASES = {
  requirement_source: {
    order: 5,
    objective:
      "Bind the requirement to its current authored source before semantic analysis.",
    workflowSteps: ["kb_query", "kb_validate_upsert", "kb_upsert", "kb_check"],
    validationRules: ["required-fields", "no-dangling-refs"],
    writePolicy: "sequential_upsert",
  },
  semantic_inventory: {
    order: 10,
    objective:
      "Produce and persist a complete source-bound proposition inventory.",
    workflowSteps: [
      "kb_semantic_advisor",
      "kb_validate_upsert",
      "kb_upsert",
      "kb_check",
    ],
    validationRules: ["semantic-completeness", "logic-coverage"],
    writePolicy: "analysis_then_sequential_upsert",
  },
  semantic_resolution: {
    order: 20,
    objective:
      "Resolve ambiguity or ontology gaps without treating unresolved prose as modeled.",
    workflowSteps: [
      "kb_semantic_advisor",
      "kb_suggest_predicates",
      "kb_model_requirement",
      "kb_validate_upsert",
      "kb_upsert",
      "kb_check",
    ],
    validationRules: [
      "semantic-completeness",
      "logic-coverage",
      "predicate-verifiability",
      "rule-safety",
      "rule-verifiability",
    ],
    writePolicy: "review_then_sequential_upsert",
  },
  ground_endpoints: {
    order: 30,
    objective:
      "Create or repair exactly one validated logical endpoint for each modeled proposition.",
    workflowSteps: [
      "kb_suggest_predicates",
      "kb_model_requirement",
      "kb_validate_upsert",
      "kb_upsert",
      "kb_check",
    ],
    validationRules: [
      "strict-fact-shape",
      "predicate-verifiability",
      "rule-safety",
      "rule-verifiability",
      "logic-coverage",
    ],
    writePolicy: "review_then_sequential_upsert",
  },
  manifest_links: {
    order: 40,
    objective:
      "Persist the exact claim manifest and link it one-to-one to existing logical endpoints.",
    workflowSteps: ["kb_query", "kb_validate_upsert", "kb_upsert", "kb_check"],
    validationRules: [
      "semantic-completeness",
      "logic-coverage",
      "predicate-verifiability",
      "rule-safety",
      "rule-verifiability",
      "no-dangling-refs",
    ],
    writePolicy: "sequential_upsert",
  },
  contradiction_resolution: {
    order: 50,
    objective:
      "Inspect exact contradiction witnesses and supersede or reconcile conflicting requirements.",
    workflowSteps: ["kb_query", "kb_validate_upsert", "kb_upsert", "kb_check"],
    validationRules: ["domain-contradictions", "logic-coverage"],
    writePolicy: "review_then_sequential_upsert",
  },
  scenario_endpoints: {
    order: 60,
    objective:
      "Create a scenario endpoint and link the requirement through specified_by.",
    workflowSteps: ["kb_query", "kb_validate_upsert", "kb_upsert", "kb_check"],
    validationRules: ["must-priority-coverage", "no-dangling-refs"],
    writePolicy: "sequential_upsert",
  },
  dimension_grounding: {
    order: 64,
    objective:
      "Ground each quantified claim (each, every, all, or a cardinality bound) on what varies: an integer count or bound, a set of members, a rule over a variable, or a state machine. If the quantifier ranges over nothing, record a dimension_waiver on the grounding fact for a person to approve, and record their approval in the same pull request.",
    workflowSteps: [
      "kb_model_requirement",
      "kb_validate_upsert",
      "kb_upsert",
      "kb_check",
    ],
    validationRules: ["no-dangling-refs"],
    writePolicy: "sequential_upsert",
  },
  case_scenarios: {
    order: 66,
    objective:
      "Cover each uncovered rejection case: add a scenario whose assumes fact states the case's assumption (a value past the bound, a value outside the set), expects rejection or error, is linked with specified_by and is verified by a passing end-to-end test. Each repair lists caseSkeletons, upsert-ready draft scenarios and their assumed facts: fill in the placeholders, verify the scenario by a test, then set its status to active (a draft never covers a case). If a person accepts the cases as covered another way, record a case_waiver on the grounding fact for them to approve, and record their approval in the same pull request.",
    workflowSteps: [
      "kb_coverage",
      "kb_validate_upsert",
      "kb_upsert",
      "kb_check",
    ],
    validationRules: ["scenario-outcome-mismatch", "no-dangling-refs"],
    writePolicy: "sequential_upsert",
  },
  domain_witnesses: {
    order: 67,
    objective:
      "Witness each member a domain-bound set fact names: make a passing test of the requirement record a kibi.case-witness.v1 observation with the fact's subject and property and the member as value, then run kibi prove. A member the code has and the fact does not name (domain_member_unnamed) belongs in the fact's value_set; a domain Kibi cannot read (domain_unreadable) needs a plain list export or a domain_field.",
    workflowSteps: [
      "kb_coverage",
      "execute_proof_run",
      "kb_ingest_proof",
      "kb_check",
    ],
    validationRules: ["domain-member-uncovered"],
    writePolicy: "execute_then_append_receipt",
  },
  negative_scenarios: {
    order: 65,
    objective:
      "Add a scenario that expects rejection or error and assumes a value the requirement forbids (see suggestedNegatives), link it with specified_by and verify it with a passing end-to-end test.",
    workflowSteps: ["kb_query", "kb_validate_upsert", "kb_upsert", "kb_check"],
    validationRules: ["scenario-outcome-mismatch", "no-dangling-refs"],
    writePolicy: "sequential_upsert",
  },
  scenario_tests: {
    order: 70,
    objective:
      "Create or select a test endpoint and link it through the requirement scenario.",
    workflowSteps: ["kb_query", "kb_validate_upsert", "kb_upsert", "kb_check"],
    validationRules: ["must-priority-coverage", "no-dangling-refs"],
    writePolicy: "sequential_upsert",
  },
  snapshot_runtime: {
    order: 75,
    objective:
      "Use a runtime that exposes a deterministic workspace verification snapshot.",
    workflowSteps: ["kb_status", "kb_coverage"],
    validationRules: [],
    writePolicy: "runtime_recovery",
  },
  proof_evidence: {
    order: 80,
    objective:
      "Run the configured proof integration with kibi prove and append fresh snapshot-bound passing receipts.",
    workflowSteps: [
      "kb_status",
      "execute_proof_run",
      "kb_ingest_proof",
      "kb_coverage",
    ],
    validationRules: ["required-fields", "no-dangling-refs"],
    writePolicy: "execute_then_append_receipt",
  },
  executable_symbols: {
    order: 90,
    objective:
      "Link executable test symbols to every qualifying E2E test through executable_for.",
    workflowSteps: ["kb_query", "kb_validate_upsert", "kb_upsert", "kb_check"],
    validationRules: ["symbol-traceability", "no-dangling-refs"],
    writePolicy: "sequential_upsert",
  },
  production_ownership: {
    order: 100,
    objective: "Link production symbols to the requirement through implements.",
    workflowSteps: ["kb_query", "kb_validate_upsert", "kb_upsert", "kb_check"],
    validationRules: ["symbol-traceability", "no-dangling-refs"],
    writePolicy: "sequential_upsert",
  },
  production_coverage: {
    order: 110,
    objective:
      "Link every implementing production symbol to a qualifying E2E test through covered_by.",
    workflowSteps: ["kb_query", "kb_validate_upsert", "kb_upsert", "kb_check"],
    validationRules: [
      "symbol-coverage",
      "symbol-traceability",
      "no-dangling-refs",
    ],
    writePolicy: "sequential_upsert",
  },
  source_coordinates: {
    order: 120,
    objective:
      "Refresh symbol extraction and persist exact current source coordinates.",
    workflowSteps: [
      "kibi sync --refresh-symbol-coordinates",
      "kibi sync",
      "kb_check",
      "kb_coverage",
    ],
    validationRules: ["symbol-coverage", "symbol-traceability"],
    writePolicy: "refresh_then_sync",
  },
  manual_review: {
    order: 900,
    objective:
      "Review the unclassified proof gap and choose a conservative repair workflow.",
    workflowSteps: ["kb_query", "kb_check", "kb_coverage"],
    validationRules: [],
    writePolicy: "review_then_sequential_upsert",
  },
} as const satisfies Readonly<Record<string, RepairPhaseDefinition>>;

type RepairPhase = keyof typeof REPAIR_PHASES;

// Own-key lookups: a gap or stage named like an Object.prototype member
// ("constructor", "toString") must miss rather than resolve to a function.
function lookup<T>(table: Readonly<Record<string, T>>): ReadonlyMap<string, T> {
  return new Map(Object.entries(table));
}

const GAP_PHASE = lookup<RepairPhase>({
  missing_requirement_source: "requirement_source",
  missing_semantic_inventory: "semantic_inventory",
  incomplete_semantic_inventory: "semantic_inventory",
  malformed_semantic_inventory: "semantic_inventory",
  unresolved_semantic_proposition: "semantic_resolution",
  missing_logic_grounding: "ground_endpoints",
  ambiguous_logic_grounding: "ground_endpoints",
  contradiction_check_incomplete: "ground_endpoints",
  missing_logic_claims: "manifest_links",
  logic_manifest_mismatch: "manifest_links",
  blocking_contradiction: "contradiction_resolution",
  missing_scenario: "scenario_endpoints",
  infeasible_scenario: "scenario_endpoints",
  unknown_scenario_feasibility: "scenario_endpoints",
  dimension_unrepresented: "dimension_grounding",
  happy_path_only: "negative_scenarios",
  uncovered_case: "case_scenarios",
  domain_member_unwitnessed: "domain_witnesses",
  domain_member_unnamed: "domain_witnesses",
  domain_unreadable: "domain_witnesses",
  missing_scenario_test: "scenario_tests",
  proof_snapshot_unavailable: "snapshot_runtime",
  missing_passing_e2e: "proof_evidence",
  proof_contract_mismatch: "proof_evidence",
  missing_proof_receipt: "proof_evidence",
  stale_proof_receipt: "proof_evidence",
  failed_proof_receipt: "proof_evidence",
  invalid_proof_receipt: "proof_evidence",
  missing_executable_test_symbol: "executable_symbols",
  missing_production_symbol: "production_ownership",
  missing_production_symbol_coverage: "production_coverage",
  missing_symbol_coordinates: "source_coordinates",
});

const GAP_STAGE = lookup<string>({
  missing_requirement_source: "source_coordinates",
  missing_semantic_inventory: "semantic_inventory",
  incomplete_semantic_inventory: "semantic_inventory",
  malformed_semantic_inventory: "semantic_inventory",
  unresolved_semantic_proposition: "semantic_inventory",
  missing_logic_claims: "logic_grounding",
  logic_manifest_mismatch: "logic_grounding",
  missing_logic_grounding: "logic_grounding",
  ambiguous_logic_grounding: "logic_grounding",
  blocking_contradiction: "contradictions",
  contradiction_check_incomplete: "contradictions",
  missing_scenario: "scenarios",
  infeasible_scenario: "scenarios",
  unknown_scenario_feasibility: "scenarios",
  dimension_unrepresented: "dimension",
  happy_path_only: "negative_path",
  uncovered_case: "cases",
  domain_member_unwitnessed: "domain_coverage",
  domain_member_unnamed: "domain_coverage",
  domain_unreadable: "domain_coverage",
  missing_scenario_test: "scenario_tests",
  missing_passing_e2e: "passing_e2e",
  missing_proof_receipt: "passing_e2e",
  stale_proof_receipt: "passing_e2e",
  failed_proof_receipt: "passing_e2e",
  invalid_proof_receipt: "passing_e2e",
  proof_contract_mismatch: "passing_e2e",
  proof_snapshot_unavailable: "passing_e2e",
  missing_executable_test_symbol: "executable_symbols",
  missing_production_symbol: "production_symbols",
  missing_production_symbol_coverage: "production_symbols",
  missing_symbol_coordinates: "source_coordinates",
});

const PROOF_STAGE_KEY = lookup<string>({
  semantic_inventory: "semanticInventory",
  logic_grounding: "logicGrounding",
  contradictions: "contradictions",
  scenarios: "scenarios",
  scenario_tests: "scenarioTests",
  negative_path: "negativePath",
  dimension: "dimension",
  cases: "cases",
  domain_coverage: "domainCoverage",
  passing_e2e: "passingE2e",
  executable_symbols: "executableSymbols",
  production_symbols: "productionSymbols",
  source_coordinates: "sourceCoordinates",
});

export type RepairPlanRepair = {
  readonly requirementId: string;
  readonly gap: string;
  readonly proofPriority: number;
  readonly proofStage: string;
  readonly action: string;
  readonly evidence: Readonly<Record<string, unknown>>;
  /** Draft scenarios for an uncovered_case repair, one per uncovered case. */
  readonly caseSkeletons?: readonly CaseSkeleton[];
};

type SkeletonEntity = {
  readonly type: "fact" | "scenario";
  readonly id: string;
  readonly properties: Readonly<Record<string, unknown>>;
  readonly relationships: readonly {
    readonly type: string;
    readonly from: string;
    readonly to: string;
  }[];
};

/**
 * An upsert-ready draft scenario for one uncovered case: the fact it assumes
 * (the case's value class) and the scenario that expects the predicted
 * outcome. Drafts never count as coverage, so writing one changes no gap
 * until it is verified and made active. placeholder is true when the value
 * must be chosen by the author (a value outside a set).
 */
export type CaseSkeleton = {
  readonly caseId: string;
  readonly constraint: string;
  readonly placeholder: boolean;
  readonly entities: readonly [SkeletonEntity, SkeletonEntity];
};

export type RepairPlanBatch = {
  readonly id: string;
  readonly order: number;
  readonly phase: RepairPhase;
  readonly requirementId: string;
  readonly state: "ready" | "blocked";
  readonly dependsOn: readonly string[];
  readonly objective: string;
  readonly workflowSteps: readonly string[];
  readonly validationRules: readonly string[];
  readonly writePolicy: RepairPhaseDefinition["writePolicy"];
  readonly autoApplicable: false;
  readonly repairs: readonly RepairPlanRepair[];
};

export type RepairPlan = {
  readonly version: typeof REPAIR_PLAN_VERSION;
  readonly planId: string;
  readonly readOnly: true;
  readonly status: "no_repairs" | "ready" | "partial";
  readonly codeSnapshot: string;
  readonly scope: {
    readonly by: string;
    readonly tags: readonly string[];
    readonly offset: number;
    readonly limit: number;
    readonly complete: boolean;
    readonly actionableRequirements: number;
    readonly returnedActionableRequirements: number;
    readonly excludedByPagination: number;
  };
  readonly applicationPolicy: {
    readonly queryBeforeMutation: true;
    readonly createEndpointsBeforeRelationships: true;
    readonly validateBeforeEachWrite: true;
    readonly sequentialUpsertsOnly: true;
    readonly recheckCoverageAfterEachBatch: true;
  };
  readonly summary: {
    readonly requirementCount: number;
    readonly repairCount: number;
    readonly batchCount: number;
    readonly readyBatchCount: number;
    readonly blockedBatchCount: number;
  };
  readonly batches: readonly RepairPlanBatch[];
  readonly diagnostics: readonly string[];
};

export type RepairPlanInput = {
  readonly by?: "req" | "symbol" | "type";
  readonly tags?: readonly string[];
  readonly limit?: number;
  readonly offset?: number;
};

type CoverageForRepairPlan = {
  readonly summary?: Readonly<Record<string, number>>;
  readonly rows?: readonly Readonly<Record<string, unknown>>[];
};

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function stableValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableValue);
  if (!isRecord(value)) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => key !== "checkedAt" && key !== "ageSeconds")
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, item]) => [key, stableValue(item)]),
  );
}

function stableStringify(value: unknown): string {
  return JSON.stringify(stableValue(value));
}

function numberField(value: unknown, fallback: number): number {
  return Number.isFinite(value) ? (value as number) : fallback;
}

function actionForRepair(
  repair: Readonly<Record<string, unknown>> | undefined,
  phase: RepairPhase,
): string {
  return typeof repair?.action === "string"
    ? repair.action
    : REPAIR_PHASES[phase].objective;
}

function stageEvidence(
  row: Readonly<Record<string, unknown>>,
  proofStage: string,
): Readonly<Record<string, unknown>> {
  const stages = isRecord(row.proofStages) ? row.proofStages : {};
  const key = PROOF_STAGE_KEY.get(proofStage);
  const evidence = key === undefined ? undefined : stages[key];
  const stable = stableValue(evidence);
  return isRecord(stable) ? stable : {};
}

const VALUE_FIELD = lookup<string>({
  int: "value_int",
  number: "value_number",
  set: "value_set",
  string: "value_string",
});

function caseSkeleton(
  requirementId: string,
  row: Readonly<Record<string, unknown>>,
): CaseSkeleton | undefined {
  const caseId = typeof row.caseId === "string" ? row.caseId : undefined;
  const assumption: Readonly<Record<string, unknown>> = isRecord(row.assumption)
    ? row.assumption
    : {};
  // Only a string value_type has a field, so valueType is a string below.
  const valueType = assumption.value_type as string;
  const valueField = VALUE_FIELD.get(valueType);
  if (caseId === undefined || !valueField) return undefined;
  const constraint = typeof row.constraint === "string" ? row.constraint : "";
  const property =
    typeof assumption.property_key === "string" ? assumption.property_key : "";
  const expects = row.predicted === "rejection" ? "rejection" : "success";
  // JSON.stringify returns undefined for an assumption without a value.
  const placeholder = String(JSON.stringify(assumption.value)).includes("<");
  const suffix = caseId.replace(/^CASE-/, "");
  const factId = `FACT-CASE-${suffix}`;
  const scenarioId = `SCEN-CASE-${suffix}`;
  return {
    caseId,
    constraint,
    placeholder,
    entities: [
      {
        type: "fact",
        id: factId,
        properties: {
          // A title names the case: `key <= 50` would say nothing of the fact.
          title: `Case ${suffix}: ${property} value ${expects === "rejection" ? "refused" : "accepted"}`,
          status: "active",
          fact_kind: "property_value",
          subject_key: assumption.subject_key,
          property_key: property,
          operator: assumption.operator,
          value_type: valueType,
          [valueField]: assumption.value,
        },
        relationships: [],
      },
      {
        type: "scenario",
        id: scenarioId,
        properties: {
          title: `${property} ${constraint} is ${expects === "rejection" ? "refused" : "accepted"}`,
          status: "draft",
          expects,
        },
        relationships: [
          { type: "assumes", from: scenarioId, to: factId },
          { type: "specified_by", from: requirementId, to: scenarioId },
        ],
      },
    ],
  };
}

function caseSkeletons(
  requirementId: string,
  evidence: Readonly<Record<string, unknown>>,
): CaseSkeleton[] {
  const rows = Array.isArray(evidence.uncoveredCases)
    ? evidence.uncoveredCases.filter(isRecord)
    : undefined;
  return (
    rows?.flatMap((row) => {
      const skeleton = caseSkeleton(requirementId, row);
      return skeleton === undefined ? [] : [skeleton];
    }) ?? []
  );
}

function batchId(requirementId: string, phase: RepairPhase): string {
  const order = String(REPAIR_PHASES[phase].order).padStart(3, "0");
  const safeRequirementId = requirementId.replace(/[^A-Za-z0-9_-]/g, "-");
  return `repair-${order}-${safeRequirementId}-${phase}`;
}

function buildRequirementBatches(
  requirementId: string,
  row: Readonly<Record<string, unknown>>,
): RepairPlanBatch[] {
  // Repairs are sorted by priority and gap below, so gap order is free here.
  const gaps = new Set(stringList(row.proofGaps));
  const repairByGap = new Map<unknown, Readonly<Record<string, unknown>>>(
    Array.isArray(row.proofRepairs)
      ? row.proofRepairs
          .filter(isRecord)
          .map((repair) => [repair.gap, repair] as const)
      : undefined,
  );
  const byPhase = new Map<RepairPhase, RepairPlanRepair[]>();

  for (const gap of gaps) {
    const phase = GAP_PHASE.get(gap) ?? "manual_review";
    const sourceRepair = repairByGap.get(gap);
    const proofStage =
      typeof sourceRepair?.stage === "string"
        ? sourceRepair.stage
        : (GAP_STAGE.get(gap) ?? "manual_review");
    const evidence = stageEvidence(row, proofStage);
    const repair: RepairPlanRepair = {
      requirementId,
      gap,
      proofPriority: numberField(
        sourceRepair?.priority,
        REPAIR_PHASES[phase].order,
      ),
      proofStage,
      action: actionForRepair(sourceRepair, phase),
      evidence,
      ...(gap === "uncovered_case"
        ? { caseSkeletons: caseSkeletons(requirementId, evidence) }
        : {}),
    };
    const phaseRepairs = byPhase.get(phase) ?? [];
    phaseRepairs.push(repair);
    byPhase.set(phase, phaseRepairs);
  }

  // Phase orders are distinct, so the order alone sorts the phases.
  const phases = [...byPhase.entries()].sort(
    ([left], [right]) => REPAIR_PHASES[left].order - REPAIR_PHASES[right].order,
  );
  const priorBatchIds: string[] = [];
  return phases.map(([phase, phaseRepairs]) => {
    // Only missing_symbol_coordinates maps to the source_coordinates phase.
    const coordinatesNeedReview =
      phase === "source_coordinates" &&
      phaseRepairs.filter((repair) => {
        const evidence = repair.evidence.coordinateRepairs;
        return (
          !Array.isArray(evidence) ||
          evidence.length === 0 ||
          evidence.some((item) => !isRecord(item) || item.refreshable !== true)
        );
      }).length > 0;
    const definition: RepairPhaseDefinition = coordinatesNeedReview
      ? {
          ...REPAIR_PHASES[phase],
          objective:
            "Query the affected symbols and repair their sourceFile/title or explicitly author granularity_reason: extractor-miss (or another intentional coarse anchor) through validated upsert before refreshing.",
          workflowSteps: [
            "kb_query",
            "kb_validate_upsert",
            "kb_upsert",
            "kibi sync --refresh-symbol-coordinates",
            "kibi sync",
            "kb_check",
            "kb_coverage",
          ],
          writePolicy: "review_then_sequential_upsert",
        }
      : REPAIR_PHASES[phase];
    const id = batchId(requirementId, phase);
    const batch: RepairPlanBatch = {
      id,
      order: definition.order,
      phase,
      requirementId,
      state: priorBatchIds.length === 0 ? "ready" : "blocked",
      dependsOn: [...priorBatchIds],
      objective: definition.objective,
      workflowSteps: definition.workflowSteps,
      validationRules: definition.validationRules,
      writePolicy: definition.writePolicy,
      autoApplicable: false,
      repairs: phaseRepairs
        .map((repair) =>
          coordinatesNeedReview
            ? { ...repair, action: definition.objective }
            : repair,
        )
        .sort(
          (left, right) =>
            left.proofPriority - right.proofPriority ||
            left.gap.localeCompare(right.gap),
        ),
    };
    priorBatchIds.push(id);
    return batch;
  });
}

function actionableRequirementTotal(
  summary: Readonly<Record<string, number>>,
  fallback: number,
): number {
  const missing = summary.proofMissing;
  const unresolved = summary.proofUnresolved;
  if (typeof missing === "number" && typeof unresolved === "number") {
    return Math.max(0, missing + unresolved);
  }
  return fallback;
}

export function buildRepairPlan(
  payload: CoverageForRepairPlan,
  input: RepairPlanInput,
  codeSnapshot: string,
): RepairPlan | undefined {
  const by = input.by ?? "req";
  if (by !== "req") return undefined;

  // A requirement has one batch per phase, so order and requirement id sort
  // the batches fully. A row without gaps yields no batch.
  const batches = (
    payload.rows?.flatMap((row) =>
      typeof row.id === "string" ? buildRequirementBatches(row.id, row) : [],
    ) ?? []
  ).sort(
    (left, right) =>
      left.order - right.order ||
      left.requirementId.localeCompare(right.requirementId),
  );
  const requirementCount = new Set(batches.map((batch) => batch.requirementId))
    .size;
  const summary = payload.summary ?? {};
  const actionableRequirements = actionableRequirementTotal(
    summary,
    requirementCount,
  );
  const offset = input.offset ?? 0;
  const limit = input.limit ?? 100;
  const complete = offset === 0 && requirementCount >= actionableRequirements;
  const excludedByPagination = Math.max(
    0,
    actionableRequirements - requirementCount,
  );
  const repairCount = batches.reduce(
    (count, batch) => count + batch.repairs.length,
    0,
  );
  const readyBatchCount = batches.filter(
    (batch) => batch.state === "ready",
  ).length;
  const blockedBatchCount = batches.length - readyBatchCount;
  const diagnostics = complete
    ? []
    : [
        `Repair plan is partial: ${excludedByPagination} actionable requirement(s) are outside this coverage page; read the following pages with offset to plan them.`,
      ];
  const planCore = {
    version: REPAIR_PLAN_VERSION,
    codeSnapshot,
    scope: {
      by,
      tags: [...(input.tags ?? [])].sort(),
      offset,
      limit,
      complete,
      actionableRequirements,
      returnedActionableRequirements: requirementCount,
      excludedByPagination,
    },
    batches,
  };
  const planId = `repair-plan-${createHash("sha256")
    .update(stableStringify(planCore))
    .digest("hex")
    .slice(0, 24)}`;

  return {
    version: REPAIR_PLAN_VERSION,
    planId,
    readOnly: true,
    status:
      repairCount === 0 && complete
        ? "no_repairs"
        : complete
          ? "ready"
          : "partial",
    codeSnapshot,
    scope: planCore.scope,
    applicationPolicy: {
      queryBeforeMutation: true,
      createEndpointsBeforeRelationships: true,
      validateBeforeEachWrite: true,
      sequentialUpsertsOnly: true,
      recheckCoverageAfterEachBatch: true,
    },
    summary: {
      requirementCount,
      repairCount,
      batchCount: batches.length,
      readyBatchCount,
      blockedBatchCount,
    },
    batches,
    diagnostics,
  };
}
