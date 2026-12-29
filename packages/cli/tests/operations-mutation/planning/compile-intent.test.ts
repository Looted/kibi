import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import * as contradictions from "../../../src/operations/mutation/contradictions.js";
import * as whatIf from "../../../src/operations/mutation/what-if.js";
import {
  COMPILE_PLAN_VERSION,
  compilePlanHash,
  executeCompileIntent,
  firmStatementChange,
  isBlockingWitness,
  parseWhatIfAnalysis,
  planWhatIfGoal,
} from "../../../src/operations/planning/compile-intent.js";
import { loadStoredCompilePlan } from "../../../src/operations/planning/plan-store.js";
import * as shadowLog from "../../../src/plugins/shadow-log.js";
import { removeTempWorkspaces } from "../workspace.js";
import {
  GROUNDINGS,
  INVALID,
  SCENARIOS,
  compileScenario,
  groundScenario,
  scenarioContext,
  stubCollaborators,
} from "./compile-intent.corpus.js";

afterEach(removeTempWorkspaces);

const GOLDEN = JSON.parse(
  readFileSync(
    path.join(import.meta.dir, "compile-intent.golden.json"),
    "utf8",
  ),
) as Record<string, unknown>;

describe("compiled plans", () => {
  test("pin every scenario", () => {
    expect(Object.keys(GOLDEN)).toEqual([
      ...Object.keys(SCENARIOS),
      ...Object.keys(INVALID),
      ...Object.keys(GROUNDINGS),
    ]);
  });

  for (const [name, scenario] of Object.entries({ ...SCENARIOS, ...INVALID }))
    test(name, async () => {
      expect(await compileScenario(scenario)).toEqual(GOLDEN[name]);
    });

  for (const [name, scenario] of Object.entries(GROUNDINGS))
    test(name, async () => {
      expect(await groundScenario(scenario)).toEqual(GOLDEN[name]);
    });
});

describe("compile entry points", () => {
  test("open the shadow log under the operation's name", async () => {
    const spy = spyOn(shadowLog, "createShadowLog");
    try {
      await compileScenario(SCENARIOS["create a strict property"] as never);
      expect(spy.mock.calls.map((call) => call[1])).toStrictEqual([
        "kb_compile_intent",
      ]);
    } finally {
      spy.mockRestore();
    }
  });

  test("hash source locations in path order", async () => {
    const result = (await compileScenario(
      SCENARIOS[
        "create a rule with an explicit id, title and documents"
      ] as never,
    )) as {
      outcome: {
        structuredContent: { expected: { sourceHashes: object } };
      };
    };
    expect(
      Object.keys(result.outcome.structuredContent.expected.sourceHashes),
    ).toEqual(["docs\\checkout.md", "src/cart.ts", "src/missing.ts"]);
  });

  test("need a Prolog runtime", async () => {
    const context = scenarioContext(
      SCENARIOS["create a strict property"] as never,
      {
        searches: [],
        loads: [],
        reviewLoads: [],
        advisorInputs: [],
        goals: [],
      },
    );
    await expect(
      executeCompileIntent({ intent: "x", mode: "update" }, {
        ...context,
        prolog: undefined,
      } as never),
    ).rejects.toThrow("Compile intent requires a Prolog runtime");
  });

  test("hash a plan without its own hash", () => {
    const body = { version: COMPILE_PLAN_VERSION, steps: [] };
    expect(COMPILE_PLAN_VERSION).toBe("kibi.compile-plan.v1");
    expect(compilePlanHash({ ...body, planHash: "old" })).toBe(
      compilePlanHash(body),
    );
    expect(compilePlanHash(body)).toMatch(/^[0-9a-f]{64}$/);
    expect(compilePlanHash(body)).not.toBe(compilePlanHash({ steps: [] }));
  });

  test("re-export the what-if readers", () => {
    expect(isBlockingWitness).toBe(whatIf.isBlockingWitness);
    expect(parseWhatIfAnalysis).toBe(whatIf.parseWhatIfAnalysis);
  });

  test("stage relationship-only steps without validating them", () => {
    const now = new Date("2026-09-05T00:00:00Z");
    const staged = spyOn(
      contradictions,
      "buildWhatIfAnalysisGoal",
    ).mockImplementation((entries) => JSON.stringify(entries));
    try {
      const goal = planWhatIfGoal(
        [
          {
            type: " req ",
            id: " REQ-a ",
            relationships: [
              { type: " specified_by ", from: " REQ-a ", to: " SCEN-a " },
              "not a record",
            ],
          },
          { type: "scenario", id: "SCEN-a", properties: [] },
          {
            type: "test",
            id: "TEST-a",
            properties: { title: "T", status: "active" },
            relationships: "none",
          },
        ],
        now,
      );
      const [, , validated] = JSON.parse(goal) as Record<string, unknown>[];
      expect(JSON.parse(goal)).toEqual([
        {
          entity: { id: "REQ-a", type: "req" },
          relationships: [
            { type: "specified_by", from: "REQ-a", to: "SCEN-a" },
          ],
          skipContradictionCheck: true,
          relationshipsOnly: true,
        },
        {
          entity: { id: "SCEN-a", type: "scenario" },
          relationships: [],
          skipContradictionCheck: true,
          relationshipsOnly: true,
        },
        {
          entity: (validated as { entity: unknown }).entity,
          relationships: [],
          skipContradictionCheck: true,
        },
      ]);
      expect(
        (validated as { entity: Record<string, unknown> }).entity,
      ).toMatchObject({
        id: "TEST-a",
        type: "test",
        title: "T",
        status: "active",
      });
    } finally {
      staged.mockRestore();
    }
  });
});

