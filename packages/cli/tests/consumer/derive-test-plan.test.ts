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
const ADR = "ADR-upload-batch-limit";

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
  obligations: {
    obligationId: string;
    coverage: string;
    dimension: string;
    description: string;
    predicted: string;
  }[];
  forbiddenMockSymbols: {
    symbolId: string;
    name: string;
    sourceFile: string;
  }[];
  upsertSpecs: Spec[];
  activationSpecs: Spec[];
  skippedObligations: { obligationId: string; reason: string }[];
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

/**
 * A requirement with typed claims (or an ADR with the same ones) over two
 * symbols, plus one more symbol for every name in `extra`.
 */
function author(
  extra: readonly string[] = [],
  entity: string = REQ,
): ConsumerWorkspace {
  const isAdr = entity === ADR;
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
    `.kb/${isAdr ? "adr" : "requirements"}/${entity}.md`,
    doc(
      `
id: ${entity}
title: An upload batch holds at most 5 files
type: ${isAdr ? "adr" : "req"}
status: ${isAdr ? "accepted" : "open"}
${isAdr ? "firmness: default" : "priority: must"}
${
  isAdr
    ? ""
    : `${semanticFrontMatter(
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
    target: FACT-batch-steps`
}`,
      PROSE,
    ),
  );
  ws.write(
    "src/upload.ts",
    "export function acceptBatch(files: number): boolean {\n  return files <= 5;\n}\n\nexport function countFiles(names: string[]): number {\n  return names.length;\n}\n",
  );
  if (extra.length > 0) {
    ws.write(
      "src/parts.ts",
      extra.map((name) => `export function ${name}(): void {}\n`).join(""),
    );
  }
  ws.write(
    ".kb/symbols.yaml",
    [
      "symbols:",
      ...["acceptBatch", "countFiles", ...extra].flatMap((name) => [
        `  - id: SYM-${name}`,
        `    title: ${name}`,
        `    sourceFile: src/${extra.includes(name) ? "parts" : "upload"}.ts`,
        "    relationships:",
        `      - type: ${isAdr ? "constrained_by" : "implements"}`,
        `        target: ${entity}`,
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
  const entity = flags[0] === ADR ? (flags.shift() as string) : REQ;
  const run = ws.kibi([
    "testgen",
    entity,
    "--json",
    "--limit",
    "200",
    ...flags,
  ]);
  if (run.status !== 0) throw new Error(run.stderr);
  return JSON.parse(run.stdout) as Plan;
}

/** A second requirement: an upload batch holds at least one file. */
function requireAFile(ws: ConsumerWorkspace): void {
  const prose = "An upload batch must hold at least 1 file.";
  const { contract, propositions } = adviseProse(ws, prose);
  const [claim] = propositions;
  if (!claim) throw new Error("expected a proposition");
  ws.write(
    ".kb/facts/FACT-batch-floor.md",
    property(
      "FACT-batch-floor",
      "files_per_batch",
      `operator: gte
value_type: int
value_int: 1
claim_key: ${claim.claim_key}
claim_text: ${claim.claim_text}`,
    ),
  );
  ws.write(
    ".kb/requirements/REQ-upload-batch-floor.md",
    doc(
      `
id: REQ-upload-batch-floor
title: An upload batch holds a file
type: req
status: open
priority: must
${semanticFrontMatter(prose, contract, [{ ...claim, status: "modeled" }])}
links:
  - type: constrains
    target: FACT-upload-batch
  - type: requires_property
    target: FACT-batch-floor`,
      prose,
    ),
  );
  ws.sync();
}

/** Apply each spec with `kibi upsert`, as the plan's next steps say. */
function apply(ws: ConsumerWorkspace, specs: readonly Spec[]): void {
  for (const spec of specs) {
    const result = ws.json(["upsert"], spec);
    expect([spec.id, result.status]).toEqual([spec.id, "success"]);
  }
}

/** The rule and entity of every violation `kibi check` reports. */
function findings(ws: ConsumerWorkspace): string[] {
  const report = ws.json(["check", "--format", "json"]).structuredContent as {
    violations: { rule: string; entityId: string }[];
  };
  return report.violations.map((v) => `${v.rule} ${v.entityId}`).sort();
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

    const before = findings(ws);
    apply(ws, plan.upsertSpecs);
    // Drafts cover nothing, and add nothing for `kibi check` to report.
    expect(testgen(ws).summary.coveredCount).toBe(plan.summary.coveredCount);
    expect(findings(ws)).toEqual(before);
    ws.git("add", "-A");
    const staged = ws.kibi(["check", "--staged"]);
    expect([staged.status, staged.stdout + staged.stderr]).toEqual([
      0,
      expect.any(String),
    ]);

    apply(ws, plan.activationSpecs);
    const covered = testgen(ws);
    expect(covered.summary.uncoveredCount).toBe(0);
    expect(covered.upsertSpecs).toEqual([]);
  }, 300_000);

  test("drafts no success for a value another fact refuses", () => {
    const ws = author();
    const empty = () =>
      testgen(ws).obligations.filter((o) => o.description === "eq 0");
    expect(empty().map((o) => o.predicted)).toEqual(["success"]);

    // Another current requirement wants at least one file: no outcome.
    requireAFile(ws);
    expect(empty().map((o) => o.predicted)).toEqual(["unspecified"]);
    expect(testgen(ws).skippedObligations.map((s) => s.reason)).toContain(
      "no expected outcome can be stated: REQ-upload-batch-floor refuses this value; a person decides it",
    );

    const plan = testgen(ws);
    apply(ws, plan.upsertSpecs);
    apply(ws, plan.activationSpecs);
    expect(
      findings(ws).filter((f) => f.startsWith("scenario-feasibility")),
    ).toEqual([]);
  }, 300_000);

  test("applies the plan of an ADR that claims a property", () => {
    const ws = author([], ADR);
    ws.write(
      `.kb/adr/${ADR}.md`,
      doc(
        `
id: ${ADR}
title: An upload batch holds at most 5 files
type: adr
status: accepted
firmness: default
links:
  - type: requires_property
    target: FACT-batch-limit
  - type: requires_property
    target: FACT-batch-floor`,
        "Batches are bounded so that one upload cannot exhaust the request memory of the service that receives it.",
      ),
    );
    ws.write(
      ".kb/facts/FACT-batch-floor.md",
      property(
        "FACT-batch-floor",
        "files_per_batch",
        `operator: gte
value_type: int
value_int: 1`,
      ),
    );
    ws.sync();
    const plan = testgen(ws, ADR);
    // Its two facts want 1 to 5 files: none is drafted as allowed.
    expect(
      plan.obligations
        .filter((o) => o.description === "eq 0")
        .map((o) => o.predicted),
    ).toEqual(["rejection"]);

    expect(plan.upsertSpecs.some((s) => s.type === "scenario")).toBe(true);
    const before = findings(ws);
    apply(ws, plan.upsertSpecs);
    expect(findings(ws)).toEqual(before);
    ws.git("add", "-A");
    expect(ws.kibi(["check", "--staged"]).status).toBe(0);
    apply(ws, plan.activationSpecs);
    expect(testgen(ws, ADR).summary.uncoveredCount).toBe(0);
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

  test("a template keeps failing while one test is unimplemented", () => {
    const ws = author();
    const { template } = testgen(ws);
    const stub = /throw new Error\("Not implemented: [^"]+"\);/g;
    const stubs = template.content.match(stub) ?? [];
    expect(stubs.length).toBeGreaterThan(1);
    const runWith = (implemented: number) => {
      let left = implemented;
      ws.write(
        `plan/${template.filename}`,
        template.content.replace(stub, (body) => (left-- > 0 ? "" : body)),
      );
      return spawnSync("bun", ["test", `./plan/${template.filename}`], {
        cwd: ws.root,
        encoding: "utf8",
      });
    };

    const oneLeft = runWith(stubs.length - 1);
    expect(oneLeft.status).not.toBe(0);
    expect(oneLeft.stderr).toContain("Not implemented");
    // The failures come from the stubs alone: with none left it passes.
    expect(runWith(stubs.length).status).toBe(0);
  }, 180_000);

  test("writes a PlUnit template that fails until implemented", () => {
    const ws = author();
    const { template } = testgen(ws, "--lang", "prolog");
    ws.write(`plan/${template.filename}`, template.content);
    const run = spawnSync(
      "swipl",
      ["-q", "-g", "run_tests", "-t", "halt", `./plan/${template.filename}`],
      { cwd: ws.root, encoding: "utf8" },
    );

    expect(run.status).not.toBe(0);
    expect(`${run.stdout}${run.stderr}`).toContain("not_implemented");
  }, 120_000);

  test("lists every linked symbol past one engine page", () => {
    // The engine returns at most 1000 entities a call.
    const names = Array.from({ length: 1001 }, (_, index) => `part${index}`);
    const ws = author(names);
    const plan = testgen(ws);

    expect(plan.forbiddenMockSymbols.map((s) => s.name).sort()).toEqual(
      ["acceptBatch", "countFiles", ...names].sort(),
    );
    for (const name of ["acceptBatch", "part1000"]) {
      expect(plan.template.content).toContain(`${name} (src/`);
    }
  }, 300_000);

  test("lists every symbol an ADR constrains", () => {
    const ws = author([], ADR);
    const plan = testgen(ws, ADR);

    expect(plan.entityType).toBe("adr");
    expect(
      plan.forbiddenMockSymbols.map((s) => [s.name, s.sourceFile]).sort(),
    ).toEqual([
      ["acceptBatch", "src/upload.ts"],
      ["countFiles", "src/upload.ts"],
    ]);
  }, 300_000);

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
