import { afterEach, describe, expect, test } from "bun:test";
import { deriveTestPlan } from "../../src/operations/test-plan/derive-test-plan.js";
import { spawnSync } from "../helpers/isolated-env.js";
import { ruleReport } from "../operations/test-plan-fixtures.js";
import {
  type ConsumerWorkspace,
  type Json,
  adviseProse,
  createConsumerWorkspace,
  doc,
  semanticFrontMatter,
} from "./workspace.js";

/**
 * A requirement's test plan, derived by the built CLI from a real KB through
 * the branch engine, and applied back through `kibi upsert`.
 */

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

const PROSE =
  "An upload batch must hold at most 5 files. The upload batch mode must be strict. An upload batch must move from queued to sent.";
const REQ = "REQ-upload-batch-limit";

type Spec = Json & {
  type: string;
  id: string;
  properties: Json;
  relationships: Json[];
};

type Plan = {
  version: string;
  entityType: string;
  summary: Record<string, number>;
  pagination: {
    offset: number;
    limit: number;
    total: number;
    hasMore: boolean;
  };
  obligations: { obligationId: string; coverage: string; dimension: string }[];
  forbiddenMockSymbols: {
    symbolId: string;
    name: string;
    sourceFile: string;
  }[];
  upsertSpecs: Spec[];
  skippedObligations: { obligationId: string }[];
  template: { filename: string; content: string; framework: string };
};

function property(id: string, key: string, body: string): string {
  return doc(`
id: ${id}
title: ${id}
type: fact
status: active
fact_kind: property_value
subject_key: upload.batch
property_key: ${key}
${body}`);
}

function author(): ConsumerWorkspace {
  const ws = createConsumerWorkspace("kibi-test-plan-");
  workspace = ws;
  const { contract, propositions } = adviseProse(ws, PROSE);
  const [limit, mode, steps] = propositions;
  if (!limit || !mode || !steps || propositions.length !== 3) {
    throw new Error(`expected three propositions, got ${propositions.length}`);
  }
  const claimed = (claim: typeof limit) =>
    `claim_key: ${claim.claim_key}\nclaim_text: ${claim.claim_text}`;
  ws.write(
    ".kb/facts/FACT-upload-batch.md",
    doc(`
id: FACT-upload-batch
title: Upload batch
type: fact
status: active
fact_kind: subject
subject_key: upload.batch
`),
  );
  ws.write(
    ".kb/facts/FACT-batch-limit.md",
    property(
      "FACT-batch-limit",
      "files_per_batch",
      `operator: lte
value_type: int
value_int: 5
${claimed(limit)}`,
    ),
  );
  ws.write(
    ".kb/facts/FACT-batch-mode.md",
    property(
      "FACT-batch-mode",
      "mode",
      `operator: eq
value_type: string
value_string: strict
${claimed(mode)}`,
    ),
  );
  ws.write(
    ".kb/facts/FACT-batch-steps.md",
    property(
      "FACT-batch-steps",
      "transitions",
      `operator: eq
value_type: set
value_set: ["queued -> sent"]
${claimed(steps)}`,
    ),
  );
  ws.write(
    `.kb/requirements/${REQ}.md`,
    doc(
      `
id: ${REQ}
title: An upload batch holds at most 5 files
type: req
status: open
priority: must
${semanticFrontMatter(
  PROSE,
  contract,
  propositions.map((claim) => ({ ...claim, status: "modeled" })),
)}
links:
  - type: constrains
    target: FACT-upload-batch
  - type: requires_property
    target: FACT-batch-limit
  - type: requires_property
    target: FACT-batch-mode
  - type: requires_property
    target: FACT-batch-steps`,
      PROSE,
    ),
  );
  ws.write(
    "src/upload.ts",
    "export function acceptBatch(files: number): boolean {\n  return files <= 5;\n}\n\nexport function countFiles(names: string[]): number {\n  return names.length;\n}\n",
  );
  ws.write(
    ".kb/symbols.yaml",
    [
      "symbols:",
      ...["acceptBatch", "countFiles"].flatMap((name) => [
        `  - id: SYM-${name}`,
        `    title: ${name}`,
        "    sourceFile: src/upload.ts",
        "    relationships:",
        "      - type: implements",
        `        target: ${REQ}`,
      ]),
      "",
    ].join("\n"),
  );
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", "base");
  ws.sync();
  return ws;
}

function testgen(ws: ConsumerWorkspace, ...flags: string[]): Plan {
  const run = ws.kibi(["testgen", REQ, "--json", "--limit", "200", ...flags]);
  if (run.status !== 0) throw new Error(run.stderr);
  return JSON.parse(run.stdout) as Plan;
}

