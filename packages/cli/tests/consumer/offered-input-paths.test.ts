import { afterEach, describe, expect, test } from "bun:test";
import path from "node:path";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * A call that spells a file as an absolute path inside the workspace gets back
 * next actions that name it relative to the workspace, through the built CLI,
 * so another checkout of the workspace does not refuse them for their paths.
 */

let workspace: ConsumerWorkspace | undefined;
let copy: ConsumerWorkspace | undefined;

afterEach(() => {
  copy?.cleanup();
  workspace?.cleanup();
  copy = undefined;
  workspace = undefined;
});

type Action = { operation: string; input: Json };
type Result = {
  status: string;
  data: (Json & { nextActions?: Action[] }) | null;
  nextActions: Action[];
  error?: { message: string };
};

function call(ws: ConsumerWorkspace, operation: string, input: Json): Result {
  return ws.json([operation], input) as Result;
}

/** The input of the next action a result offers for `operation`. */
function offered(result: Result, operation: string): Json {
  const action = [
    ...result.nextActions,
    ...(result.data?.nextActions ?? []),
  ].find((entry) => entry.operation === operation);
  expect(action, JSON.stringify(result)).toBeDefined();
  return (action as Action).input;
}

const WHY =
  "Launch week traffic needed a ceiling that organizers can plan around.";

function seeded(): ConsumerWorkspace {
  const ws = createConsumerWorkspace("kibi offered ");
  workspace = ws;
  ws.write(
    "src/invite.ts",
    "export function inviteCap(): number {\n  return 25;\n}\nexport function inviteFloor(): number {\n  return 1;\n}\n",
  );
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", "invite fixture");
  ws.sync();
  return ws;
}

function record(ws: ConsumerWorkspace, symbol: string): Result {
  return call(ws, "record", {
    statement: "The invitation daily cap must be 25 per inviting user.",
    why: WHY,
    saidBy: "agent",
    code: [{ file: path.join(ws.root, "src/invite.ts"), symbol }],
  });
}

describe("offered inputs name workspace files relative to the workspace", () => {
  test("the kb_supersede plan's next action names a planned document plainly", () => {
    const ws = seeded();
    const old = String(record(ws, "inviteCap").data?.id);
    const document = ".kb/facts/intake/FACT-invite-seen.md";
    const plan = call(ws, "supersede", {
      from: old,
      to: "REQ-invite-cap-50",
      statement: "The invitation daily cap must be 50 per inviting user.",
      why: "Organizers ran out of invitations every day of launch week, so the owners raised the cap.",
      origin: { kind: "agent", ref: "Team chat" },
      plannedFacts: [
        {
          type: "fact",
          id: "FACT-invite-seen",
          properties: {
            title: "Organizers ran out",
            status: "active",
            fact_kind: "observation",
          },
          document: {
            path: path.join(ws.root, document),
            body: "Organizers reported that they ran out of invitations.\n",
          },
        },
      ],
    });
    const next = offered(plan, "kb_supersede");
    expect((next.plannedFacts as Json[])[0]?.document).toMatchObject({
      path: document,
    });
    // A plan hash belongs to the store that made it, so another checkout
    // plans the same input again; its path must not be what stops it.
    copy = ws.copy();
    const { approvedPlanHash: _hash, ...preview } = next;
    const elsewhere = call(copy, "supersede", preview);
    expect(elsewhere.error?.message).toBeUndefined();
    expect(elsewhere.data?.status).toBe("ready");
    const applied = call(ws, "supersede", next);
    expect(applied.error?.message).toBeUndefined();
    expect(applied.data?.outcome).toBe("plan_applied");
  }, 300_000);

  test("the retries and follow-ups of kb_record and kb_upsert name the file plainly", () => {
    const ws = seeded();
    const file = "src/invite.ts";
    const refused = record(ws, "nothingByThisName");
    expect((offered(refused, "kb_record").code as Json[])[0]?.file).toBe(file);
    const id = String(record(ws, "inviteCap").data?.id);
    // Recorded already: what the second call adds is offered as an upsert.
    const again = offered(record(ws, "inviteFloor"), "kb_upsert");
    expect((again.implementedBy as Json[])[0]?.sourceFile).toBe(file);
    const upsert = call(ws, "upsert", {
      type: "req",
      id,
      properties: {},
      implementedBy: [
        { sourceFile: path.join(ws.root, file), symbol: "nothingByThisName" },
      ],
    });
    expect(
      (offered(upsert, "kb_upsert").implementedBy as Json[])[0]?.sourceFile,
    ).toBe(file);
    copy = ws.copy();
    const added = call(copy, "upsert", again);
    expect(added.error?.message).toBeUndefined();
  }, 300_000);

  test("a path outside the workspace stays as sent and stays refused", () => {
    const ws = seeded();
    const outside = path.join(
      path.dirname(ws.root),
      "kibi-outside",
      "REQ-x.md",
    );
    const refused = call(ws, "upsert", {
      type: "req",
      id: "REQ-x",
      nonsense: 1,
      properties: { title: "X", status: "open" },
      document: { path: outside, body: "The x must be 1.\n" },
    });
    const next = offered(refused, "kb_upsert");
    expect((next.document as Json).path).toBe(outside);
    const retried = call(ws, "upsert", next);
    expect(retried.status).toBe("error");
    expect(retried.error?.message).toContain("outside the workspace");
  }, 300_000);
});
