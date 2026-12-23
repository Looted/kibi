import type {
  RpcDeriveObligationsResult,
  RpcTestObligation,
} from "../../src/prolog/rpc-protocol.js";

export function obligation(
  id: string,
  overrides: Partial<RpcTestObligation> = {},
): RpcTestObligation {
  return {
    obligationId: id,
    dimension: "numeric_boundary",
    claimKey: "CLAIM-LIMIT",
    factIds: ["FACT-limit"],
    generator: "boundary",
    description: "eq 6",
    predicted: "rejection",
    coverage: "uncovered",
    scenarios: [],
    assumptions: [
      {
        fact_kind: "property_value",
        subject_key: "upload.batch",
        property_key: "files_per_batch",
        operator: "eq",
        value_type: "int",
        value: 6,
      },
    ],
    ...overrides,
  };
}

export function report(
  obligations: readonly RpcTestObligation[],
): RpcDeriveObligationsResult {
  const count = (coverage: RpcTestObligation["coverage"]) =>
    obligations.filter((o) => o.coverage === coverage).length;
  return {
    entityId: "REQ-upload-batch-limit",
    obligations,
    totalObligations: obligations.length,
    matchingObligations: obligations.length,
    coveredCount: count("covered"),
    uncoveredCount: count("uncovered"),
    waivedCount: count("waived"),
    unspecifiedCount: count("unspecified"),
    offset: 0,
    limit: 12,
    hasMore: false,
    previewLimitReached: false,
    byDimension: {
      numeric_boundary: obligations.length,
      logic_mcdc: 0,
      pairwise: 0,
      string_regex: 0,
      state_order: 0,
    },
  };
}

/** One rule obligation whose scenario assumes a predicate fact. */
export function ruleReport(): RpcDeriveObligationsResult {
  return report([
    obligation("OBL-0000000000AA", {
      dimension: "logic_mcdc",
      description: "Rule condition holds",
      predicted: "success",
      assumptions: [
        {
          fact_kind: "predicate",
          predicate_namespace: "auth",
          predicate_name: "authenticated",
          predicate_args: ["some_U"],
          polarity: "assert",
        },
      ],
    }),
  ]);
}
