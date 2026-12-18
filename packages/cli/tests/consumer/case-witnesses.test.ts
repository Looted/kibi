import { afterEach, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  type ConsumerWorkspace,
  type Json,
  KIBI_CLI,
  adviseProse,
  coverageRows,
  createConsumerWorkspace,
  doc,
  semanticFrontMatter,
} from "./workspace.js";

/**
 * Consumer view of case witnesses: a test records the inputs it ran as
 * kibi.case-witness.v1 observations while `kibi prove` runs it. Kibi keeps
 * them on the test's receipt and reports which fresh passing tests observed
 * each edge case and surviving claim mutant, and any observation that
 * contradicts the claim. The report never changes a stage status.
 */

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

const PROSE = "An upload batch must hold at most 5 files.";
const INTEGRATION = "batch-proof";
const PLAN_ENV = "BATCH_PROOF_PLAN";
const API_TEST = "TEST-batch-api";
const LINES_TEST = "TEST-batch-lines";

/** The package's public export a TypeScript or JavaScript test imports. */
const RECORDER = pathToFileURL(
  join(KIBI_CLI, "../../dist/public/proof-certificates.js"),
).href;

/** What each test of the fixture records during one `kibi prove` run. */
type Plan = Readonly<{
  /** Observations recorded through recordCaseWitness, by test id. */
  api?: Readonly<Record<string, readonly Json[]>>;
  /** Raw lines appended to the test's .jsonl file, by test id. */
  lines?: Readonly<Record<string, readonly string[]>>;
}>;

/**
 * The project's proof command. It records what the plan says for each
 * selected test, the first through the package's public helper and the
 * second by appending JSON lines the way a test in any language would, then
 * reports every selected test passed.
 */
const PROOF_COMMAND = `import { appendFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { recordCaseWitness } from ${JSON.stringify(RECORDER)};
const plan = JSON.parse(process.env.${PLAN_ENV} ?? "{}");
const selected = JSON.parse(process.env.KIBI_PROOF_TEST_IDS ?? "[]");
for (const testId of selected) {
  for (const observation of plan.api?.[testId] ?? []) {
    recordCaseWitness({ version: "kibi.case-witness.v1", test_id: testId, ...observation });
  }
  const lines = plan.lines?.[testId] ?? [];
  if (lines.length > 0) {
    appendFileSync(
      join(process.env.KIBI_PROOF_CASE_WITNESSES, testId + ".jsonl"),
      lines.join("\\n") + "\\n",
    );
  }
}
const reportPath = process.env.KIBI_PROOF_TEST_REPORT;
if (reportPath) {
  writeFileSync(reportPath, JSON.stringify({
    version: "kibi.proof-test-report.v1",
    tests: selected.map((testId) => ({
      test_id: testId,
      outcome: "passed",
      steps: [{ step_index: 1, command: ["node", "scripts/batch-proof.mjs", testId], outcome: "passed", exit_code: 0 }],
    })),
  }));
}
`;

const SUBJECT = "upload.batch";
const PROPERTY = "files_per_batch";

function observation(value: number, outcome: string, extra: Json = {}): Json {
  return { subject: SUBJECT, property: PROPERTY, value, outcome, ...extra };
}

function line(testId: string, value: unknown, outcome: string): string {
  return JSON.stringify({
    version: "kibi.case-witness.v1",
    test_id: testId,
    subject: SUBJECT,
    property: PROPERTY,
    value,
    outcome,
  });
}

function factDoc(id: string, op: string, value: number, extra = ""): string {
  return doc(`
id: ${id}
title: A batch and its files
type: fact
status: active
fact_kind: property_value
subject_key: ${SUBJECT}
property_key: ${PROPERTY}
operator: ${op}
value_type: int
value_int: ${value}
${extra}`);
}

function proofTest(id: string): string {
  return doc(
    `
id: ${id}
title: A batch test
type: test
status: passing
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: ${INTEGRATION}
  required_proofs:
    - symbol_id: SYM-${id.slice("TEST-".length)}
      target: default
  success_policy: all_required_first_attempt
links:
  - type: validates
    target: SCEN-BATCH-SIX
`,
    "Runs batches of files.",
  );
}

