import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
  doc,
} from "./workspace.js";

/**
 * Consumer view of the compiled store after a write that did not go through
 * `kibi sync`: once the authored files return to what the last sync compiled,
 * a plain `kibi sync` still has to bring the store back with them.
 */

let ws: ConsumerWorkspace | undefined;
afterEach(() => {
  ws?.cleanup();
  ws = undefined;
});

const requirement = (title: string) => ({
  title,
  status: "open",
  semantic_text: "Orders are limited.",
});

function syncedWorkspace(): ConsumerWorkspace {
  const workspace = createConsumerWorkspace("kibi-store-freshness-");
  ws = workspace;
  workspace.json(["upsert"], {
    type: "req",
    id: "REQ-orders",
    properties: requirement("Orders are limited"),
  });
  workspace.git("add", "-A");
  workspace.git("commit", "-q", "-m", "base");
  workspace.sync();
  return workspace;
}

function entity(workspace: ConsumerWorkspace, id: string): Json | undefined {
  const answer = workspace.json(["query"], { id }) as {
    data: { entities: Json[] };
  };
  return answer.data.entities[0];
}

/** Put every authored file back to the last commit, new files included. */
function revert(workspace: ConsumerWorkspace): void {
  workspace.git("checkout", "-q", "HEAD", "--", ".kb");
  workspace.git("clean", "-qfd", "--", ".kb");
}

/** The edges of one type that start or end at a requirement, as text. */
function edgesAround(
  workspace: ConsumerWorkspace,
  id: string,
  type: string,
): string {
  return JSON.stringify(
    workspace.json(["graph"], { seedIds: [id], relationships: [type] }),
  );
}

/** REQ-orders specified by SCEN-orders, committed and compiled. */
function specifiedWorkspace(): ConsumerWorkspace {
  const workspace = syncedWorkspace();
  workspace.json(["upsert"], {
    type: "scenario",
    id: "SCEN-orders",
    properties: { title: "Too many orders", status: "active" },
  });
  workspace.json(["upsert"], {
    type: "req",
    id: "REQ-orders",
    properties: requirement("Orders are limited"),
    relationships: [
      { type: "specified_by", from: "REQ-orders", to: "SCEN-orders" },
    ],
  });
  workspace.git("add", "-A");
  workspace.git("commit", "-q", "-m", "scenario");
  workspace.sync();
  return workspace;
}

/** A test a command integration proves, committed and compiled. */
function provableWorkspace(): ConsumerWorkspace {
  const workspace = syncedWorkspace();
  workspace.write(
    ".kb/tests/TEST-orders.md",
    doc(
      `
id: TEST-orders
title: An order over the limit is refused
type: test
status: active
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: orders-proof
  required_proofs:
    - symbol_id: SYM-orders-proof
      target: default
  success_policy: all_required_first_attempt
`,
      "An order over the limit is refused.",
    ),
  );
  workspace.write(
    ".kb/proof/integrations.json",
    JSON.stringify({
      version: "kibi.proof-integration.v1",
      integrations: [
        {
          id: "orders-proof",
          producer: "command",
          command: ["node", "scripts/orders-proof.mjs"],
          targets: ["default"],
        },
      ],
    }),
  );
  workspace.write(
    "scripts/orders-proof.mjs",
    `import { writeFileSync } from "node:fs";
const selected = JSON.parse(process.env.KIBI_PROOF_TEST_IDS ?? "[]");
writeFileSync(process.env.KIBI_PROOF_TEST_REPORT, JSON.stringify({
  version: "kibi.proof-test-report.v1",
  tests: selected.map((testId) => ({
    test_id: testId,
    outcome: "passed",
    steps: [{ step_index: 1, command: ["node", "scripts/orders-proof.mjs"], outcome: "passed", exit_code: 0 }],
  })),
}));
`,
  );
  workspace.git("add", "-A");
  workspace.git("commit", "-q", "-m", "proof");
  workspace.sync();
  return workspace;
}