describe("kibi derive-test-plan", () => {
  test("drafts specs kb_upsert accepts, which cover their obligations once active", () => {
    const ws = author();
    const plan = testgen(ws);

    expect(plan.version).toBe("kibi.test-plan.v1");
    expect(plan.entityType).toBe("req");
    expect(
      plan.forbiddenMockSymbols.map((s) => [s.name, s.sourceFile]).sort(),
    ).toEqual([
      ["acceptBatch", "src/upload.ts"],
      ["countFiles", "src/upload.ts"],
    ]);
    expect(plan.summary.uncoveredCount).toBeGreaterThan(0);
    const skipped = new Set(plan.skippedObligations.map((s) => s.obligationId));
    const uncovered = plan.obligations.filter(
      (o) => o.coverage === "uncovered",
    );
    const scenarios = plan.upsertSpecs.filter((s) => s.type === "scenario");
    expect(scenarios.length).toBe(
      uncovered.filter((o) => !skipped.has(o.obligationId)).length,
    );
    expect(plan.upsertSpecs[0]?.type).toBe("test");
    expect(plan.upsertSpecs[0]?.properties.status).toBe("draft");

    for (const spec of plan.upsertSpecs) {
      const result = ws.json(["upsert"], spec);
      expect([spec.id, result.status]).toEqual([spec.id, "success"]);
    }
    // Drafts cover nothing.
    expect(testgen(ws).summary.coveredCount).toBe(plan.summary.coveredCount);

    for (const spec of scenarios) {
      const result = ws.json(["upsert"], {
        type: "scenario",
        id: spec.id,
        properties: { ...spec.properties, status: "active" },
      });
      expect([spec.id, result.status]).toEqual([spec.id, "success"]);
    }
    const covered = testgen(ws);
    expect(covered.summary.uncoveredCount).toBe(0);
    expect(covered.upsertSpecs).toEqual([]);
  }, 300_000);

  test("drafts predicate facts kb_upsert accepts", () => {
    const ws = author();
    const { upsertSpecs } = deriveTestPlan({
      entityId: REQ,
      entityType: "req",
      entityTitle: "An upload batch holds at most 5 files",
      entityStatus: "open",
      forbiddenMockSymbols: [],
      obligationsReport: ruleReport(),
    });
    const fact = upsertSpecs.find((spec) => spec.type === "fact");
    if (fact === undefined) throw new Error("expected a predicate fact");

    expect(ws.json(["upsert"], fact as unknown as Json).status).toBe("success");
  }, 180_000);

  test("writes a template that fails until implemented", () => {
    const ws = author();
    const plan = testgen(ws);
    ws.write(`plan/${plan.template.filename}`, plan.template.content);
    const run = spawnSync("bun", ["test", `./plan/${plan.template.filename}`], {
      cwd: ws.root,
      encoding: "utf8",
    });

    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain("Not implemented");
  }, 120_000);

  test("pages only uncovered obligations and answers the JSON route alike", () => {
    const ws = author();
    const all = testgen(ws);
    const uncovered = all.obligations.filter((o) => o.coverage === "uncovered");
    const page = testgen(
      ws,
      "--uncovered-only",
      "--limit",
      "1",
      "--offset",
      String(uncovered.length - 1),
    );

    expect(page.obligations.map((o) => o.obligationId)).toEqual([
      uncovered.at(-1)?.obligationId as string,
    ]);
    expect(page.pagination.total).toBe(uncovered.length);
    expect(page.pagination.hasMore).toBe(false);

    const route = ws.json(["model"], {
      mode: "test-plan",
      entityId: REQ,
      limit: 200,
    });
    expect(route.status).toBe("success");
    expect(route.data).toEqual({
      mode: "test-plan",
      ...(all as unknown as Json),
    });
  }, 180_000);

  test("refuses bad paging, other entity types and unknown ids", () => {
    const ws = author();
    const refused = (args: string[]) => {
      const run = ws.kibi(["derive-test-plan", ...args]);
      expect(run.status).not.toBe(0);
      return run.stderr;
    };

    expect(refused([REQ, "--limit", "0"])).toContain("/limit");
    expect(refused([REQ, "--offset", "-1"])).toContain("/offset");
    expect(refused([REQ, "--limit", "ten"])).toContain("/limit");
    expect(refused(["SYM-acceptBatch"])).toContain("is a symbol");
    expect(refused(["REQ-absent"])).toContain("Entity not found: REQ-absent");
  }, 180_000);
});
