import { describe, expect, test } from "bun:test";
import {
  CASE_WITNESS_VERSION,
  MAX_CASE_WITNESSES,
  PROOF_CONTRACT_VERSION,
  PROOF_RUN_VERSION,
  canonicalCaseWitnesses,
  caseWitnessErrors,
  isCertificateProofKind,
  optionalProofContractFields,
  proofContractErrors,
  proofRunArtifactErrors,
} from "../../src/public/proof-protocol.js";

const base = {
  version: PROOF_CONTRACT_VERSION,
  integration: "bun",
  required_proofs: [{ symbol_id: "SYM-a", target: "t" }],
  success_policy: "all_required_first_attempt",
};

function kindErrors(extra: Record<string, unknown>): string[] {
  return proofContractErrors({ ...base, ...extra });
}

const artifact = {
  version: PROOF_RUN_VERSION,
  producer: { name: "kibi", version: "1" },
  command_argv: ["bun", "test"],
  code_snapshot: "a".repeat(64),
  environment: {},
  run: {
    outcome: "passed",
    exit_code: 0,
    started_at: "2026-01-01T00:00:00Z",
    finished_at: "2026-01-01T00:00:01Z",
  },
  proof_results: [
    {
      symbol_id: "SYM-a",
      target: "t",
      outcome: "passed",
      binding: "native_case",
      attempts: { status: "unavailable" },
    },
  ],
};

describe("isCertificateProofKind", () => {
  test("names the certificate kinds", () => {
    expect(isCertificateProofKind("exhaustive")).toBe(true);
    expect(isCertificateProofKind("e2e")).toBe(false);
  });
});

describe("proofRunArtifactErrors certificates", () => {
  test("the base artifact is valid", () => {
    expect(proofRunArtifactErrors(artifact)).toStrictEqual([]);
  });

  test("certificates must be an array of certificate objects", () => {
    expect(
      proofRunArtifactErrors({ ...artifact, certificates: {} }),
    ).toStrictEqual(["artifact.certificates must be an array when present"]);
    const message = (index: number) =>
      `artifact.certificates[${index}] must be a JSON object with version, a certificate kind (exhaustive, typecheck, arithmetic, smt, rule, state_machine, regex, source) and test_id`;
    expect(
      proofRunArtifactErrors({
        ...artifact,
        certificates: [
          { version: "v", kind: "regex", test_id: "x" },
          null,
          { version: "", kind: "regex", test_id: "x" },
          { version: "v", kind: "e2e", test_id: "x" },
          { version: "v", kind: "regex", test_id: "" },
          { version: "v", kind: "regex", test_id: "x", bad: () => 1 },
        ],
      }),
    ).toStrictEqual([1, 2, 3, 4, 5].map(message));
  });
});

describe("proofContractErrors kind fields", () => {
  test("an unknown kind", () => {
    expect(kindErrors({ kind: "magic" })).toStrictEqual([
      'proof_contract.kind must be one of: e2e, example, property, exhaustive, typecheck, arithmetic, smt, rule, state_machine, regex, source; received "magic"',
    ]);
  });

  test("exhaustive and typecheck need a domain source and a witness", () => {
    expect(kindErrors({ kind: "exhaustive" })).toStrictEqual([
      "proof_contract.domain_source is required for kind exhaustive: name the symbol the proof reads its domain from",
    ]);
    expect(kindErrors({ kind: "typecheck" })).toStrictEqual([
      "proof_contract.domain_source is required for kind typecheck: name the symbol the proof reads its domain from",
      "proof_contract.witness is required for kind typecheck: name the file the type checker compiles",
    ]);
    expect(
      kindErrors({
        kind: "typecheck",
        domain_source: { symbol_id: "SYM-d" },
        witness: { path: "w.ts", extra: 1 },
      }),
    ).toStrictEqual([
      "proof_contract.witness must be {path} naming the repository-relative witness file",
    ]);
  });

  test("constraint_source must list fact ids", () => {
    const message =
      "proof_contract.constraint_source must be {fact_ids: [FACT-...]} naming the facts the assumptions come from";
    for (const constraint_source of [
      "x",
      { fact_ids: ["FACT-a"], extra: 1 },
      { fact_ids: "FACT-a" },
      { fact_ids: [] },
      { fact_ids: [""] },
    ])
      expect(
        kindErrors({ kind: "arithmetic", constraint_source }),
      ).toStrictEqual([message]);
    expect(
      kindErrors({
        kind: "arithmetic",
        constraint_source: { fact_ids: ["F"] },
      }),
    ).toStrictEqual([]);
  });

  test("source-backed rule domains apply only to kind rule", () => {
    expect(
      kindErrors({
        kind: "state_machine",
        domain_source: { symbol_id: "SYM-m" },
        domains: {
          state: { source: { reader: "glob", pattern: "a/*" } },
          event: { symbol_id: "SYM-e" },
        },
      }),
    ).toStrictEqual([
      "proof_contract.domains.state.source applies only to kind rule: a state machine's domains are the code's",
    ]);
  });
});