describe("kibi sync after a write it did not compile", () => {
  test("drops an approval that was written and then reverted", () => {
    const workspace = syncedWorkspace();
    workspace.json(["upsert"], {
      type: "req",
      id: "REQ-orders",
      properties: {
        ...requirement("Orders are limited"),
        origin: { kind: "human", ref: "yes", approved_by: "Bob" },
      },
    });
    const approver = () =>
      (entity(workspace, "REQ-orders")?.origin as Json | undefined)
        ?.approved_by;
    expect(approver()).toBe("Bob");
    workspace.git("commit", "-q", "-am", "approve");
    workspace.git("revert", "--no-edit", "HEAD");

    workspace.sync();

    expect(approver()).toBeUndefined();
  }, 180_000);

  test("removes a symbol that was added to a tracked manifest and reverted", () => {
    const workspace = syncedWorkspace();
    workspace.write("src/orders.ts", "export function limit() {}\n");
    workspace.json(["upsert"], {
      type: "symbol",
      id: "SYM-limit",
      properties: {
        title: "limit",
        status: "active",
        source: "src/orders.ts",
      },
      relationships: [
        { type: "implements", from: "SYM-limit", to: "REQ-orders" },
      ],
    });
    expect(entity(workspace, "SYM-limit")).toBeDefined();
    revert(workspace);

    workspace.sync();

    expect(entity(workspace, "SYM-limit")).toBeUndefined();
    expect(entity(workspace, "REQ-orders")).toBeDefined();
  }, 180_000);

  test("drops a relationship that was written and then reverted", () => {
    const workspace = syncedWorkspace();
    workspace.json(["upsert"], {
      type: "scenario",
      id: "SCEN-orders",
      properties: { title: "Too many orders", status: "active" },
    });
    workspace.git("add", "-A");
    workspace.git("commit", "-q", "-m", "scenario");
    workspace.sync();
    workspace.json(["upsert"], {
      type: "req",
      id: "REQ-orders",
      properties: requirement("Orders are limited"),
      relationships: [
        { type: "specified_by", from: "REQ-orders", to: "SCEN-orders" },
      ],
    });
    const edges = () =>
      JSON.stringify(
        workspace.json(["graph"], {
          seedIds: ["REQ-orders"],
          relationships: ["specified_by"],
        }),
      );
    expect(edges()).toContain("SCEN-orders");
    revert(workspace);

    workspace.sync();

    expect(edges()).not.toContain("SCEN-orders");
  }, 180_000);
  test("restores an entity that was deleted and then reverted", () => {
    const workspace = syncedWorkspace();
    workspace.json(["upsert"], {
      type: "scenario",
      id: "SCEN-orders",
      properties: { title: "Too many orders", status: "active" },
    });
    workspace.git("add", "-A");
    workspace.git("commit", "-q", "-m", "scenario");
    workspace.sync();
    const planned = workspace.json(["delete"], { ids: ["SCEN-orders"] }) as {
      data: { deletionPlan?: { planHash: string } };
    };
    if (planned.data.deletionPlan !== undefined)
      workspace.json(["delete"], {
        ids: ["SCEN-orders"],
        approvedPlanHash: planned.data.deletionPlan.planHash,
      });
    expect(entity(workspace, "SCEN-orders")).toBeUndefined();
    revert(workspace);

    workspace.sync();

    expect(entity(workspace, "SCEN-orders")).toBeDefined();
  }, 180_000);

  test("restores a relationship that was deleted and then reverted", () => {
    const workspace = specifiedWorkspace();
    const edges = () => edgesAround(workspace, "REQ-orders", "specified_by");
    workspace.json(["delete"], {
      relationships: [
        { type: "specified_by", from: "REQ-orders", to: "SCEN-orders" },
      ],
    });
    expect(edges()).not.toContain("SCEN-orders");
    revert(workspace);

    workspace.sync();

    expect(edges()).toContain("SCEN-orders");
  }, 180_000);

  test("restores what an applied plan changed and then was reverted", () => {
    const workspace = syncedWorkspace();
    const statement = () => entity(workspace, "REQ-orders")?.semantic_text;
    const planned = workspace.json(["compile-intent"], {
      intent: "A customer must place at most 5 orders per day.",
      context: "The warehouse cannot pack more.",
      mode: "update",
      requirementId: "REQ-orders",
    }) as { data: Json };
    workspace.json(["apply-plan"], {
      plan: planned.data,
      approvedPlanHash: planned.data.planHash,
    });
    expect(statement()).toBe("A customer must place at most 5 orders per day.");
    revert(workspace);

    workspace.sync();

    expect(statement()).toBe("Orders are limited.");
  }, 180_000);

  test("drops the receipts a proof ingest wrote and then were reverted", () => {
    const workspace = provableWorkspace();
    const receipts = () =>
      (entity(workspace, "TEST-orders")?.proof_receipts as
        | Json[]
        | undefined) ?? [];
    expect(receipts()).toHaveLength(0);
    workspace.text(["prove", "--test", "TEST-orders"]);
    expect(receipts()).toHaveLength(1);
    revert(workspace);

    workspace.sync();

    expect(receipts()).toHaveLength(0);
  }, 180_000);
});