describe("planWhatIfGoal retractions", () => {
  const now = new Date("2026-09-05T00:00:00Z");
  const staged = () =>
    spyOn(contradictions, "buildWhatIfAnalysisGoal").mockImplementation(
      (entries) => JSON.stringify(entries),
    );

  test("removes the retracted relationships before the steps are staged", () => {
    const spy = staged();
    try {
      const goal = planWhatIfGoal([{ type: "req", id: "REQ-a" }], now, [
        { type: "depends_on", from: "REQ-a", to: "REQ-b" },
        { type: "specified_by", from: "REQ-a", to: "SCEN-a" },
      ]);
      const [removal, step, ...rest] = JSON.parse(goal) as Record<
        string,
        unknown
      >[];
      expect(removal).toStrictEqual({
        entity: { id: "retractions", type: "req" },
        relationships: [
          { type: "depends_on", from: "REQ-a", to: "REQ-b" },
          { type: "specified_by", from: "REQ-a", to: "SCEN-a" },
        ],
        skipContradictionCheck: true,
        relationshipsRemoved: true,
      });
      expect((step as { entity: { id: string } }).entity.id).toBe("REQ-a");
      expect(rest).toStrictEqual([]);
    } finally {
      spy.mockRestore();
    }
  });

  test("stages only the steps when nothing is retracted", () => {
    const spy = staged();
    try {
      for (const goal of [
        planWhatIfGoal([{ type: "req", id: "REQ-a" }], now),
        planWhatIfGoal([{ type: "req", id: "REQ-a" }], now, []),
      ]) {
        const entries = JSON.parse(goal) as { entity: { id: string } }[];
        expect(entries.map((entry) => entry.entity.id)).toStrictEqual([
          "REQ-a",
        ]);
      }
    } finally {
      spy.mockRestore();
    }
  });
});

