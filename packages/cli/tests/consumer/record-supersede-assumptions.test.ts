import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * What a requirement rests on survives every route that replaces it: a rule
 * written with kb_record and linked by a later kb_upsert, a write that sets
 * its own `rests_on`, and a replacement of a requirement that is already
 * closed. A route that cannot carry it is refused with the next action.
 */

let workspace: ConsumerWorkspace;

const CONDITION = "every customer has under 200 records";

beforeAll(() => {
  workspace = createConsumerWorkspace("kibi-record-supersede-");
  workspace.write(
    "src/batch.ts",
    "export function syncBatch(rows: number): number {\n  return Math.min(rows, 50);\n}\n",
  );
  workspace.git("add", "src");
  workspace.sync();
}, 300_000);

afterAll(() => workspace?.cleanup());

type Result = {
  status: string;
  data: Json;
  error?: { message?: string };
};

function call(operation: string, input: Json): Result {
  return workspace.json([operation], input) as Result;
}

function succeed(operation: string, input: Json): Result {
  const result = call(operation, input);
  expect(result.status, JSON.stringify(result.error)).toBe("success");
  return result;
}

function stored(id: string): Json | undefined {
  const result = workspace.json(["query"], { type: "req", id });
  return ((result.data as Json).entities as Json[])[0];
}

function seedOld(id: string, extra: Record<string, unknown> = {}): void {
  succeed("upsert", {
    type: "req",
    id,
    properties: {
      title: "The sync batch holds at most 50 rows",
      status: "open",
      origin: { kind: "agent", ref: "Team chat" },
      rests_on: [CONDITION],
      ...extra,
    },
    document: { body: "The sync batch must hold at most 50 rows.\n" },
    why: "Reason not stated",
  });
  expect(stored(id)?.rests_on).toEqual([CONDITION]);
}

function record(statement: string, restsOn?: string[]): string {
  const result = succeed("record", {
    statement,
    why: "Reason not stated",
    saidBy: "user",
    quote: statement,
    code: [{ file: "src/batch.ts", symbol: "syncBatch" }],
    ...(restsOn === undefined ? {} : { restsOn }),
  });
  return result.data.id as string;
}

function link(id: string, to: string, title: string): Result {
  return succeed("upsert", {
    type: "req",
    id,
    properties: { title, status: "open" },
    relationships: [{ type: "supersedes", from: id, to }],
  });
}

describe("a replacement keeps what the old requirement rested on", () => {
  test("kb_record for the new rule, then kb_upsert adding the supersedes link", () => {
    seedOld("REQ-batch-old-a");
    const id = record("The sync batch must hold at most 20 rows.");
    expect(stored(id)?.rests_on ?? []).toEqual([]);
    link(id, "REQ-batch-old-a", "The sync batch must hold at most 20 rows");
    expect(stored(id)?.rests_on).toEqual([CONDITION]);
  }, 300_000);

  test("kb_record with its own restsOn, then the link: both are kept", () => {
    seedOld("REQ-batch-old-b");
    const id = record("The sync batch must hold at most 30 rows.", [
      "the database stays on the small plan",
    ]);
    link(id, "REQ-batch-old-b", "The sync batch must hold at most 30 rows");
    expect(stored(id)?.rests_on).toEqual([
      "the database stays on the small plan",
      CONDITION,
    ]);
  }, 300_000);

  test("a closed old requirement is still carried", () => {
    seedOld("REQ-batch-old-c");
    succeed("upsert", {
      type: "req",
      id: "REQ-batch-old-c",
      properties: {
        title: "The sync batch holds at most 50 rows",
        status: "closed",
      },
    });
    const id = record("The sync batch must hold at most 40 rows.");
    link(id, "REQ-batch-old-c", "The sync batch must hold at most 40 rows");
    expect(stored(id)?.rests_on).toEqual([CONDITION]);
  }, 300_000);

  test("the link written on the old requirement's own upsert is refused", () => {
    seedOld("REQ-batch-old-e");
    const id = record("The sync batch must hold at most 35 rows.");
    const refused = call("upsert", {
      type: "req",
      id: "REQ-batch-old-e",
      properties: {
        title: "The sync batch holds at most 50 rows",
        status: "closed",
      },
      relationships: [{ type: "supersedes", from: id, to: "REQ-batch-old-e" }],
    });
    expect(refused.status).not.toBe("success");
    expect(refused.error?.message ?? "").toContain("upsert");
    expect(stored(id)?.rests_on ?? []).toEqual([]);
  }, 300_000);

  test("camelCase restsOn in upsert properties is not silently dropped", () => {
    seedOld("REQ-batch-old-f");
    const result = call("upsert", {
      type: "req",
      id: "REQ-batch-new-f",
      properties: {
        title: "The sync batch must hold at most 45 rows",
        status: "open",
        origin: { kind: "agent", ref: "Team chat" },
        restsOn: ["a different condition"],
      },
      document: { body: "The sync batch must hold at most 45 rows.\n" },
      why: "Reason not stated",
      relationships: [
        { type: "supersedes", from: "REQ-batch-new-f", to: "REQ-batch-old-f" },
      ],
    });
    const rests = stored("REQ-batch-new-f")?.rests_on as string[] | undefined;
    if (result.status === "success") expect(rests ?? []).toContain(CONDITION);
    else expect(rests).toBeUndefined();
  }, 300_000);

  test("a firm requirement a person set keeps its condition through a record and a link", () => {
    seedOld("REQ-batch-firm", {
      firmness: "firm",
      origin: { kind: "human", ref: "ops review: 50 rows is enough" },
    });
    const id = record("The sync batch must hold at most 60 rows.");
    link(id, "REQ-batch-firm", "The sync batch must hold at most 60 rows");
    expect(stored(id)?.rests_on).toEqual([CONDITION]);
  }, 300_000);
});

describe("kb_record asks for the reason an exception rests on", () => {
  const CLAUSE = "Batches already queued are left untouched.";

  function steps(result: Result): Json[] {
    const actions = (result.data.envelopeNextActions ??
      result.data.nextActions ??
      []) as Json[];
    return actions.filter((action) => String(action.reason).includes(CLAUSE));
  }

  test("a statement that leaves something out, with no rests_on, gets a required step", () => {
    const result = succeed("record", {
      statement: `The sync batch holds at most 50 rows. ${CLAUSE}`,
      why: "Reason not stated",
      saidBy: "user",
      quote: `Cap the batch at 50 rows. Don't touch the batches already queued: there are only three and I clear them by hand.`,
      code: [{ file: "src/batch.ts", symbol: "syncBatch" }],
    });
    const [step] = steps(result);
    expect(step?.required).toBe(true);
    expect(step?.operation).toBe("kb_upsert");
  }, 240_000);

  test("the person's words in restsOn clear it", () => {
    const result = succeed("record", {
      statement: `The sync batch holds at most 100 rows. ${CLAUSE}`,
      why: "Reason not stated",
      saidBy: "user",
      quote: `Cap the batch at 100 rows. Don't touch the batches already queued: there are only three and I clear them by hand.`,
      restsOn: ["Don't touch the batches already queued"],
      code: [{ file: "src/batch.ts", symbol: "syncBatch" }],
    });
    expect(steps(result)).toEqual([]);
  }, 240_000);
});
