import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * A replacement written through kb_upsert or kb_record passes kb_check's
 * supersedes-reason rule, kb_supersede refuses a reason under the length that
 * rule needs, and the impact review operations refuse as the person must fix
 * (a missing policy is not retried; a decision names the fields it lacks).
 */

let ws: ConsumerWorkspace;

const OLD_WHY =
  "Forged mail reached the archive last quarter and the cleanup took a week of the support team.";
const NEW_WHY =
  "Forwarded mail kept slipping through the sender check, so the owners asked for a stricter rule.";

beforeAll(() => {
  ws = createConsumerWorkspace("kibi-reason-section-");
  ws.write(
    "src/intake.ts",
    'export function acceptMail(sender: string): boolean {\n  return sender.endsWith("@example.org");\n}\n',
  );
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", "seed");
  ws.sync();
}, 300_000);

afterAll(() => ws?.cleanup());

type Result = {
  status: string;
  data: Json;
  error?: { code?: string; message?: string; retryable?: boolean };
  nextActions?: Array<{ operation: string; input: Json }>;
};

function call(route: string, input: Json): Result {
  return ws.json([route], input) as Result;
}

function violations(rule: string): string[] {
  const run = ws.kibi(["check", "--format", "json", "--rules", rule]);
  const parsed = JSON.parse(run.stdout) as {
    structuredContent: { violations: Array<{ entityId: string }> };
  };
  return parsed.structuredContent.violations.map((v) => v.entityId);
}

function requirement(id: string, why: string, extra: Json = {}): Json {
  return {
    type: "req",
    id,
    properties: {
      title: `${id} rule`,
      status: "open",
      origin: { kind: "agent", ref: "Team chat" },
    },
    document: { body: `${id} must hold for every sender.\n` },
    why,
    ...extra,
  };
}

describe("a replacement says why under the heading kb_check reads", () => {
  test("kb_upsert with a supersedes link, with and without dropsReason", () => {
    expect(call("upsert", requirement("REQ-a-old", OLD_WHY)).status).toBe(
      "success",
    );
    const replaces = (from: string, to: string) => ({
      relationships: [{ type: "supersedes", from, to }],
    });
    const refused = call(
      "upsert",
      requirement("REQ-a-new", NEW_WHY, replaces("REQ-a-new", "REQ-a-old")),
    );
    expect(refused.status).toBe("error");
    const retry = refused.nextActions?.[0]?.input as Json;
    expect(call("upsert", retry).status).toBe("success");
    expect(
      call("upsert", {
        type: "req",
        id: "REQ-a-old",
        properties: { status: "closed" },
      }).status,
    ).toBe("success");

    expect(call("upsert", requirement("REQ-b-old", OLD_WHY)).status).toBe(
      "success",
    );
    const dropped = call(
      "upsert",
      requirement("REQ-b-new", NEW_WHY, {
        ...replaces("REQ-b-new", "REQ-b-old"),
        dropsReason:
          "the archive reason is gone, we filter forged mail elsewhere",
        properties: {
          title: "REQ-b-new rule",
          status: "open",
          origin: {
            kind: "human",
            ref: "the archive reason is gone, we filter forged mail elsewhere",
          },
        },
      }),
    );
    expect(dropped.status, JSON.stringify(dropped.error)).toBe("success");
    call("upsert", {
      type: "req",
      id: "REQ-b-old",
      properties: { status: "closed" },
    });
    expect(violations("supersedes-reason-missing")).toEqual([]);

    // A short why on a dropped reason is refused as kb_supersede refuses it.
    const short = call(
      "upsert",
      requirement("REQ-c-new", "Owners asked for it.", {
        ...replaces("REQ-c-new", "REQ-b-new"),
        dropsReason: "the older reason is gone",
        properties: {
          title: "REQ-c-new rule",
          status: "open",
          origin: { kind: "human", ref: "the older reason is gone" },
        },
      }),
    );
    expect(short.status).toBe("error");
    expect(short.error?.message).toContain(
      "The reason for replacing REQ-b-new is 4 words and must be at least 12",
    );
    expect(short.error?.message).toContain("so none is carried");
  }, 300_000);

  test("kb_record with supersedes writes the section and closes the old requirement", () => {
    const first = call("record", {
      statement: "Ledger exports must list every row exactly once.",
      why: "Auditors reconcile the export against the database row by row, every month.",
      saidBy: "agent",
      code: [{ file: "src/intake.ts", symbol: "acceptMail" }],
    });
    const oldId = (first.data as Json).id as string;
    const second = call("record", {
      statement: "Ledger exports must list every row once, sorted by date.",
      why: "Auditors read the export top to bottom, so the order matters to the reviewers.",
      saidBy: "user",
      quote: "sort it by date, we reconcile in the database now",
      dropsReason: "we reconcile in the database now",
      supersedes: [oldId],
      code: [{ file: "src/intake.ts", symbol: "acceptMail" }],
    });
    expect(second.status, JSON.stringify(second.error)).toBe("success");
    expect(violations("supersedes-reason-missing")).toEqual([]);
    expect(violations("superseded-requirement-open")).toEqual([]);

    const short = call("record", {
      statement: "Ledger exports must list every row once, sorted by id.",
      why: "Reviewers asked for it.",
      saidBy: "user",
      quote: "sort it by id instead, forget the date order",
      dropsReason: "forget the date order",
      supersedes: [(second.data as Json).id as string],
      code: [{ file: "src/intake.ts", symbol: "acceptMail" }],
    });
    expect(short.status).toBe("error");
    expect(short.error?.message).toContain(
      "is 4 words and must be at least 12",
    );
    expect(short.error?.message).toContain("so none is carried");
  }, 300_000);
});