describe("proofContractErrors rule predicates", () => {
  test("a predicate reference may name its harness", () => {
    expect(
      kindErrors({
        kind: "rule",
        predicate_source: {
          p: { symbol_id: "SYM-p" },
          h: { symbol_id: "SYM-h", harness_for: ["SYM-x"] },
        },
        domains: { t: { symbol_id: "SYM-t" } },
      }),
    ).toStrictEqual([]);
    expect(
      kindErrors({
        kind: "rule",
        predicate_source: { h: { symbol_id: "SYM-h", harness_for: [] } },
        domains: { t: { symbol_id: "SYM-t" } },
      }),
    ).toStrictEqual([
      "proof_contract.predicate_source must map each predicate name to {symbol_id, export?, harness_for?} naming the function that decides it",
    ]);
  });
});

describe("optionalProofContractFields", () => {
  test("copies constraint sources, proves, predicates and domains", () => {
    expect(
      optionalProofContractFields({
        kind: "rule",
        constraint_source: { fact_ids: ["FACT-a", 3] },
        proves: ["CLAIM-a", 4],
        predicate_source: {
          plain: { symbol_id: "SYM-p", export: "p", arg: 2 },
          harnessed: { symbol_id: "SYM-h", harness_for: ["SYM-x", 1] },
          broken: { export: "x" },
        },
        domains: {
          sourced: { source: { reader: "glob", pattern: "a/*", extra: 1 } },
          coded: { symbol_id: "SYM-c" },
          broken: 3,
        },
      }),
    ).toStrictEqual<Record<string, unknown>>({
      kind: "rule",
      constraint_source: { fact_ids: ["FACT-a"] },
      proves: ["CLAIM-a"],
      predicate_source: {
        plain: { symbol_id: "SYM-p", export: "p", arg: 2 },
        harnessed: { symbol_id: "SYM-h", harness_for: ["SYM-x"] },
      },
      domains: {
        sourced: { source: { reader: "glob", pattern: "a/*" } },
        coded: { symbol_id: "SYM-c" },
      },
    });
  });

  test("maps with no usable entry are left out", () => {
    expect(
      optionalProofContractFields({
        predicate_source: { a: 1 },
        domains: { b: {} },
      }),
    ).toStrictEqual({});
    expect(
      optionalProofContractFields({ predicate_source: 1, domains: [] }),
    ).toStrictEqual({});
  });
});

const witness = {
  version: CASE_WITNESS_VERSION,
  test_id: "T1",
  subject: "workspace",
  property: "owned_count",
  value: 5,
  outcome: "rejection",
};

describe("caseWitnessErrors", () => {
  test("accepts the documented shape", () => {
    expect(caseWitnessErrors(witness)).toStrictEqual([]);
    expect(
      caseWitnessErrors({
        ...witness,
        value: ["a", 1, true],
        fact: "FACT-x",
        steps: [
          { action: "create", input: { n: 5 }, outcome: "error", state: [1] },
        ],
      }),
    ).toStrictEqual([]);
  });

  test("names each problem", () => {
    expect(caseWitnessErrors(null)).toStrictEqual(["must be a JSON object"]);
    expect(caseWitnessErrors([])).toStrictEqual(["must be a JSON object"]);
    expect(caseWitnessErrors({ ...witness, extra: undefined })).toStrictEqual([
      "must be a JSON object",
    ]);
    expect(
      caseWitnessErrors({
        version: "v0",
        test_id: " ",
        property: 1,
        value: { a: 1 },
        outcome: "maybe",
        fact: "",
        steps: [{ action: "" }, { action: "a", outcome: " " }, 3],
      }),
    ).toStrictEqual([
      "version must be kibi.case-witness.v1",
      "test_id must be a non-empty string",
      "subject must be a non-empty string",
      "property must be a non-empty string",
      "value must be a finite number, string, boolean, or an array of them",
      "outcome must be one of success, rejection, error",
      "fact must be a non-empty string when present",
      "steps[0] must be an object with a non-empty action and, when present, a non-empty outcome",
      "steps[1] must be an object with a non-empty action and, when present, a non-empty outcome",
      "steps[2] must be an object with a non-empty action and, when present, a non-empty outcome",
    ]);
    expect(caseWitnessErrors({ ...witness, steps: "x" })).toStrictEqual([
      "steps must be an array",
    ]);
    expect(caseWitnessErrors({ ...witness, value: Number.NaN })).toHaveLength(
      1,
    );
    expect(caseWitnessErrors({ ...witness, value: [{}] })).toHaveLength(1);
  });

  test("a step needs no outcome, and one bad array member rejects the value", () => {
    expect(
      caseWitnessErrors({ ...witness, steps: [{ action: "a" }] }),
    ).toStrictEqual([]);
    expect(caseWitnessErrors({ ...witness, value: [1, {}] })).toHaveLength(1);
    expect(caseWitnessErrors({ ...witness, value: [{}, 1] })).toHaveLength(1);
  });
});

