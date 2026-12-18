import { afterEach, describe, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  adviseProse,
  coverageRows,
  createConsumerWorkspace,
  doc,
  semanticFrontMatter,
} from "./workspace.js";

/**
 * Consumer view of the claim mutants reported beside the edge cases: a
 * bound on a count, mutated the way a slightly wrong requirement would
 * read it, yields mutants a linked scenario kills when it assumes a value
 * the two decide differently. Each survivor carries the assumption and the
 * outcome a scenario would need. The report never changes the cases stage.
 */

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

const PROSE = "An upload batch must hold at most 5 files.";

type MutantRow = {
  mutantId: string;
  factId: string;
  original: string;
  mutation: string;
  status: string;
  predicted?: string;
  assumption?: Json;
};

type MutantReport = {
  summary: Record<string, number>;
  survivors: MutantRow[];
};

function factDoc(id: string, op: string, value: number, extra = ""): string {
  return doc(`
id: ${id}
title: A batch and its files
type: fact
status: active
fact_kind: property_value
subject_key: upload.batch
property_key: files_per_batch
operator: ${op}
value_type: int
value_int: ${value}
${extra}`);
}

function scenarioDoc(id: string, expects: string, fact: string): string {
  return doc(`
id: ${id}
title: A batch scenario
type: scenario
status: active
expects: ${expects}
links:
  - type: assumes
    target: ${fact}
`);
}

/** REQ-BATCH grounded on files_per_batch lte 5, specified by `scenarios`. */
function author(ws: ConsumerWorkspace, scenarios: readonly string[]): void {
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
subject_key: upload.batch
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
  const links = scenarios
    .map((id) => `  - type: specified_by\n    target: ${id}\n`)
    .join("");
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
${links}`,
      PROSE,
    ),
  );
  ws.sync();
}

function casesStage(ws: ConsumerWorkspace): {
  status: string;
  mutants: MutantReport;
} {
  const row = coverageRows(ws).get("REQ-BATCH");
  return row?.proofStages.cases as { status: string; mutants: MutantReport };
}

function survivors(report: MutantReport): string[] {
  return report.survivors.map(
    (row) =>
      `${row.mutation}:${(row.assumption as Json | undefined)?.value}:${row.predicted}`,
  );
}

describe("claim mutants through the kibi CLI", () => {
  test("a scenario that tells a mutant apart from the claim kills it", () => {
    const ws = createConsumerWorkspace("kibi-claim-mutants-");
    workspace = ws;

    // Six files refused: covers the one rejection case.
    ws.write(".kb/facts/FACT-BATCH-SIX.md", factDoc("FACT-BATCH-SIX", "eq", 6));
    ws.write(
      ".kb/scenarios/SCEN-BATCH-SIX.md",
      scenarioDoc("SCEN-BATCH-SIX", "rejection", "FACT-BATCH-SIX"),
    );
    author(ws, ["SCEN-BATCH-SIX"]);

    const open = casesStage(ws);
    expect(open.status).toBe("passed");
    expect(open.mutants.summary).toEqual({
      generated: 6,
      equivalent: 0,
      killed: 4,
      survived: 2,
      witnessed: 0,
    });
    // At most 5 read as exactly 5 or fewer than 5: four files and five
    // files tell them apart, both accepted.
    expect(survivors(open.mutants)).toEqual([
      "eq 5:4:success",
      "lt 5:5:success",
    ]);
    expect(open.mutants.survivors[0]?.mutantId).toMatch(/^MUT-[0-9A-F]{12}$/);
    expect(open.mutants.survivors[0]?.assumption).toEqual({
      fact_kind: "property_value",
      subject_key: "upload.batch",
      property_key: "files_per_batch",
      operator: "eq",
      value_type: "int",
      value: 4,
    });

    const listed = ws.text(["coverage", "--cases"]);
    expect(listed).toContain(
      "mutants: 6 generated, 0 equivalent, 4 killed, 2 survived",
    );
    expect(listed).toContain("FACT-BATCH-LIMIT lte 5 -> eq 5: survived");

    // Five files accepted kills fewer than 5; four files accepted kills
    // exactly 5.
    ws.write(
      ".kb/facts/FACT-BATCH-FIVE.md",
      factDoc("FACT-BATCH-FIVE", "eq", 5),
    );
    ws.write(
      ".kb/facts/FACT-BATCH-FOUR.md",
      factDoc("FACT-BATCH-FOUR", "eq", 4),
    );
    ws.write(
      ".kb/scenarios/SCEN-BATCH-FIVE.md",
      scenarioDoc("SCEN-BATCH-FIVE", "success", "FACT-BATCH-FIVE"),
    );
    ws.write(
      ".kb/scenarios/SCEN-BATCH-FOUR.md",
      scenarioDoc("SCEN-BATCH-FOUR", "success", "FACT-BATCH-FOUR"),
    );
    author(ws, ["SCEN-BATCH-SIX", "SCEN-BATCH-FIVE", "SCEN-BATCH-FOUR"]);

    const killed = casesStage(ws);
    expect(killed.status).toBe("passed");
    expect(killed.mutants.summary).toEqual({
      generated: 6,
      equivalent: 0,
      killed: 6,
      survived: 0,
      witnessed: 0,
    });
    expect(ws.text(["coverage", "--cases"])).toContain(
      "mutants: 6 generated, 0 equivalent, 6 killed, 0 survived",
    );
  });
});
