import { afterEach, describe, expect, mock, spyOn, test } from "bun:test";
import { coverageCommand } from "../../src/commands/coverage.js";
import * as shared from "../../src/commands/discovery-shared.js";

afterEach(() => {
  mock.restore();
});

function stubReport(structuredContent: unknown): unknown[] {
  const inputs: unknown[] = [];
  spyOn(shared, "executeReportingSpec").mockImplementation((async (
    _spec: unknown,
    input: unknown,
  ) => {
    inputs.push(input);
    return { content: [], structuredContent };
  }) as never);
  return inputs;
}

function captureLog(): string[] {
  const logs: string[] = [];
  spyOn(console, "log").mockImplementation((...args: unknown[]) => {
    logs.push(args.join(" "));
  });
  return logs;
}

const casesRow = {
  id: "REQ-1",
  proofStages: {
    cases: {
      status: "partial",
      summary: { covered: 1, uncovered: 2 },
      cases: [
        {
          caseId: "C1",
          factId: "F1",
          constraint: "max",
          predicted: "success",
          coverage: "covered",
          scenarios: ["SCEN-1", "SCEN-2"],
        },
        {
          caseId: "C2",
          factId: "F1",
          constraint: "min",
          predicted: "rejection",
          coverage: "uncovered",
          assumption: { amount: 0 },
        },
        {
          caseId: "C3",
          factId: "F2",
          constraint: "eq",
          predicted: "rejection",
          coverage: "uncovered",
        },
        {
          caseId: "C4",
          factId: "F2",
          constraint: "ne",
          predicted: "success",
          coverage: "covered",
        },
      ],
    },
  },
};

