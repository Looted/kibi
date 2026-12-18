import { afterEach, describe, expect, spyOn, test } from "bun:test";
import * as knowledge from "@getkibi/agent-core/knowledge-index";
import * as entities from "../../../src/public/operations/discovery-entities.js";
import { executeQuery } from "../../../src/public/operations/discovery-executors.js";
import * as otherRules from "../../../src/public/operations/other-rules.js";

// biome-ignore lint/suspicious/noExplicitAny: fakes stand in for wide types
type Loose = any;
type Row = Record<string, unknown>;

const spies: { mockRestore: () => void }[] = [];
afterEach(() => {
  for (const spy of spies.splice(0)) spy.mockRestore();
});

// biome-ignore lint/suspicious/noExplicitAny: see Loose
function spy(module: any, name: string): Loose {
  const created = spyOn(module, name);
  spies.push(created);
  return created;
}

const CONTEXT = {
  workspaceRoot: "/ws",
  signal: new AbortController().signal,
  clock: () => new Date(0),
  prolog: { query: async () => ({ success: true, bindings: {} }) },
} as Loose;

const req = (id: string, extra: Row = {}): Row => ({
  id,
  type: "req",
  title: `Title ${id}`,
  status: "open",
  firmness: "firm",
  ...extra,
});

const OTHERS = {
  rules: [{ id: "REQ-9", statement: "Nine.", via: { kind: "same_file" } }],
  text: "Others.",
  nextAction: {
    operation: "ask_person",
    input: {},
    reason: "Ask.",
    required: false,
  },
};

/** Run kb_query over a canned page; `summaries` is what each id's record reads as. */
async function run(
  input: Row,
  page: Row[],
  summaries: Record<string, Row> = {},
  options: { others?: unknown } = {},
) {
  for (const earlier of spies.splice(0)) earlier.mockRestore();
  spy(entities, "queryEntitiesViaQuery").mockResolvedValue({
    entities: page,
    count: page.length,
  });
  const read = spy(knowledge, "readEntitySummary").mockImplementation(
    (_root: string, id: string) => ({
      id,
      ...(summaries[id] ?? summaries["*"] ?? {}),
    }),
  );
  const others = spy(otherRules, "otherRulesOf").mockReturnValue(
    options.others,
  );
  const result = await executeQuery(input as never, CONTEXT);
  return {
    read,
    others,
    text: result.content[0]?.text as string,
    data: result.structuredContent as Loose,
  };
}

const CONTRADICTED = {
  contradicted: {
    symbol: "expire",
    sourceFile: "src/k.ts",
    note: "wrong\n  way",
  },
};
const CONTRADICTION_REASON =
  "in doubt: the code was recorded as contradicting it (expire in src/k.ts: wrong way); not support for a change: ask the person which holds";
const CHANGED = {
  codeChanged: {
    anchor: "abc123",
    changes: [
      {
        commit: "c0ffee",
        subject: "Rework",
        notes: ["n1"],
        lines: ["x".repeat(90), "y"],
      },
      { commit: "d00d", subject: "Older", notes: [], lines: [] },
    ],
  },
};

