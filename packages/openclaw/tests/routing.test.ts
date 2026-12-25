import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";

import { kibiToolName, projectOf } from "../src/tool-call.js";
import { cleanUp, gateway, project, tempDir, write } from "./fixtures.js";

afterEach(cleanUp);

const search = "kibi__kb_search";

describe("Kibi MCP calls are routed to the session's project", () => {
  test("a call without workspaceRoot gets the project of the last file touched", () => {
    const home = tempDir();
    const shop = project(home, "shop");
    const tools = project(path.join(home, "work", "nested"), "tools");
    const host = gateway();

    host.call("read", { path: path.join(shop, "src/checkout.ts") });
    expect(host.call(search, { query: "a" }).params).toEqual({
      query: "a",
      workspaceRoot: shop,
    });
    host.call("edit", { path: path.join(tools, "src/other.ts"), edits: [] });
    expect(host.call(search, { query: "a" }).params).toEqual({
      query: "a",
      workspaceRoot: tools,
    });
  });

  test("a workspaceRoot the agent names is kept and becomes the current project", () => {
    const home = tempDir();
    const shop = project(home, "shop");
    const tools = project(home, "tools");
    const host = gateway();

    host.call("read", { path: path.join(shop, "src/checkout.ts") });
    const named = host.call(search, { workspaceRoot: path.join(tools, "src") });
    expect(named.params).toBeUndefined();
    expect(named.notes).toContain(`Kibi project ${tools}`);
    expect(host.call(search, {}).params).toEqual({ workspaceRoot: tools });
    expect(host.call(search, { workspaceRoot: home }).params).toBeUndefined();
    expect(host.call(search, {}).params).toEqual({ workspaceRoot: tools });
  });

  test("with no current project the call is left alone", () => {
    const host = gateway();
    const outcome = host.call(search, { query: "a" });
    expect(outcome.params).toBeUndefined();
    expect(outcome.result).toBeUndefined();
  });

  test("each session keeps its own project, by key then by id", () => {
    const shop = project();
    const host = gateway();
    const byId = { sessionId: "only-id" };
    host.call(
      "read",
      { path: path.join(shop, "src/other.ts") },
      { context: byId },
    );
    expect(host.call(search, {}).params).toBeUndefined();
    expect(host.call(search, {}, { context: byId }).params).toEqual({
      workspaceRoot: shop,
    });
    expect(host.call(search, {}, { context: {} }).params).toBeUndefined();
  });

  test("only kibi servers' kb tools count", () => {
    expect(kibiToolName("kibi__kb_check")).toBe("mcp__kibi__kb_check");
    expect(kibiToolName("mcp__kibi__kb_check")).toBe("mcp__kibi__kb_check");
    expect(kibiToolName("notes__kb_check")).toBeUndefined();
    expect(kibiToolName("kb_check")).toBeUndefined();
    expect(kibiToolName("exec")).toBeUndefined();
  });
});

describe("projects are found from what a call names", () => {
  const routedAfter = (
    toolName: string,
    params: Record<string, unknown>,
    extra: { cwd?: string; derivedPaths?: string[] } = {},
  ) => {
    const host = gateway();
    host.call(toolName, params, extra);
    return host.call(search, {}).params?.workspaceRoot;
  };

  test("apply_patch headers, derived paths and exec directories", () => {
    const shop = project();
    const patch = `*** Begin Patch\n*** Delete File: ${shop}/src/other.ts\n*** End Patch`;
    expect(routedAfter("apply_patch", { input: patch })).toBe(shop);
    expect(routedAfter("apply_patch", { patch })).toBe(shop);
    expect(
      routedAfter("custom", {}, { derivedPaths: [`${shop}/src/other.ts`] }),
    ).toBe(shop);
    expect(routedAfter("exec", { command: "ls", workdir: shop })).toBe(shop);
    expect(
      routedAfter("exec", {
        command: `echo 1 >> ${shop}/src/other.ts`,
        workdir: tempDir(),
      }),
    ).toBe(shop);
  });

  test("absolute paths, then workdir, then the session's working directory", () => {
    const home = tempDir();
    const shop = project(home, "shop");
    const tools = project(home, "tools");
    expect(
      routedAfter(
        "exec",
        { command: `rm ${shop}/src/other.ts`, workdir: tools },
        { cwd: home },
      ),
    ).toBe(shop);
    expect(
      routedAfter("exec", { command: "ls", workdir: "tools" }, { cwd: home }),
    ).toBe(tools);
    expect(routedAfter("exec", { command: "ls" }, { cwd: tools })).toBe(tools);
    expect(routedAfter("read", { path: "src/other.ts" }, { cwd: shop })).toBe(
      shop,
    );
    expect(routedAfter("read", {}, { cwd: shop })).toBe(shop);
    // A file elsewhere says the call is not about the working directory.
    expect(
      routedAfter("read", { path: "/etc/hosts" }, { cwd: shop }),
    ).toBeUndefined();
    // A tool that acts on no directory, and a relative name with no base.
    expect(routedAfter("web_search", {}, { cwd: shop })).toBeUndefined();
    expect(routedAfter("read", { path: "src/other.ts" })).toBeUndefined();
    expect(
      routedAfter("exec", { command: "ls", workdir: "shop" }),
    ).toBeUndefined();
  });

  test("a directory needs its own .kb manifest and no Git boundary below it", () => {
    const shop = project();
    const nested = path.join(shop, "vendor/lib");
    fs.mkdirSync(path.join(nested, ".git"), { recursive: true });
    expect(projectOf(path.join(shop, "src/missing/new.ts"))).toBe(shop);
    expect(projectOf(shop)).toBe(shop);
    expect(projectOf(write(nested, "a.ts", ""))).toBeUndefined();
  });

  test("a KIBI_WORKSPACE of the Gateway process pins nothing", () => {
    const home = tempDir();
    const shop = project(home, "shop");
    const tools = project(home, "tools");
    const previous = process.env.KIBI_WORKSPACE;
    process.env.KIBI_WORKSPACE = tools;
    try {
      expect(routedAfter("read", { path: `${shop}/src/other.ts` })).toBe(shop);
    } finally {
      if (previous === undefined)
        Reflect.deleteProperty(process.env, "KIBI_WORKSPACE");
      else process.env.KIBI_WORKSPACE = previous;
    }
  });
});