describe("coverageCommand --cases", () => {
  test("parses comma-separated statuses and prints the case lines", async () => {
    const inputs = stubReport({
      rows: [casesRow, { id: "REQ-2" }, { id: "REQ-3", proofStages: {} }],
    });
    const logs = captureLog();
    await coverageCommand({ cases: true, status: " open, ,active " });
    expect((inputs[0] as { statuses: string[] }).statuses).toStrictEqual([
      "open",
      "active",
    ]);
    expect(logs).toStrictEqual([
      [
        "REQ-1: partial (1 covered, 2 uncovered, 0 unspecified, 0 waived)",
        "  C1 F1 max -> success: covered by SCEN-1, SCEN-2",
        "  C2 F1 min -> rejection: uncovered",
        '    assumes {"amount":0}',
        "  C3 F2 eq -> rejection: uncovered",
        "    assumes {}",
        "  C4 F2 ne -> success: covered by ",
      ].join("\n"),
    ]);
  });

  test("defaults missing summaries to zero counts", async () => {
    stubReport({
      rows: [
        {
          id: "REQ-9",
          proofStages: {
            cases: {
              status: "open",
              cases: [casesRow.proofStages.cases.cases[3]],
            },
          },
        },
      ],
    });
    const logs = captureLog();
    await coverageCommand({ cases: true });
    expect(logs[0]?.split("\n")[0]).toBe(
      "REQ-9: open (0 covered, 0 uncovered, 0 unspecified, 0 waived)",
    );
  });

  test("prints the case stages as JSON", async () => {
    stubReport({ rows: [casesRow] });
    const logs = captureLog();
    await coverageCommand({ cases: true, format: "json" });
    expect(JSON.parse(logs[0] ?? "")).toStrictEqual({
      rows: [{ id: "REQ-1", cases: casesRow.proofStages.cases }],
    });
  });

  test("prints the claim mutants no scenario kills after the cases", async () => {
    stubReport({
      rows: [
        {
          id: "REQ-M",
          proofStages: {
            cases: {
              status: "passed",
              summary: { covered: 1 },
              cases: [casesRow.proofStages.cases.cases[0]],
              mutants: {
                summary: {
                  generated: 6,
                  equivalent: 1,
                  killed: 3,
                  survived: 2,
                },
                survivors: [
                  {
                    mutantId: "MUT-1",
                    factId: "F1",
                    original: "lte 5",
                    mutation: "lt 5",
                    predicted: "success",
                    assumption: { operator: "eq", value: 5 },
                  },
                  {
                    mutantId: "MUT-2",
                    factId: "F1",
                    original: "lte 5",
                    mutation: "lte 6",
                  },
                ],
              },
            },
          },
        },
        {
          id: "REQ-N",
          proofStages: {
            cases: {
              status: "passed",
              cases: [casesRow.proofStages.cases.cases[0]],
              mutants: { summary: { generated: 0 }, survivors: [] },
            },
          },
        },
        {
          id: "REQ-O",
          proofStages: {
            cases: {
              status: "passed",
              cases: [casesRow.proofStages.cases.cases[0]],
              mutants: { summary: { generated: 2 } },
            },
          },
        },
      ],
    });
    const logs = captureLog();
    await coverageCommand({ cases: true });
    expect(logs).toStrictEqual([
      [
        "REQ-M: passed (1 covered, 0 uncovered, 0 unspecified, 0 waived)",
        "  C1 F1 max -> success: covered by SCEN-1, SCEN-2",
        "  mutants: 6 generated, 1 equivalent, 3 killed, 2 survived",
        "  MUT-1 F1 lte 5 -> lt 5: survived",
        '    assumes {"operator":"eq","value":5} expects success',
        "  MUT-2 F1 lte 5 -> lte 6: survived",
        "    assumes {} expects unknown",
        "REQ-N: passed (0 covered, 0 uncovered, 0 unspecified, 0 waived)",
        "  C1 F1 max -> success: covered by SCEN-1, SCEN-2",
        "REQ-O: passed (0 covered, 0 uncovered, 0 unspecified, 0 waived)",
        "  C1 F1 max -> success: covered by SCEN-1, SCEN-2",
        "  mutants: 2 generated, 0 equivalent, 0 killed, 0 survived",
      ].join("\n"),
    ]);
  });

  test("counts observed rejection cases for a partial observation, a lone contradiction and rows without a list", async () => {
    const [success, rejectionA, rejectionB] = casesRow.proofStages.cases
      .cases as never[];
    stubReport({
      rows: [
        {
          id: "REQ-P",
          proofStages: {
            cases: {
              status: "passed",
              cases: [
                { ...(rejectionA as object), witnessedBy: ["T-1"] },
                { ...(rejectionB as object), witnessedBy: [] },
                { ...(success as object), witnessedBy: [] },
              ],
            },
          },
        },
        {
          id: "REQ-L",
          proofStages: {
            cases: {
              status: "passed",
              cases: [rejectionA],
              contradictingWitnesses: [
                {
                  testId: "T-4",
                  caseId: "C2",
                  factId: "F1",
                  value: 0,
                  observed: "success",
                  predicted: "rejection",
                },
              ],
              mutants: {
                summary: { generated: 1, survived: 1 },
                survivors: [
                  {
                    mutantId: "MUT-3",
                    factId: "F1",
                    original: "a",
                    mutation: "b",
                    witnessedBy: ["T-1", "T-2"],
                  },
                ],
              },
            },
          },
        },
      ],
    });
    const logs = captureLog();
    await coverageCommand({ cases: true });
    const text = String(logs[0]);
    expect(text).toContain(
      [
        "  C2 F1 min -> rejection: uncovered; observed by T-1",
        '    assumes {"amount":0}',
        "  C3 F2 eq -> rejection: uncovered",
        "    assumes {}",
        "  C1 F1 max -> success: covered by SCEN-1, SCEN-2",
        "  Tests observed 1 of 2 rejection cases",
      ].join("\n"),
    );
    expect(text).toContain(
      [
        "  Tests observed 0 of 1 rejection cases",
        "  T-4 saw success at 0 for C2 (F1), where the claim predicts rejection",
        "  mutants: 1 generated, 0 equivalent, 0 killed, 1 survived",
        "  MUT-3 F1 a -> b: survived; observed apart by T-1, T-2",
      ].join("\n"),
    );
  });

  test("prints what tests observed after the cases and beside the survivors", async () => {
    stubReport({
      rows: [
        {
          id: "REQ-W",
          proofStages: {
            cases: {
              status: "passed",
              summary: { covered: 2 },
              cases: [
                {
                  ...casesRow.proofStages.cases.cases[0],
                  witnessedBy: ["T-1", "T-2"],
                },
                {
                  ...casesRow.proofStages.cases.cases[1],
                  witnessedBy: ["T-5"],
                },
                { ...casesRow.proofStages.cases.cases[2], witnessedBy: [] },
              ],
              contradictingWitnesses: [
                {
                  testId: "T-3",
                  caseId: "C1",
                  factId: "F1",
                  value: [1, 2],
                  observed: "rejection",
                  predicted: "success",
                },
              ],
              mutants: {
                summary: { generated: 2, survived: 2, witnessed: 1 },
                survivors: [
                  {
                    mutantId: "MUT-1",
                    factId: "F1",
                    original: "lte 5",
                    mutation: "lt 5",
                    witnessedBy: ["T-1"],
                  },
                  {
                    mutantId: "MUT-2",
                    factId: "F1",
                    original: "lte 5",
                    mutation: "lte 6",
                    witnessedBy: [],
                  },
                ],
              },
            },
          },
        },
        {
          id: "REQ-V",
          proofStages: {
            cases: {
              status: "passed",
              cases: [
                {
                  ...casesRow.proofStages.cases.cases[0],
                  witnessedBy: ["T-9"],
                },
              ],
            },
          },
        },
        {
          id: "REQ-U",
          proofStages: {
            cases: {
              status: "passed",
              cases: [casesRow.proofStages.cases.cases[1]],
              contradictingWitnesses: [],
            },
          },
        },
      ],
    });
    const logs = captureLog();
    await coverageCommand({ cases: true });
    expect(logs).toStrictEqual([
      [
        "REQ-W: passed (2 covered, 0 uncovered, 0 unspecified, 0 waived)",
        "  C1 F1 max -> success: covered by SCEN-1, SCEN-2; observed by T-1, T-2",
        "  C2 F1 min -> rejection: uncovered; observed by T-5",
        '    assumes {"amount":0}',
        "  C3 F2 eq -> rejection: uncovered",
        "    assumes {}",
        "  Tests observed 1 of 2 rejection cases",
        "  T-3 saw rejection at [1,2] for C1 (F1), where the claim predicts success",
        "  mutants: 2 generated, 0 equivalent, 0 killed, 2 survived",
        "  MUT-1 F1 lte 5 -> lt 5: survived; observed apart by T-1",
        "    assumes {} expects unknown",
        "  MUT-2 F1 lte 5 -> lte 6: survived",
        "    assumes {} expects unknown",
        "REQ-V: passed (0 covered, 0 uncovered, 0 unspecified, 0 waived)",
        "  C1 F1 max -> success: covered by SCEN-1, SCEN-2; observed by T-9",
        "REQ-U: passed (0 covered, 0 uncovered, 0 unspecified, 0 waived)",
        "  C2 F1 min -> rejection: uncovered",
        '    assumes {"amount":0}',
      ].join("\n"),
    ]);
  });

  test("says so when no returned requirement has edge cases", async () => {
    stubReport({ notRows: true });
    const logs = captureLog();
    await coverageCommand({ cases: true });
    expect(logs).toStrictEqual([
      "No requirement in this page has derived edge cases.",
    ]);
  });
});