/**
 * REQ-BATCH grounded on files_per_batch lte 5, specified by a scenario that
 * refuses six files and validated by two tests that run under `kibi prove`.
 */
function seed(ws: ConsumerWorkspace): void {
  const { contract, propositions } = adviseProse(ws, PROSE);
  const [claim] = propositions;
  if (claim === undefined || propositions.length !== 1) {
    throw new Error(`expected one proposition, got ${propositions.length}`);
  }
  ws.write(
    ".kb/facts/FACT-BATCH-SUBJECT.md",
    doc(`
id: FACT-BATCH-SUBJECT
title: Upload batch
type: fact
status: active
fact_kind: subject
subject_key: ${SUBJECT}
`),
  );
  ws.write(
    ".kb/facts/FACT-BATCH-LIMIT.md",
    factDoc(
      "FACT-BATCH-LIMIT",
      "lte",
      5,
      `claim_key: ${claim.claim_key}\nclaim_text: ${claim.claim_text}\n`,
    ),
  );
  ws.write(".kb/facts/FACT-BATCH-SIX.md", factDoc("FACT-BATCH-SIX", "eq", 6));
  ws.write(
    ".kb/scenarios/SCEN-BATCH-SIX.md",
    doc(`
id: SCEN-BATCH-SIX
title: Six files are refused
type: scenario
status: active
expects: rejection
links:
  - type: assumes
    target: FACT-BATCH-SIX
`),
  );
  ws.write(
    ".kb/requirements/REQ-BATCH.md",
    doc(
      `
id: REQ-BATCH
title: An upload batch holds at most 5 files
type: req
status: open
priority: must
${semanticFrontMatter(PROSE, contract, [{ ...claim, status: "modeled" }])}
links:
  - type: constrains
    target: FACT-BATCH-SUBJECT
  - type: requires_property
    target: FACT-BATCH-LIMIT
  - type: specified_by
    target: SCEN-BATCH-SIX
`,
      PROSE,
    ),
  );
  ws.write(`.kb/tests/${API_TEST}.md`, proofTest(API_TEST));
  ws.write(`.kb/tests/${LINES_TEST}.md`, proofTest(LINES_TEST));
  ws.write(
    ".kb/proof/integrations.json",
    `${JSON.stringify(
      {
        version: "kibi.proof-integration.v1",
        integrations: [
          {
            id: INTEGRATION,
            producer: "command",
            command: ["node", "scripts/batch-proof.mjs"],
            targets: ["default"],
          },
        ],
      },
      null,
      2,
    )}\n`,
  );
  ws.write("scripts/batch-proof.mjs", PROOF_COMMAND);
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", "batch proof fixture");
  ws.sync();
}

type ProveSummary = {
  passed: number;
  failed: number;
  runs: Array<{ integration: string; case_witness_rejections?: string[] }>;
};

/** Run `kibi prove` over both tests; it must pass. */
function prove(ws: ConsumerWorkspace, plan: Plan): ProveSummary {
  const run = ws.kibi(["prove", "--all"], {
    env: { [PLAN_ENV]: JSON.stringify(plan) },
  });
  expect({ status: run.status, stderr: run.stderr }).toMatchObject({
    status: 0,
  });
  return JSON.parse(run.stdout.trim().split("\n").at(-1) ?? "{}");
}

type CaseRow = {
  caseId: string;
  constraint: string;
  predicted: string;
  witnessedBy?: string[];
};

type CasesStage = {
  status: string;
  cases: CaseRow[];
  summary: Record<string, number>;
  contradictingWitnesses?: Json[];
  mutants: {
    summary: Record<string, number>;
    survivors: Array<{ mutation: string; witnessedBy?: string[] }>;
  };
};

function casesStage(ws: ConsumerWorkspace): CasesStage {
  const row = coverageRows(ws).get("REQ-BATCH");
  return row?.proofStages.cases as CasesStage;
}

