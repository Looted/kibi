import { afterEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * kibi supersede through the built CLI. A requirement with a symbol, a
 * scenario, a proved test and a tagged spec file is replaced in two calls:
 * the first returns a plan and writes nothing; the second applies it. Nothing
 * current points at the old requirement afterwards, the test's receipts are
 * untouched, and the source files are never edited.
 */

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

const NEW = "REQ-invite-cap-50";
const TEST = "TEST-invite-cap";
const SCEN = "SCEN-invite-cap";
const INTEGRATION = "invite-proof";
const TEST_DOC = `.kb/tests/${TEST}.md`;

const PROOF_COMMAND = `import { writeFileSync } from "node:fs";
const selected = JSON.parse(process.env.KIBI_PROOF_TEST_IDS ?? "[]");
const tests = selected.map((testId) => ({
  test_id: testId,
  outcome: "passed",
  steps: [{ step_index: 1, command: ["node", "scripts/invite-proof.mjs", testId], outcome: "passed", exit_code: 0 }],
}));
const reportPath = process.env.KIBI_PROOF_TEST_REPORT;
if (reportPath) writeFileSync(reportPath, JSON.stringify({ version: "kibi.proof-test-report.v1", tests }));
process.exit(0);
`;

type Result = {
  status: string;
  data: Json;
  error?: { message?: string; code?: string };
};

function call(ws: ConsumerWorkspace, operation: string, input: Json): Result {
  return ws.json([operation], input) as Result;
}

function succeed(ws: ConsumerWorkspace, operation: string, input: Json) {
  const result = call(ws, operation, input);
  expect(result.status, JSON.stringify(result.error ?? result.data)).toBe(
    "success",
  );
  return result;
}

function digest(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

/** Every authored file under .kb and src, with its hash. */
function snapshot(ws: ConsumerWorkspace): Record<string, string> {
  const rows: Record<string, string> = {};
  const walk = (directory: string): void => {
    for (const name of readdirSync(path.join(ws.root, directory)).sort()) {
      const relative = `${directory}/${name}`;
      if (name === "recovery" || name === "cache") continue;
      if (statSync(path.join(ws.root, relative)).isDirectory()) walk(relative);
      else rows[relative] = digest(ws.read(relative));
    }
  };
  for (const top of [
    ".kb/requirements",
    ".kb/relationships",
    ".kb/tests",
    ".kb/scenarios",
    "src",
  ])
    if (existsSync(path.join(ws.root, top))) walk(top);
  rows[".kb/symbols.yaml"] = digest(ws.read(".kb/symbols.yaml"));
  return rows;
}

function seed(ws: ConsumerWorkspace): void {
  ws.write(
    "src/invite.ts",
    "export function inviteCap(): number {\n  return 25;\n}\n",
  );
  ws.write(
    ".kb/proof/integrations.json",
    `${JSON.stringify(
      {
        version: "kibi.proof-integration.v1",
        integrations: [
          {
            id: INTEGRATION,
            producer: "command",
            command: ["node", "scripts/invite-proof.mjs"],
            targets: ["default"],
          },
        ],
      },
      null,
      2,
    )}\n`,
  );
  ws.write("scripts/invite-proof.mjs", PROOF_COMMAND);
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", "invite fixture");
  ws.sync();
  succeed(ws, "upsert", {
    type: "test",
    id: TEST,
    properties: {
      title: "The invitation cap holds",
      status: "passing",
      verification_scope: "end_to_end",
      verification_perspective: "consumer",
      proof_contract: {
        version: "kibi.proof-contract.v1",
        integration: INTEGRATION,
        required_proofs: [
          { symbol_id: "SYM-invite-cap-proof", target: "default" },
        ],
        success_policy: "all_required_first_attempt",
      },
    },
    document: {
      body: "Runs the invitation cap check end to end and records a receipt for it.\n",
    },
  });
  succeed(ws, "record", {
    statement: "The invitation daily cap must be 25 per inviting user.",
    why: "Launch week traffic needed a ceiling that organizers can plan around.",
    saidBy: "user",
    quote: "cap the daily invites at 25 per inviting user",
    code: [{ file: "src/invite.ts", symbol: "inviteCap" }],
    test: TEST,
  });
}

function oldId(ws: ConsumerWorkspace): string {
  const rows = (
    ws.json(["query"], { type: "req" }).data as { entities: Json[] }
  ).entities;
  const found = rows.find((row) =>
    /invitation daily cap/i.test(String(row.title)),
  );
  return String(found?.id);
}

describe("kibi supersede", () => {
  test("replaces a requirement in two calls and leaves nothing pointing at the old one", () => {
    const ws = createConsumerWorkspace("kibi-supersede-");
    workspace = ws;
    seed(ws);
    const old = oldId(ws);
    expect(old).toMatch(/^REQ-/);
    succeed(ws, "upsert", {
      type: "scenario",
      id: SCEN,
      properties: {
        title: "Organizers hit the invitation cap",
        status: "active",
        priority: "must",
        expects: "success",
      },
      relationships: [{ type: "verified_by", from: SCEN, to: TEST }],
      document: {
        body: "Given an organizer who sent 25 invitations today, when they send another, the cap refuses it.\n",
      },
    });
    succeed(ws, "upsert", {
      type: "req",
      id: old,
      properties: {},
      relationships: [{ type: "specified_by", from: old, to: SCEN }],
    });
    succeed(ws, "upsert", {
      type: "test",
      id: TEST,
      properties: {},
      relationships: [{ type: "validates", from: TEST, to: old }],
    });
    ws.write(
      "src/invite.spec.ts",
      `// ${old}: organizers get at most 25 invitations a day.\nimport { inviteCap } from "./invite";\nexport const holds = inviteCap() === 25;\n`,
    );
    ws.sync();
    const proved = ws.kibi(["prove", "--requirement", old]);
    expect(proved.status, proved.stderr).toBe(0);
    const receiptsBefore = (
      ws.json(["query"], { type: "test", id: TEST }).data as {
        entities: Array<{ proof_receipts?: Json[] }>;
      }
    ).entities[0]?.proof_receipts;
    expect(receiptsBefore?.length ?? 0).toBeGreaterThan(0);
    ws.git("add", "-A");
    ws.git("commit", "-q", "-m", "record invite cap");

    const input: Json = {
      from: old,
      to: NEW,
      statement: "The invitation daily cap must be 50 per inviting user.",
      why: "Organizers hit 25 during launch week, and the person asked to raise the cap to 50 per inviting user.",
      origin: {
        kind: "human",
        ref: "raise the daily invite cap to 50, launch week showed 25 is too low",
      },
    };

    // First call: a plan, and nothing written.
    const before = snapshot(ws);
    const planned = succeed(ws, "supersede", input);
    expect(planned.data.outcome).toBe("plan_returned");
    expect(planned.data.written).toBe(false);
    expect(snapshot(ws)).toEqual(before);
    const plan = planned.data.plan as Json;
    const report = plan.supersede as Json;
    expect(
      planned.data.diagnostics,
      JSON.stringify(planned.data.diagnostics),
    ).toEqual([]);
    expect(planned.data.status).toBe("ready");
    const moved = (report.movedLinks as Json[]).map(
      (link) => `${link.type}:${link.from}->${link.to}`,
    );
    expect(
      moved.some(
        (row) => row.startsWith("implements:") && row.endsWith(`->${old}`),
      ),
    ).toBe(true);
    expect(moved).toContain(`specified_by:${old}->${SCEN}`);
    expect(moved).toContain(`validates:${TEST}->${old}`);
    // The tagged spec line is listed with its file and line, never edited.
    expect(report.sourceTags).toEqual([
      expect.objectContaining({ path: "src/invite.spec.ts", line: 1 }),
    ]);
    expect(report.testsToReprove).toEqual([
      expect.objectContaining({ testId: TEST }),
    ]);

    // A stale or different hash writes nothing.
    const stale = call(ws, "supersede", {
      ...input,
      approvedPlanHash: "0".repeat(64),
    });
    expect(stale.status).toBe("error");
    expect(stale.error?.code).toBe("SUPERSEDE_PLAN_HASH_MISMATCH");
    expect(snapshot(ws)).toEqual(before);

    // Second call: the plan applies.
    const applied = succeed(ws, "supersede", {
      ...input,
      approvedPlanHash: planned.data.planHash,
    });
    expect(applied.data.outcome).toBe("plan_applied");
    // The new requirement explains why it replaced the old one, as `kibi
    // check` requires, and the moved symbol is still compiled from the symbol
    // manifest, not left as a transport write: both hold right after the apply,
    // before any sync of this test.
    const explained = ws.kibi([
      "check",
      "--rules",
      "supersedes-reason-missing",
    ]);
    expect(explained.status, explained.stdout + explained.stderr).toBe(0);
    expect(ws.read(`.kb/requirements/${NEW}.md`)).toMatch(
      /## Why this changed\n\nOrganizers hit 25/,
    );
    const placed = (
      ws.json(["query"], { type: "symbol" }).data as { entities: Json[] }
    ).entities;
    expect(placed.length).toBeGreaterThan(0);
    for (const entity of placed) expect(entity.source).toBe(".kb/symbols.yaml");
    ws.sync();

    // Nothing current points at the old requirement: read the edges of every
    // entity that linked to it, and of the old and new requirements.
    const symbol = moved
      .find((row) => row.startsWith("implements:"))
      ?.slice("implements:".length)
      .split("->")[0] as string;
    const edgesFrom = (seed: string): string[] =>
      (
        (
          ws.json(["graph"], { seedIds: [seed] }) as {
            data?: { edges?: Json[] };
          }
        ).data?.edges ?? []
      ).map((edge) => `${edge.type}:${edge.from}->${edge.to}`);
    const everything = [
      ...new Set([old, NEW, TEST, SCEN, symbol].flatMap(edgesFrom)),
    ];
    expect(
      everything.filter(
        (row) => row.endsWith(`->${old}`) && !row.startsWith("supersedes:"),
      ),
    ).toEqual([]);
    expect(everything).toContain(`supersedes:${NEW}->${old}`);
    expect(everything).toContain(`specified_by:${NEW}->${SCEN}`);
    expect(everything).toContain(`verified_by:${NEW}->${TEST}`);
    expect(everything).toContain(`validates:${TEST}->${NEW}`);
    expect(everything).toContain(`implements:${symbol}->${NEW}`);
    // The old requirement is closed; the files no longer name it as a target.
    const oldEntity = (
      ws.json(["query"], { type: "req", id: old }).data as { entities: Json[] }
    ).entities[0];
    expect(oldEntity?.status).toBe("closed");
    expect(ws.read(".kb/symbols.yaml")).not.toMatch(
      new RegExp(`target: ${old}\\b`),
    );
    // The receipts are history: byte-identical, never rewritten.
    const receiptsAfter = (
      ws.json(["query"], { type: "test", id: TEST }).data as {
        entities: Array<{ proof_receipts?: Json[] }>;
      }
    ).entities[0]?.proof_receipts;
    expect(receiptsAfter).toEqual(receiptsBefore);
    // Source files are never edited.
    expect(ws.read("src/invite.spec.ts")).toContain(old);
    expect(ws.git("status", "--porcelain", "src")).toBe("");
  }, 600_000);

  test("refuses what no plan can honour, blocks on a link it cannot place, and keeps the links it is told to", () => {
    const ws = createConsumerWorkspace("kibi-supersede-refuse-");
    workspace = ws;
    ws.write(
      "src/invite.ts",
      "export function inviteCap(): number {\n  return 25;\n}\n",
    );
    ws.git("add", "-A");
    ws.git("commit", "-q", "-m", "invite fixture");
    ws.sync();
    const recorded = succeed(ws, "record", {
      statement: "The invitation daily cap must be 25 per inviting user.",
      why: "Launch week traffic needed a ceiling that organizers can plan around.",
      saidBy: "user",
      quote: "cap the daily invites at 25 per inviting user",
      code: [{ file: "src/invite.ts", symbol: "inviteCap" }],
    });
    const old = recorded.data.id as string;
    succeed(ws, "upsert", {
      type: "req",
      id: "REQ-invite-digest",
      properties: {
        title: "A digest lists the invitations an organizer sent",
        status: "open",
        origin: { kind: "agent", ref: "Team chat" },
      },
      document: {
        body: "The invitation digest must list every invitation an organizer sent today.\n",
      },
      why: "Organizers asked to see what they sent.",
      relationships: [
        { type: "depends_on", from: "REQ-invite-digest", to: old },
      ],
    });
    ws.sync();
    const input: Json = {
      from: old,
      to: NEW,
      statement: "The invitation daily cap must be 50 per inviting user.",
      why: "Organizers hit 25 during launch week, and the person asked to raise the cap to 50 per inviting user.",
      origin: { kind: "human", ref: "raise the daily invite cap to 50" },
    };
    const before = snapshot(ws);
    const refusal = (changes: Json): Result => {
      const result = call(ws, "supersede", { ...input, ...changes });
      expect(result.status).toBe("error");
      expect(snapshot(ws)).toEqual(before);
      return result;
    };

    // A firm rule needs the person's words.
    expect(
      refusal({ origin: { kind: "agent" } }).error?.message ?? "",
    ).toContain("needs the person's words");
    // Sending firmness "default" does not lower a firm rule without them.
    expect(
      refusal({ origin: { kind: "agent" }, firmness: "default" }).error
        ?.message ?? "",
    ).toContain("needs the person's words");
    // The new id must be free; the old requirement must exist and be current.
    expect(refusal({ to: "REQ-invite-digest" }).error?.message ?? "").toContain(
      "already exists",
    );
    expect(
      refusal({ from: "REQ-never-recorded" }).error?.message ?? "",
    ).toContain("not a requirement in this KB");
    // dryRun and a hash are different calls.
    expect(
      refusal({ dryRun: true, approvedPlanHash: "a".repeat(64) }).error?.code,
    ).toBe("SUPERSEDE_DRY_RUN_WITH_HASH");

    // A link kb_supersede cannot place blocks the plan, and a blocked plan
    // does not apply even with its own hash.
    const blocked = succeed(ws, "supersede", input);
    expect(blocked.data.status).toBe("blocked");
    expect(JSON.stringify(blocked.data.diagnostics)).toContain(
      `depends_on REQ-invite-digest -> ${old}`,
    );
    const forced = call(ws, "supersede", {
      ...input,
      approvedPlanHash: blocked.data.planHash,
    });
    expect(forced.error?.code).toBe("SUPERSEDE_PLAN_BLOCKED");
    expect(snapshot(ws)).toEqual(before);

    // Named in keep, the link stays where it is and the plan applies.
    const keepInput = {
      ...input,
      keep: [{ type: "depends_on", from: "REQ-invite-digest", to: old }],
    };
    const ready = succeed(ws, "supersede", keepInput);
    expect(ready.data.status).toBe("ready");
    expect(
      (ready.data.plan as { supersede: { keptLinks: Json[] } }).supersede
        .keptLinks,
    ).toEqual([{ type: "depends_on", from: "REQ-invite-digest", to: old }]);

    // The workspace changing after the plan was returned invalidates its hash.
    ws.write(
      "src/invite.ts",
      "export function inviteCap(): number {\n  return 26;\n}\n",
    );
    const changed = snapshot(ws);
    const stale = call(ws, "supersede", {
      ...keepInput,
      approvedPlanHash: ready.data.planHash,
    });
    expect(stale.error?.code).toBe("SUPERSEDE_PLAN_HASH_MISMATCH");
    expect(snapshot(ws)).toEqual(changed);
    ws.write(
      "src/invite.ts",
      "export function inviteCap(): number {\n  return 25;\n}\n",
    );

    succeed(ws, "supersede", {
      ...keepInput,
      approvedPlanHash: ready.data.planHash,
    });
    ws.sync();
    const digestEdges =
      (
        ws.json(["graph"], { seedIds: ["REQ-invite-digest"] }) as {
          data?: { edges?: Json[] };
        }
      ).data?.edges ?? [];
    expect(
      digestEdges.map((edge) => `${edge.type}:${edge.from}->${edge.to}`),
    ).toContain(`depends_on:REQ-invite-digest->${old}`);
    // A requirement that is already superseded cannot be superseded again.
    expect(
      call(ws, "supersede", { ...input, to: "REQ-invite-cap-75" }).error
        ?.message ?? "",
    ).toMatch(/already (closed|superseded)/);
  }, 600_000);

  test("leaves the old reason out when the person's words that end it are quoted", () => {
    const ws = createConsumerWorkspace("kibi-supersede-drops-");
    workspace = ws;
    ws.write(
      "src/invite.ts",
      "export function inviteCap(): number {\n  return 25;\n}\n",
    );
    ws.git("add", "-A");
    ws.git("commit", "-q", "-m", "invite fixture");
    ws.sync();
    const recorded = succeed(ws, "record", {
      statement: "The invitation daily cap must be 25 per inviting user.",
      why: "The mail provider bans senders that go over a hundred messages an hour.",
      saidBy: "user",
      quote: "cap the daily invites at 25 per inviting user",
      code: [{ file: "src/invite.ts", symbol: "inviteCap" }],
    });
    const old = recorded.data.id as string;
    const input: Json = {
      from: old,
      to: NEW,
      statement: "The invitation daily cap must be 50 per inviting user.",
      why: "The new mail provider has no hourly limit, so organizers can send more invitations.",
      origin: {
        kind: "human",
        ref: "raise it to 50, the new mail provider does not ban anyone, the hourly limit worry is gone",
      },
    };
    const reasonOf = (result: Result): string => {
      const steps = (result.data.plan as { steps: Json[] }).steps;
      const step = steps.find((row) => row.id === NEW) as Json;
      return String((step.properties as Json).rationale);
    };
    // Without dropsReason the old reason is carried onto the new one.
    expect(reasonOf(succeed(ws, "supersede", input))).toContain(
      "The mail provider bans senders",
    );
    // With the person's words that end it, quoted in origin.ref, it is left out.
    const dropped = succeed(ws, "supersede", {
      ...input,
      dropsReason: "the hourly limit worry is gone",
    });
    expect(reasonOf(dropped)).not.toContain("The mail provider bans senders");
    expect(JSON.stringify(dropped.data.plan)).toContain(
      "on the words it cites",
    );

    // A rule the agent chose becomes firm only with the person's words.
    const chosen = succeed(ws, "record", {
      statement: "The digest email must be sent at 08:00 UTC.",
      why: "Organizers read their mail at the start of the day.",
      saidBy: "agent",
      code: [{ file: "src/invite.ts", symbol: "inviteCap" }],
    });
    const firmAgent = call(ws, "supersede", {
      from: chosen.data.id,
      to: "REQ-digest-at-nine",
      statement: "The digest email must be sent at 09:00 UTC.",
      why: "Organizers read their mail a little later than the agent assumed.",
      origin: { kind: "agent" },
      firmness: "firm",
    });
    expect(firmAgent.status).toBe("error");
    expect(firmAgent.error?.message ?? "").toContain(
      "REQ-digest-at-nine is firm, a rule the person set",
    );
  }, 600_000);
});