describe("kb_query of a firm requirement in doubt", () => {
  test("an id lookup says the code was recorded as contradicting it", async () => {
    const result = await run({ id: "REQ-1" }, [req("REQ-1")], {
      "REQ-1": CONTRADICTED,
    });
    expect(result.read.mock.calls[0]).toEqual(["/ws", "REQ-1"]);
    expect(result.data.entities).toStrictEqual([
      { ...req("REQ-1"), doubt: CONTRADICTION_REASON },
    ]);
    expect(result.text).toBe(
      `Found 1 entities. Showing 1 (offset 0, limit 100): REQ-1 (Title REQ-1, status=open) REQ-1 is ${CONTRADICTION_REASON}. Pass includeBody: true to read its authored body.`,
    );
  });

  test("names a change in Git after the recorded one", async () => {
    const result = await run({ id: "REQ-1" }, [req("REQ-1")], {
      "REQ-1": CHANGED,
    });
    const reason = `in doubt: its code changed after the change it records (abc123): c0ffee Rework (changed: ${"x".repeat(80)}… | y) and 1 more; see n1; check the code and that change before relying on it; not support for a change: ask the person which holds`;
    expect(result.data.entities[0].doubt).toBe(reason);
    expect(result.text).toContain(` REQ-1 is ${reason}. Pass`);
  });

  test("a requirement not in doubt reads as before", async () => {
    const result = await run({ id: "REQ-1" }, [req("REQ-1")]);
    expect(result.data.entities).toStrictEqual([req("REQ-1")]);
    expect(Object.keys(result.data.entities[0])).not.toContain("doubt");
    expect(result.text).toBe(
      "Found 1 entities. Showing 1 (offset 0, limit 100): REQ-1 (Title REQ-1, status=open) Pass includeBody: true to read its authored body.",
    );
  });

  test("only a single firm requirement looked up by id is checked", async () => {
    const summaries = { "*": CONTRADICTED };
    const doubtful = async (input: Row, page: Row[]) =>
      (await run(input, page, summaries)).data.entities.some(
        (entity: Row) => entity.doubt !== undefined,
      );
    expect(await doubtful({ id: "REQ-1" }, [req("REQ-1")])).toBe(true);
    expect(await doubtful({}, [req("REQ-1")])).toBe(false);
    expect(await doubtful({ id: "" }, [req("REQ-1")])).toBe(false);
    expect(await doubtful({ id: "REQ-1" }, [req("REQ-1"), req("REQ-2")])).toBe(
      false,
    );
    expect(
      await doubtful({ id: "ADR-1" }, [req("ADR-1", { type: "adr" })]),
    ).toBe(false);
    expect(
      await doubtful({ id: "REQ-1" }, [req("REQ-1", { firmness: "default" })]),
    ).toBe(false);
    expect(await doubtful({ id: "REQ-1" }, [])).toBe(false);
    const read = await run({ id: "REQ-1" }, [
      req("REQ-1", { firmness: "default" }),
    ]);
    expect(
      read.read.mock.calls.filter((call: Loose[]) => call.length === 2),
    ).toEqual([]);
  });

  test("an empty id lists summary rows and looks no requirement up", async () => {
    const result = await run({ id: "" }, [req("REQ-1", { body: "dropped" })], {
      "*": CONTRADICTED,
    });
    expect(Object.keys(result.data.entities[0])).not.toContain("body");
    expect(result.read).not.toHaveBeenCalled();
  });

  test("a requirement without authored firmness reads as firm", async () => {
    const result = await run(
      { id: "REQ-1" },
      [{ id: "REQ-1", type: "req", title: "T", status: "open" }],
      { "REQ-1": CONTRADICTED },
    );
    expect(result.data.entities[0].firmness).toBe("firm");
    expect(result.data.entities[0].doubt).toBe(CONTRADICTION_REASON);
  });
});

describe("kb_query of a requirement that replaces others", () => {
  const EARLIER = [{ id: "REQ-old", reason: "Because." }];
  const RESTED = [
    { from: "REQ-old", items: ["the clock is exact"] },
    { from: "REQ-older", items: ["the clock is local"] },
  ];

  test("shows what a closed requirement rested on and why it was written", async () => {
    const result = await run({ id: "REQ-1" }, [req("REQ-1")], {
      "REQ-1": { earlierReasons: EARLIER, stillRestedOn: RESTED },
    });
    expect(result.read.mock.calls).toContainEqual([
      "/ws",
      "REQ-1",
      { doubt: false },
    ]);
    expect(result.data.entities).toStrictEqual([
      {
        ...req("REQ-1"),
        stillRestedOn: RESTED,
        earlierReasons: EARLIER,
      },
    ]);
    expect(result.text).toContain(
      ' REQ-1: still rested on by REQ-old (closed): "the clock is exact"; still rested on by REQ-older (closed): "the clock is local". REQ-1: earlier reasons: REQ-old (superseded): "Because.". Pass',
    );
  });

  test("a requirement with only earlier reasons carries just those", async () => {
    const result = await run({ id: "REQ-1" }, [req("REQ-1")], {
      "REQ-1": { earlierReasons: EARLIER },
    });
    expect(result.data.entities[0]).toStrictEqual({
      ...req("REQ-1"),
      earlierReasons: EARLIER,
    });
    expect(Object.keys(result.data.entities[0])).not.toContain("stillRestedOn");
    expect(result.text).toBe(
      'Found 1 entities. Showing 1 (offset 0, limit 100): REQ-1 (Title REQ-1, status=open) REQ-1: earlier reasons: REQ-old (superseded): "Because.". Pass includeBody: true to read its authored body.',
    );
  });

  test("a requirement that replaces nothing adds nothing", async () => {
    const result = await run({ id: "REQ-1" }, [req("REQ-1")], {
      "REQ-1": { stillRestedOn: RESTED },
    });
    expect(result.data.entities).toStrictEqual([req("REQ-1")]);
    expect(result.text).not.toContain("rested");
  });

  test("a list page reads the record only when it is full and short", async () => {
    const summaries = { "REQ-1": { earlierReasons: EARLIER } };
    const summary = await run({}, [req("REQ-1")], summaries);
    expect(summary.read).not.toHaveBeenCalled();
    const full = await run(
      { fields: "full" },
      [req("REQ-1"), req("ADR-1", { type: "adr" })],
      summaries,
    );
    expect(full.read.mock.calls).toEqual([["/ws", "REQ-1", { doubt: false }]]);
    expect(full.data.entities[0].earlierReasons).toEqual(EARLIER);
    expect(full.data.entities[1]).toStrictEqual(req("ADR-1", { type: "adr" }));
    const five = Array.from({ length: 5 }, (_, index) => req(`REQ-${index}`));
    expect((await run({ fields: "full" }, five)).read).toHaveBeenCalledTimes(5);
    const six = Array.from({ length: 6 }, (_, index) => req(`REQ-${index}`));
    expect((await run({ fields: "full" }, six)).read).not.toHaveBeenCalled();
    const mixed = [
      ...five,
      ...Array.from({ length: 3 }, (_, index) =>
        req(`ADR-${index}`, { type: "adr" }),
      ),
    ];
    expect((await run({ fields: "full" }, mixed)).read).toHaveBeenCalledTimes(
      5,
    );
  });
});

