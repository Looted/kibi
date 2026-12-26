import { afterEach, describe, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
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