describe("firmStatementChange", () => {
  const firm = (extra: Record<string, unknown> = {}) => ({
    id: "REQ-1",
    title: "Title",
    firmness: "firm",
    ...extra,
  });
  const workspace = (files?: Record<string, string | Error>) => {
    const reads: string[] = [];
    const context = {
      workspaceRoot: "/ws",
      ...(files === undefined
        ? {}
        : {
            fs: {
              readFile: async (file: string) => {
                reads.push(file);
                const content = files[path.relative("/ws", file)];
                if (content === undefined || content instanceof Error)
                  throw content ?? new Error("missing");
                return content;
              },
            },
          }),
    };
    return { context: context as never, reads };
  };
  const change = (
    entity: Record<string, unknown>,
    intent: string,
    files?: Record<string, string | Error>,
  ) => {
    const { context, reads } = workspace(files);
    return firmStatementChange(context, entity, "REQ-1", intent).then(
      (result) => ({ result, reads }),
    );
  };

  test("compares statements without regard to the whitespace between words", async () => {
    const held = firm({ semantic_text: "  Alpha  beta\n gamma " });
    expect((await change(held, "Alpha beta gamma")).result).toBeUndefined();
    expect(
      (await change(held, "Alpha\tbeta   gamma\n")).result,
    ).toBeUndefined();
    expect((await change(held, "Alphabeta gamma")).result).toBe("REQ-1");
    expect((await change(held, "Alpha beta")).result).toBe("REQ-1");
  });

  test("reads the statement from a Markdown document when there is one", async () => {
    const files = {
      ".kb/requirements/REQ-1.md":
        "---\nid: REQ-1\ntitle: Title\n---\n\nDocument statement.\n",
    };
    const held = firm({
      source: ".kb/requirements/REQ-1.md",
      semantic_text: "Stored statement.",
    });
    const same = await change(held, "Document statement.", files);
    expect(same.result).toBeUndefined();
    expect(same.reads).toStrictEqual(["/ws/.kb/requirements/REQ-1.md"]);
    expect((await change(held, "Stored statement.", files)).result).toBe(
      "REQ-1",
    );
  });

  test("falls back to the stored statement when the document cannot be used", async () => {
    const held = firm({
      source: ".kb/requirements/REQ-1.md",
      semantic_text: "Stored statement.",
    });
    const unusable: (Record<string, string | Error> | undefined)[] = [
      undefined,
      {},
      { ".kb/requirements/REQ-1.md": new Error("denied") },
    ];
    for (const files of unusable) {
      expect((await change(held, "Stored statement.", files)).result).toBe(
        undefined,
      );
      expect((await change(held, "Another statement.", files)).result).toBe(
        "REQ-1",
      );
    }
  });

  test("leaves a source that is not a Markdown document unread", async () => {
    const files = { "a.txt": "x", ".md.bak": "---\nid: R\n---\n\nOther.\n" };
    for (const source of ["a.txt", ".md.bak", "md", ""]) {
      const held = firm({ source, semantic_text: "Stored statement." });
      const read = await change(held, "Stored statement.", files);
      expect(read.result).toBeUndefined();
      expect(read.reads).toStrictEqual([]);
    }
  });

  test("falls back to the title when no statement is stored", async () => {
    expect((await change(firm(), "Title")).result).toBeUndefined();
    expect((await change(firm(), "Other")).result).toBe("REQ-1");
  });

  test("a requirement that is not current and firm is never restated", async () => {
    expect((await change(firm({ id: "" }), "Other")).result).toBeUndefined();
    expect(
      (await change(firm({ status: "superseded" }), "Other")).result,
    ).toBeUndefined();
    expect(
      (await change(firm({ firmness: "default" }), "Other")).result,
    ).toBeUndefined();
  });
});

describe("compiled plan handles", () => {
  const compileIn = async (name: string, mutate = (_root: string) => {}) => {
    const scenario = SCENARIOS[name] as never;
    const captured = {
      searches: [],
      loads: [],
      reviewLoads: [],
      advisorInputs: [],
      goals: [],
    };
    const context = scenarioContext(scenario, captured);
    mutate(context.workspaceRoot);
    const spies = stubCollaborators(scenario, captured);
    try {
      const result = await executeCompileIntent(
        (scenario as { args: never }).args,
        context,
      );
      return { context, plan: result.structuredContent };
    } finally {
      for (const spy of spies.reverse()) spy.mockRestore();
    }
  };

  test("a ready plan is kept by hash and offers the short apply", async () => {
    const { context, plan } = await compileIn("create a strict property");
    expect(plan.status).toBe("ready");
    expect(plan.nextActions).toEqual([
      expect.objectContaining({
        operation: "kb_apply_plan",
        input: { approvedPlanHash: plan.planHash },
      }),
    ]);
    const stored = loadStoredCompilePlan(context, plan.planHash);
    expect(stored.planHash).toBe(plan.planHash);
    expect(stored).not.toHaveProperty("nextActions");
    // The hash binds the plan, not the actions that travel beside it.
    expect(compilePlanHash(plan as never)).toBe(plan.planHash);
  });

  test("an unwritable store offers the full plan instead", async () => {
    const { plan } = await compileIn("create a strict property", (root) => {
      mkdirSync(path.join(root, ".kb"), { recursive: true });
      writeFileSync(path.join(root, ".kb", "recovery"), "a file");
    });
    expect(plan.nextActions).toEqual([
      expect.objectContaining({
        operation: "kb_apply_plan",
        input: {
          plan: expect.objectContaining({ planHash: plan.planHash }),
          approvedPlanHash: plan.planHash,
        },
        reason: "Apply this ready plan once its steps are reviewed.",
      }),
    ]);
  });

  test("a plan that is not ready offers no apply", async () => {
    const { plan } = await compileIn("update restating a firm requirement");
    expect(plan.status).toBe("needs_review");
    expect(plan).not.toHaveProperty("nextActions");
  });
});