describe("canonicalCaseWitnesses", () => {
  test("drops unknown keys, dedupes keeping the first steps, and sorts", () => {
    const first = {
      action: "a",
      input: 1,
      outcome: "success",
      state: { s: 1 },
    };
    const result = canonicalCaseWitnesses([
      { ...witness, property: "b", extra: 1 },
      { ...witness, steps: [first, { action: "z" }] },
      { ...witness, steps: [{ action: "later" }] },
      { ...witness, fact: "FACT-x" },
      { ...witness, value: [1, 2] },
    ]);
    expect(result).toStrictEqual({
      truncated: false,
      witnesses: [
        {
          subject: "workspace",
          property: "b",
          value: 5,
          outcome: "rejection",
        },
        {
          subject: "workspace",
          property: "owned_count",
          value: 5,
          outcome: "rejection",
          fact: "FACT-x",
        },
        {
          subject: "workspace",
          property: "owned_count",
          value: 5,
          outcome: "rejection",
          steps: [first, { action: "z" }],
        },
        {
          subject: "workspace",
          property: "owned_count",
          value: [1, 2],
          outcome: "rejection",
        },
      ],
    });
  });

  test("sorts by key whatever order the observations arrive in", () => {
    const values = (rows: readonly (typeof witness)[]) =>
      canonicalCaseWitnesses(rows).witnesses.map((row) => row.value);
    const rows = [3, 1, 2].map((value) => ({ ...witness, value }));
    expect(values(rows)).toStrictEqual([1, 2, 3]);
    expect(values([...rows].reverse())).toStrictEqual([1, 2, 3]);
    expect(values([rows[1], rows[2], rows[0]] as never)).toStrictEqual([
      1, 2, 3,
    ]);
  });

  test("keeps outcomes of one input apart and reports nothing for none", () => {
    expect(canonicalCaseWitnesses([])).toStrictEqual({
      witnesses: [],
      truncated: false,
    });
    expect(
      canonicalCaseWitnesses([witness, { ...witness, outcome: "success" }])
        .witnesses,
    ).toHaveLength(2);
  });

  test("caps the list and says so", () => {
    const many = Array.from({ length: MAX_CASE_WITNESSES + 1 }, (_, value) => ({
      ...witness,
      value,
    }));
    const result = canonicalCaseWitnesses(many);
    expect(result.witnesses).toHaveLength(MAX_CASE_WITNESSES);
    expect(result.truncated).toBe(true);
    expect(canonicalCaseWitnesses(many.slice(1)).truncated).toBe(false);
  });
});

describe("proofRunArtifactErrors case witnesses", () => {
  test("must be an array of valid observations", () => {
    expect(
      proofRunArtifactErrors({ ...artifact, case_witnesses: [witness] }),
    ).toStrictEqual([]);
    expect(
      proofRunArtifactErrors({ ...artifact, case_witnesses: {} }),
    ).toStrictEqual(["artifact.case_witnesses must be an array when present"]);
    expect(
      proofRunArtifactErrors({
        ...artifact,
        case_witnesses: [{ ...witness, outcome: "x" }],
      }),
    ).toStrictEqual([
      "artifact.case_witnesses[0] outcome must be one of success, rejection, error",
    ]);
  });
});