describe("kb_query lists the other rules on the code path of firm requirements", () => {
  test("a page of firm requirements adds them to the text and the data", async () => {
    const result = await run(
      { id: "REQ-1" },
      [req("REQ-1")],
      {},
      { others: OTHERS },
    );
    expect(result.others.mock.calls).toEqual([["/ws", ["REQ-1"]]]);
    expect(result.text).toBe(
      "Found 1 entities. Showing 1 (offset 0, limit 100): REQ-1 (Title REQ-1, status=open) Pass includeBody: true to read its authored body.\nOthers.",
    );
    expect(result.data.otherRules).toStrictEqual(OTHERS.rules);
    expect(result.data.nextActions).toStrictEqual([OTHERS.nextAction]);
  });

  test("only current firm requirements, one to five of them, are listed", async () => {
    const asked = async (page: Row[]) =>
      (await run({}, page, {}, { others: OTHERS })).others.mock.calls;
    expect(await asked([req("REQ-1"), req("ADR-1", { type: "adr" })])).toEqual([
      ["/ws", ["REQ-1"]],
    ]);
    expect(await asked([req("REQ-1", { status: "superseded" })])).toEqual([]);
    expect(await asked([req("REQ-1", { firmness: "default" })])).toEqual([]);
    expect(await asked([req("ADR-1", { type: "adr" })])).toEqual([]);
    expect(
      await asked([{ id: "REQ-1", type: "req", firmness: "firm" }]),
    ).toEqual([["/ws", ["REQ-1"]]]);
    expect(await asked([{ type: "req", firmness: "firm" }])).toEqual([
      ["/ws", [""]],
    ]);
    const five = Array.from({ length: 5 }, (_, index) => req(`REQ-${index}`));
    expect((await asked(five))[0][1]).toEqual(five.map((entity) => entity.id));
    expect(await asked([...five, req("REQ-5")])).toEqual([]);
    expect(await asked([])).toEqual([]);
    const without = await run({}, [req("REQ-1")]);
    expect(Object.keys(without.data)).toEqual(["entities", "count"]);
  });
});

describe("kb_query includeBody", () => {
  test("an id lookup offers the body unless it was asked for or nothing matched", async () => {
    const offered = (await run({ id: "REQ-1" }, [req("REQ-1")])).text;
    expect(offered).toEndWith(
      " Pass includeBody: true to read its authored body.",
    );
    const listed = (await run({}, [req("REQ-1")])).text;
    expect(listed).not.toContain("includeBody");
    const blank = (await run({ id: "" }, [req("REQ-1")])).text;
    expect(blank).not.toContain("includeBody");
    const none = (await run({ id: "REQ-1" }, [])).text;
    expect(none).toBe("No entities found.");
    const asked = await run({ id: "REQ-1", includeBody: true }, [req("REQ-1")]);
    expect(asked.text).not.toContain("Pass includeBody");
  });
});