describe("firm requirement guard", () => {
  const statusOf = async (name: string) => {
    const outcome = (await compileScenario(SCENARIOS[name] as never)) as {
      outcome: {
        structuredContent: {
          status: string;
          diagnostics: string[];
          contradictionAnalysis: { outcome: string };
        };
      };
    };
    return outcome.outcome.structuredContent;
  };

  test("rewriting a firm statement needs the person's review", async () => {
    for (const name of [
      "update restating a firm requirement",
      "update restating a requirement that is firm by origin",
      "update restating a firm requirement from its document",
    ]) {
      const plan = await statusOf(name);
      expect(plan.status).toBe("needs_review");
      expect(plan.contradictionAnalysis.outcome).toBe("unresolved");
      expect(plan.diagnostics.join(" ")).toContain("firm requirement");
      expect(plan.diagnostics.join(" ")).toContain("ask whether they agree");
    }
  });

  test("a conflict stays blocked and still names the firm requirement", async () => {
    const plan = await statusOf(
      "update restating a firm requirement the plan also conflicts with",
    );
    expect(plan.status).toBe("blocked");
    expect(plan.contradictionAnalysis.outcome).toBe("conflict");
    expect(plan.diagnostics.join(" ")).toContain("firm requirement");
  });

  test("the firm requirement is named after the reasons the check already gave", async () => {
    const base = SCENARIOS["update restating a firm requirement"] as {
      args: object;
    };
    const result = (await compileScenario({
      ...base,
      args: { ...base.args, intent: "The system must retain audit logs." },
    } as never)) as {
      outcome: {
        structuredContent: {
          status: string;
          contradictionAnalysis: {
            outcome: string;
            reasons: { reason: string; ids: string[] }[];
          };
        };
      };
    };
    const plan = result.outcome.structuredContent;
    expect(plan.status).toBe("needs_resolution");
    expect(plan.contradictionAnalysis.outcome).toBe("unresolved");
    expect(
      plan.contradictionAnalysis.reasons.map((reason) => reason.reason),
    ).toStrictEqual(["unmodeled_target", "firm_requirement_change"]);
    expect(plan.contradictionAnalysis.reasons[1]?.ids).toStrictEqual([
      "REQ-firm",
    ]);
  });

  test("anything else stays ready", async () => {
    for (const name of [
      "update keeping the statement of a firm requirement",
      "update restating a default requirement",
      "update restating an agent requirement without a firmness",
      "update restating a closed firm requirement",
    ])
      expect((await statusOf(name)).status).toBe("ready");
  });
});

describe("providers that were not consulted", () => {
  const entries = [{ message: "first skipped" }, { message: "second one" }];
  const compiled = async (notConsulted?: readonly unknown[]) => {
    const { outcome } = (await compileScenario({
      ...SCENARIOS["create a strict property"],
      advisor: (result: Record<string, unknown>) => ({
        ...result,
        stamps: [
          {
            pluginId: "p",
            pluginVersion: "1",
            capability: "c",
            mode: "augment",
            external: true,
            network: false,
            metered: false,
          },
        ],
        ...(notConsulted ? { notConsulted } : {}),
      }),
    } as never)) as {
      outcome: {
        content: { text: string }[];
        structuredContent: {
          capabilityPlugins: { notConsulted?: unknown };
          planHash: string;
        };
      };
    };
    return {
      lines: (outcome.content[0]?.text as string).split("\n"),
      plan: outcome.structuredContent,
    };
  };

  test("are listed beside the plan and said, without changing its hash", async () => {
    const skipped = await compiled(entries);
    const none = await compiled();
    expect(skipped.lines.slice(1)).toStrictEqual([
      "first skipped",
      "second one",
    ]);
    expect(skipped.plan.capabilityPlugins.notConsulted).toStrictEqual(entries);
    expect(none.lines).toHaveLength(1);
    expect("notConsulted" in none.plan.capabilityPlugins).toBe(false);
    expect(skipped.plan.planHash).toBe(none.plan.planHash);
  });
});