/** The case witnesses each test's receipt stores, from the query route. */
function storedWitnesses(ws: ConsumerWorkspace, testId: string): Json[] {
  const data = ws.json(["query"], { type: "test", id: testId }).data as {
    entities: Array<{
      proof_receipts?: Array<{ case_witnesses?: Json[] }>;
    }>;
  };
  const receipts = data.entities[0]?.proof_receipts ?? [];
  return receipts.at(-1)?.case_witnesses ?? [];
}

/** The case past the bound: the one rejection case of a lte 5 claim. */
function rejectionCase(stage: CasesStage): CaseRow {
  const rows = stage.cases.filter((row) => row.predicted === "rejection");
  expect(rows.map((row) => row.constraint)).toEqual(["gt 5"]);
  return rows[0] as CaseRow;
}

describe("case witnesses through the kibi CLI", () => {
  test("tests record what they ran and kibi reports which cases and mutants they observed", () => {
    const ws = createConsumerWorkspace("kibi-case-witnesses-");
    workspace = ws;
    seed(ws);

    const before = casesStage(ws);
    expect(before.status).toBe("passed");
    expect(before.summary.witnessed).toBe(0);
    expect(before.mutants.survivors.map((row) => row.mutation)).toEqual([
      "eq 5",
      "lt 5",
    ]);
    expect(rejectionCase(before).witnessedBy ?? []).toEqual([]);
    // No test recorded anything: the report says nothing.
    expect(ws.text(["proof", "explain", "REQ-BATCH"])).not.toContain(
      "Tests observed",
    );

    // One test records through the public helper, the other appends plain
    // JSON lines, the path any language can take. A malformed line and a
    // line for a test outside the run ride along.
    const summary = prove(ws, {
      api: {
        [API_TEST]: [observation(6, "rejection", { fact: "FACT-BATCH-LIMIT" })],
      },
      lines: {
        [LINES_TEST]: [
          line(LINES_TEST, 4, "success"),
          line(LINES_TEST, 5, "success"),
          "{ not json",
          line("TEST-elsewhere", 6, "rejection"),
          // Duplicate of the first line: stored once.
          line(LINES_TEST, 4, "success"),
        ],
      },
    });
    expect(summary).toMatchObject({ passed: 2, failed: 0 });

    // Malformed lines are warnings on the run, never a failed proof.
    const rejections = summary.runs[0]?.case_witness_rejections ?? [];
    expect(rejections).toHaveLength(2);
    expect(rejections.some((entry) => entry.includes("not valid JSON"))).toBe(
      true,
    );
    expect(
      rejections.some((entry) =>
        entry.includes("TEST-elsewhere is not in this run"),
      ),
    ).toBe(true);

    // The receipts store the canonical observations.
    expect(storedWitnesses(ws, API_TEST)).toEqual([
      observation(6, "rejection", { fact: "FACT-BATCH-LIMIT" }),
    ]);
    expect(storedWitnesses(ws, LINES_TEST)).toEqual([
      observation(4, "success"),
      observation(5, "success"),
    ]);

    // Case rows and surviving mutants name the tests that observed them.
    const after = casesStage(ws);
    expect(after.status).toBe("passed");
    expect(rejectionCase(after).witnessedBy).toEqual([API_TEST]);
    expect(after.summary.unwitnessedRejection).toBe(0);
    expect(after.contradictingWitnesses ?? []).toEqual([]);
    // Four and five files accepted tell eq 5 and lt 5 apart from the claim.
    expect(after.mutants.survivors).toEqual([
      expect.objectContaining({ mutation: "eq 5", witnessedBy: [LINES_TEST] }),
      expect.objectContaining({ mutation: "lt 5", witnessedBy: [LINES_TEST] }),
    ]);

    const explain = ws.text(["proof", "explain", "REQ-BATCH"]);
    expect(explain).toContain("Tests observed 1 of 1 rejection cases");
    expect(explain).toContain(`observed by ${API_TEST}`);
    const listed = ws.text(["coverage", "--cases"]);
    expect(listed).toContain("Tests observed 1 of 1 rejection cases");
    expect(listed).toContain(`observed apart by ${LINES_TEST}`);

    // Witnesses are report-only: the stage statuses are the ones the
    // requirement had before any test recorded anything.
    expect(after.status).toBe(before.status);
  }, 300_000);

  test("an observation that contradicts the claim is reported and changes no status", () => {
    const ws = createConsumerWorkspace("kibi-case-witness-contra-");
    workspace = ws;
    seed(ws);

    prove(ws, { api: { [API_TEST]: [observation(6, "rejection")] } });
    const agreeing = coverageRows(ws).get("REQ-BATCH");
    const agreeingStatus = Object.fromEntries(
      Object.entries(agreeing?.proofStages ?? {}).map(([name, stage]) => [
        name,
        (stage as Json).status,
      ]),
    );

    // The test now saw six files accepted: the code disagrees with the claim.
    const summary = prove(ws, {
      api: { [API_TEST]: [observation(6, "success")] },
    });
    expect(summary).toMatchObject({ passed: 2, failed: 0 });

    const stage = casesStage(ws);
    expect(stage.contradictingWitnesses).toEqual([
      expect.objectContaining({
        testId: API_TEST,
        value: 6,
        observed: "success",
        predicted: "rejection",
      }),
    ]);
    // A success at six does not witness the rejection case.
    expect(rejectionCase(stage).witnessedBy ?? []).toEqual([]);

    const explain = ws.text(["proof", "explain", "REQ-BATCH"]);
    expect(explain).toContain(`${API_TEST} saw success at 6`);
    expect(explain).toContain("where the claim predicts rejection");
    expect(ws.text(["coverage", "--cases"])).toContain(
      `${API_TEST} saw success at 6`,
    );

    const contradicted = coverageRows(ws).get("REQ-BATCH");
    expect(
      Object.fromEntries(
        Object.entries(contradicted?.proofStages ?? {}).map(([name, s]) => [
          name,
          (s as Json).status,
        ]),
      ),
    ).toEqual(agreeingStatus);
    expect(contradicted?.proofGaps).toEqual(agreeing?.proofGaps);
  }, 300_000);

  test("malformed, foreign and stale observations do not count", () => {
    const ws = createConsumerWorkspace("kibi-case-witness-stale-");
    workspace = ws;
    seed(ws);

    // Only malformed lines and a line for another test: nothing is stored.
    const summary = prove(ws, {
      lines: {
        [API_TEST]: [
          "{ not json",
          JSON.stringify({
            version: "kibi.case-witness.v1",
            test_id: API_TEST,
          }),
          line(API_TEST, {}, "rejection"),
          line("TEST-elsewhere", 6, "rejection"),
        ],
      },
    });
    expect(summary).toMatchObject({ passed: 2, failed: 0 });
    expect(summary.runs[0]?.case_witness_rejections).toHaveLength(4);
    expect(storedWitnesses(ws, API_TEST)).toEqual([]);
    const none = casesStage(ws);
    expect(none.status).toBe("passed");
    expect(none.summary.witnessed).toBe(0);
    expect(ws.text(["proof", "explain", "REQ-BATCH"])).not.toContain(
      "Tests observed",
    );

    // A valid observation counts while the receipt is fresh ...
    prove(ws, { api: { [API_TEST]: [observation(6, "rejection")] } });
    expect(rejectionCase(casesStage(ws)).witnessedBy).toEqual([API_TEST]);

    // ... and stops counting once the proof command that produced it changes.
    ws.write(
      ".kb/proof/integrations.json",
      ws
        .read(".kb/proof/integrations.json")
        .replace(
          '"scripts/batch-proof.mjs"',
          '"scripts/batch-proof.mjs", "--again"',
        ),
    );
    ws.sync();
    const stale = casesStage(ws);
    expect(stale.summary.witnessed).toBe(0);
    expect(rejectionCase(stale).witnessedBy ?? []).toEqual([]);
    expect(ws.text(["proof", "explain", "REQ-BATCH"])).not.toContain(
      "Tests observed",
    );
  }, 300_000);
});