describe("kibi sync with a note of a store write it cannot read", () => {
  test.each([
    ["a plain sync compiles everything again and names it", ["sync"], true],
    ["--rebuild does not depend on it", ["sync", "--rebuild"], false],
  ] as const)(
    "%s",
    (_label, command, named) => {
      const workspace = syncedWorkspace();
      const branches = path.join(workspace.root, ".kb", "branches");
      const [branch] = readdirSync(branches);
      const directory = path.join(branches, String(branch), "store-writes");
      mkdirSync(directory, { recursive: true });
      const note = path.join(directory, "99999999-bbbb.json");
      writeFileSync(note, "");

      const run = workspace.kibi([...command]);

      expect(run.status, run.stderr).toBe(0);
      expect(run.stderr.includes("99999999-bbbb.json")).toBe(named);
      expect(existsSync(note)).toBe(false);
      expect(entity(workspace, "REQ-orders")).toBeDefined();
    },
    180_000,
  );
});

describe("a read on a detached HEAD", () => {
  test("leaves a flow-layout symbol manifest as committed", () => {
    const workspace = createConsumerWorkspace("kibi-detached-read-");
    ws = workspace;
    workspace.write(
      ".kb/symbols.yaml",
      "symbols: [{id: SYM-limit, title: limit, status: active, source: src/orders.ts}]\n",
    );
    workspace.write("src/orders.ts", "export function limit() {}\n");
    workspace.git("add", "-A");
    workspace.git("commit", "-q", "-m", "base");
    workspace.git("checkout", "-q", "--detach");
    workspace.git("commit", "-q", "--allow-empty", "-m", "off every branch");

    const answer = workspace.json(["query"], { id: "SYM-limit" }) as {
      data: { entities: Json[] };
    };

    expect(answer.data.entities.map(({ id }) => id)).toEqual(["SYM-limit"]);
    expect(workspace.git("status", "--porcelain", "-uno")).toBe("");
  }, 180_000);
});

describe("kibi migrate while a source is quarantined", () => {
  test("prints the same plan hash for the same inputs", () => {
    const workspace = createConsumerWorkspace("kibi-quarantine-plan-");
    ws = workspace;
    workspace.write(
      ".kb/facts/FACT-note.md",
      "---\nid: FACT-note\ntitle: A note\nfact_kind: observation\n---\n\nA note.\n",
    );
    workspace.git("add", "-A");
    workspace.git("commit", "-q", "-m", "base");
    workspace.sync();
    // New authoring without a proposition inventory is quarantined.
    workspace.write(
      ".kb/requirements/REQ-new.md",
      "---\nid: REQ-new\ntitle: Returns are limited\nstatus: open\n---\n\nReturns are limited.\n",
    );
    workspace.git("add", "-A");
    workspace.git("commit", "-q", "-m", "new");
    workspace.sync();
    const planHash = () =>
      JSON.parse(workspace.text(["migrate", "--format", "json"])).planHash;

    const first = planHash();

    expect(first).toEqual(expect.any(String));
    expect(planHash()).toBe(first);
    expect(planHash()).toBe(first);
  }, 180_000);
});
