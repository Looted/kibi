import { afterEach, describe, expect, test } from "bun:test";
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

const SOURCE = `export function registerRoutes(): () => number[] {
  function getDeleted() {
    return [];
  }
  return getDeleted;
}

function parseLimit(raw: string): number {
  return Number(raw);
}

class InternalStore {
  read(): number {
    return 1;
  }

  private secret(): number {
    return 2;
  }
}
`;

function upsert(workspace: ConsumerWorkspace, symbol: string) {
  return workspace.json(["upsert"], {
    type: "req",
    id: "REQ-deleted-documents",
    properties: {
      title: "Deleted documents are listed",
      status: "open",
      priority: "must",
      semantic_text: "The API must list deleted documents.",
    },
    implementedBy: [{ sourceFile: "src/routes.ts", symbol }],
    dryRun: true,
  });
}

describe("kb_upsert implementedBy on declarations a file does not export", () => {
  test("links unexported and nested declarations and refuses a private class member", () => {
    ws = createConsumerWorkspace("kibi-upsert-internal-");
    ws.write("src/routes.ts", SOURCE);
    for (const symbol of [
      "parseLimit",
      "registerRoutes.getDeleted",
      "InternalStore.read",
    ]) {
      const linked = upsert(ws, symbol);
      expect(linked.status, JSON.stringify(linked.error)).toBe("success");
      expect((linked.data as Json).implementedBy).toMatchObject([
        { sourceFile: "src/routes.ts", symbol },
      ]);
    }
    const refused = upsert(ws, "InternalStore.secret");
    expect(refused.status).toBe("error");
    expect(JSON.stringify(refused.nextActions)).toContain(
      "<one of InternalStore.read, parseLimit, registerRoutes, registerRoutes.getDeleted>",
    );
  }, 120_000);
});
