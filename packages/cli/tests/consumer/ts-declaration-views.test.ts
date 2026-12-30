import { afterEach, describe, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
  doc,
} from "./workspace.js";

/**
 * What `kibi upsert` and `kibi sync` do with the declarations of a TypeScript
 * file: which ones a link can name, which one a shared name resolves to, and
 * whether nested helpers make a link on their enclosing function coarse.
 */

let ws: ConsumerWorkspace | undefined;
afterEach(() => {
  ws?.cleanup();
  ws = undefined;
});

const SOURCE = `interface Config {
  limit: number;
}

export const Config = (): number => 1;

export function registerRoutes(): () => number[] {
  function getDeleted() {
    return [];
  }
  const validate = () => true;
  return validate() ? getDeleted : getDeleted;
}

function parseLimit(raw: string): number {
  return Number(raw);
}

export function format(): string {
  function pad() {
    return " ";
  }
  function pad() {
    return "0";
  }
  return pad();
}

class InternalStore {
  read(): number {
    const twice = (value: number) => value * 2;
    return twice(1);
  }

  private secret(): number {
    return 2;
  }
}
`;

function workspaceWith(prefix: string): ConsumerWorkspace {
  const workspace = createConsumerWorkspace(prefix);
  workspace.write(
    ".kb/requirements/REQ-demo.md",
    doc("id: REQ-demo\ntitle: Demo\nstatus: open", "## Context\n\nA rule.\n"),
  );
  workspace.write("src/routes.ts", SOURCE);
  workspace.git("add", "-A");
  workspace.text(["sync"]);
  return workspace;
}

function link(workspace: ConsumerWorkspace, title: string): Json {
  const id = `SYM-${title.toLowerCase().replace(/[^a-z]+/g, "-")}`;
  return workspace.json(["upsert"], {
    type: "symbol",
    id,
    properties: { title, status: "active", sourceFile: "src/routes.ts" },
    relationships: [{ type: "implements", from: id, to: "REQ-demo" }],
  });
}

describe("links to the declarations of a TypeScript file", () => {
  test("reach unexported and nested declarations, prefer the exported one and refuse a private member", () => {
    ws = workspaceWith("kibi-declaration-views-");
    for (const title of [
      "Config",
      "parseLimit",
      "registerRoutes.getDeleted",
      "InternalStore.read",
    ]) {
      const linked = link(ws, title);
      expect(linked.status, JSON.stringify(linked.error)).toBe("success");
    }
    ws.text(["sync"]);
    const coordinates = Bun.YAML.parse(
      ws.read(".kb/symbol-coordinates.yaml"),
    ) as Json;
    const text = JSON.stringify(coordinates);
    // The exported `Config` is on line 5; the unexported one is on line 1.
    expect(text).toMatch(/"SYM-config":\{[^}]*"sourceLine":5\b/);

    // A private member and a nested name declared twice are not listed.
    for (const title of ["InternalStore.secret", "format.pad"]) {
      const refused = link(ws, title);
      expect(refused.status, title).toBe("error");
    }
  }, 300_000);

  test("on a function with nested helpers is not coarse, while one on a class with a public method is", () => {
    ws = workspaceWith("kibi-declaration-granularity-");
    const granular = link(ws, "registerRoutes");
    expect(granular.status, JSON.stringify(granular.error)).toBe("success");

    const coarse = link(ws, "InternalStore");
    expect(coarse.status).toBe("error");
    const refusal = JSON.stringify(coarse);
    expect(refusal).toContain("SYMBOL_GRANULARITY_VIOLATION");
    // The refusal offers the public method, not the function nested in it.
    expect(refusal).toContain("InternalStore.read");
    expect(refusal).not.toContain("twice");
  }, 300_000);
});