describe("kb_supersede refuses a reason under the minimum", () => {
  test("with dropsReason no old reason is carried to make up the length", () => {
    call("upsert", requirement("REQ-d-old", OLD_WHY));
    const input: Json = {
      from: "REQ-d-old",
      to: "REQ-d-new",
      statement: "REQ-d-new must hold for every sender and every list.",
      why: "The owners wanted it stricter.",
      origin: {
        kind: "human",
        ref: "the archive reason is gone, filter elsewhere",
      },
      dropsReason: "the archive reason is gone, filter elsewhere",
    };
    const refused = call("supersede", input);
    expect(refused.status).toBe("error");
    expect(refused.error?.message).toContain("must be at least 12");
    // Refused before anything is written: the replacement does not exist.
    const written = ws.json(["query"], { type: "req", id: "REQ-d-new" });
    expect((written.data as Json).entities).toEqual([]);
    const fine = call("supersede", {
      ...input,
      why: "Mail from outside the allowed lists kept reaching the archive, so the owners made the rule stricter.",
    });
    expect(fine.status, JSON.stringify(fine.error)).toBe("success");
  }, 300_000);
});

describe("impact review refusals", () => {
  test("a missing base policy is a refusal, not a retry", () => {
    ws.write("src/notes.ts", "// a note\n");
    ws.git("add", "-A");
    const refused = call("prepare-impact-review", {
      scope: { kind: "staged" },
    });
    expect(refused.status).toBe("error");
    expect(refused.error?.code).toBe("IMPACT_POLICY_MISSING");
    expect(refused.error?.retryable).toBe(false);
    expect(refused.error?.message).toContain("commit .kibi/impact-policy.json");

    const authored = call("author-impact-review", {
      scope: { kind: "staged" },
      scopeFingerprint: "x",
      reviewer: { id: "me" },
      files: [
        {
          path: "src/notes.ts",
          decision: { kind: "no_impact", reason: "a note", rationale: "text" },
        },
      ],
    });
    expect(authored.status).toBe("error");
    expect(authored.error?.code).toBe("IMPACT_POLICY_MISSING");
    expect(authored.error?.message).toContain("commit .kibi/impact-policy.json");
    expect(authored.error?.retryable).toBe(false);
  }, 300_000);

  test("a decision without its reason and rationale is refused by name", () => {
    const refused = call("author-impact-review", {
      scope: { kind: "staged" },
      scopeFingerprint: "x",
      reviewer: { id: "me" },
      files: [{ path: "src/notes.ts", decision: { kind: "no_impact" } }],
    });
    expect(refused.status).toBe("error");
    expect(refused.error?.message).toContain("reason");
    expect(refused.error?.message).toContain("rationale");
  }, 300_000);

  test("every decision kind is refused naming the fields it lacks", () => {
    const lacks: Array<[Json, string[]]> = [
      [{ kind: "no_impact" }, ["reason", "rationale"]],
      [{ kind: "not_applicable" }, ["policyReason", "rationale"]],
      [{ kind: "impact" }, ["requirementIds", "knowledge"]],
    ];
    for (const [decision, fields] of lacks) {
      const refused = call("author-impact-review", {
        scope: { kind: "staged" },
        scopeFingerprint: "x",
        reviewer: { id: "me" },
        files: [{ path: "src/notes.ts", decision }],
      });
      expect(refused.status, JSON.stringify(decision)).toBe("error");
      for (const field of fields) {
        expect(refused.error?.message, JSON.stringify(decision)).toContain(
          field,
        );
      }
    }
  }, 300_000);
});
