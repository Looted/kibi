import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { deriveTestPlanCommand } from "../../src/commands/derive-test-plan.js";
import type {
  OperationContext,
  OperationRuntime,
  PrologPort,
} from "../../src/public/operations/runtime-types.js";
import { executeDeriveTestPlan } from "../../src/public/operations/specs/test-plan.js";
import { obligation, report } from "./test-plan-fixtures.js";

/** Answers each typed RPC call; a method without an answer fails. */
function engine(
  answers: Record<string, (params: Record<string, unknown>) => unknown>,
): { prolog: PrologPort; calls: [string, Record<string, unknown>][] } {
  const calls: [string, Record<string, unknown>][] = [];
  const rpc = async (method: string, params: Record<string, unknown>) => {
    calls.push([method, params]);
    const answer = answers[method];
    return answer === undefined
      ? {
          ok: false,
          error: { code: "internal_error", message: "boom", details: {} },
        }
      : { ok: true, result: answer(params) };
  };
  return { prolog: { rpc } as unknown as PrologPort, calls };
}

const entity =
  (type: string, props: Record<string, unknown> = {}) =>
  () => ({
    found: true,
    entity: { id: "REQ-a", type, props },
  });

const answers = {
  get_entity: entity("req", { title: "A", status: "open" }),
  derive_obligations: () => report([obligation("OBL-000000000001")]),
  list_relationships: () => ({ relationships: [], hasMore: false }),
  list_entities: () => ({ entities: [] }),
};

const context = (prolog?: PrologPort) =>
  ({ prolog }) as unknown as OperationContext;

const run = (prolog: PrologPort, entityId = "REQ-a") =>
  executeDeriveTestPlan({ entityId }, context(prolog));

describe("executeDeriveTestPlan", () => {
  test("pages the links and fetches their symbols in one batch", async () => {
    const { prolog, calls } = engine({
      ...answers,
      get_entity: entity("adr"),
      list_relationships: (params) => ({
        relationships: [
          { type: "constrained_by", from: `SYM-${params.offset}`, to: "ADR-a" },
        ],
        hasMore: params.offset === 0,
      }),
      list_entities: (params) => ({
        entities: (params.ids as string[]).map((id) => ({
          id,
          type: "symbol",
          props: id === "SYM-0" ? { title: "zero", source: "src/a.ts" } : {},
        })),
      }),
    });

    const plan = (await run(prolog)).structuredContent;

    expect(plan?.forbiddenMockSymbols).toEqual([
      {
        symbolId: "SYM-0",
        name: "zero",
        sourceFile: "src/a.ts",
        relationship: "constrained_by",
      },
      {
        symbolId: "SYM-5000",
        name: "SYM-5000",
        sourceFile: "",
        relationship: "constrained_by",
      },
    ]);
    expect(calls.filter(([m]) => m === "list_entities")).toHaveLength(1);
  });

  test("says where the next page starts", async () => {
    const { prolog } = engine({
      ...answers,
      derive_obligations: () => ({
        ...report([obligation("OBL-000000000001")]),
        hasMore: true,
      }),
    });

    const result = await run(prolog);

    expect(result.content[0]?.text).toContain("offset 1");
  });

  test.each([
    "get_entity",
    "derive_obligations",
    "list_relationships",
  ] as const)("reports a failed %s call as an error", async (method) => {
    const { [method]: _failing, ...rest } = answers;

    await expect(run(engine(rest).prolog)).rejects.toThrow(
      `Engine call ${method} failed (internal_error): boom`,
    );
  });

  test("never drops a linked symbol it cannot read", async () => {
    const { prolog } = engine({
      ...answers,
      list_relationships: () => ({
        relationships: [{ type: "implements", from: "SYM-gone", to: "REQ-a" }],
        hasMore: false,
      }),
    });

    await expect(run(prolog)).rejects.toThrow("SYM-gone has a implements link");
  });

  test("refuses an entity it cannot plan tests for", async () => {
    const missing = engine({
      ...answers,
      get_entity: () => ({ found: false, entity: null }),
    });
    await expect(run(missing.prolog)).rejects.toThrow(
      "Entity not found: REQ-a",
    );
    const fact = engine({ ...answers, get_entity: entity("fact") });
    await expect(run(fact.prolog)).rejects.toThrow(
      "A test plan is derived for a req or an adr; REQ-a is a fact",
    );
    expect(missing.calls.map(([method]) => method)).toEqual(["get_entity"]);
    expect(fact.calls.map(([method]) => method)).toEqual(["get_entity"]);
  });

  test("needs an engine that answers typed calls", async () => {
    await expect(run({} as PrologPort)).rejects.toThrow("typed engine calls");
    await expect(
      executeDeriveTestPlan({ entityId: "REQ-a" }, context()),
    ).rejects.toThrow("requires a Prolog runtime");
  });
});

describe("deriveTestPlanCommand", () => {
  const log = spyOn(console, "log").mockImplementation(() => {});
  const error = spyOn(console, "error").mockImplementation(() => {});
  afterEach(() => {
    log.mockClear();
    error.mockClear();
  });

  const runtime = (prolog: PrologPort): OperationRuntime => ({
    open: async () => context(prolog),
    afterSuccess: async () => {},
    close: async () => {},
  });
  const printed = () => log.mock.calls.map((call) => String(call[0]));

  test("prints a summary with the next offset", async () => {
    const { prolog } = engine({
      ...answers,
      derive_obligations: () => ({
        ...report([obligation("OBL-000000000001")]),
        hasMore: true,
      }),
    });

    const exit = await deriveTestPlanCommand("REQ-a", {}, runtime(prolog));

    expect(exit.exitCode).toBe(0);
    expect(printed().join("\n")).toContain("1 uncovered");
    expect(printed().at(-1)).toBe("More obligations: --offset 1");
  });

  test("prints the plan as JSON", async () => {
    await deriveTestPlanCommand(
      "REQ-a",
      { json: true, lang: "Python" },
      runtime(engine(answers).prolog),
    );

    expect(JSON.parse(printed()[0] as string).template.framework).toBe(
      "pytest",
    );
  });

  test("names the flag it refuses", async () => {
    const exit = await deriveTestPlanCommand(
      "REQ-a",
      { limit: "0", offset: "x" },
      runtime(engine(answers).prolog),
    );

    expect(exit.exitCode).toBe(2);
    expect(error.mock.calls.join("\n")).toContain("/limit");
    expect(error.mock.calls.join("\n")).toContain("/offset");
  });
});
