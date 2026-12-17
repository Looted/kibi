// executable_for TEST-kb-compile-firm-statement-needs-review
import { afterEach, describe, expect, test } from "bun:test";
import { compilePlanHash } from "../../src/operations/planning/compile-intent.js";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

let ws: ConsumerWorkspace | undefined;
afterEach(() => {
  ws?.cleanup();
  ws = undefined;
});

const ID = "REQ-session-expiry";

describe("kb_apply_plan and a firm requirement's statement, through the real CLI", () => {
  test("refuses a plan marked ready that rewrites a firm requirement's statement", () => {
    const workspace = createConsumerWorkspace("kibi-apply-firm-statement-");
    ws = workspace;
    expect(
      workspace.json(["upsert"], {
        type: "req",
        id: ID,
        properties: {
          title: "Session expiry",
          status: "open",
          firmness: "firm",
          origin: { kind: "human", ref: "Fixture: the person set this." },
        },
        document: { body: "Session tokens must expire after 30 minutes." },
        why: "Fixture rule for the apply-time firm check.",
      }),
    ).toMatchObject({ status: "success" });

    const compiled = workspace.json(["compile-intent"], {
      intent: "Session tokens must expire after 60 minutes.",
      mode: "update",
      requirementId: ID,
    }).data as Json;
    expect(compiled.status).toBe("needs_review");
    // A hand-built plan: the same steps, called ready, with a matching hash.
    const body = { ...compiled, status: "ready" } as Record<string, unknown>;
    const plan = { ...body, planHash: compilePlanHash(body) };

    const applied = workspace.json(["apply-plan"], {
      plan,
      approvedPlanHash: plan.planHash,
    });
    expect(applied.status).toBe("error");
    expect(JSON.stringify(applied.error)).toContain("is a firm decision");
    const [stored] = (workspace.json(["query"], { id: ID }).data as Json)
      .entities as Json[];
    expect(JSON.stringify(stored)).toContain("30 minutes");
  });
});
