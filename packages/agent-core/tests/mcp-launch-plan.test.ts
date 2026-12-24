import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  findLocalKibiMcpBin,
  resolveMcpLaunchPlan,
} from "../src/mcp-launcher.js";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

function write(root: string, relative: string, value: unknown = ""): string {
  const file = path.join(root, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(
    file,
    typeof value === "string" ? value : JSON.stringify(value),
  );
  return file;
}

function workspace(optedIn = true): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-mcp-plan-"));
  tempDirs.push(root);
  write(root, ".git/HEAD");
  if (optedIn) write(root, ".kb/manifest.json", {});
  return root;
}

function install(root: string, dir: string, manifest: object): string {
  write(root, `${dir}/package.json`, manifest);
  return write(root, `${dir}/bin/kibi-mcp`, "#!/usr/bin/env node\n");
}

describe("resolveMcpLaunchPlan", () => {
  test("runs the installed package's declared bin with Node", () => {
    const root = workspace();
    const script = install(root, "node_modules/@getkibi/mcp", {
      name: "@getkibi/mcp",
      bin: { "kibi-mcp": "./bin/kibi-mcp" },
    });
    // A Windows shim beside it is never what gets spawned.
    write(root, "node_modules/.bin/kibi-mcp.cmd", "@echo off");
    expect(resolveMcpLaunchPlan(root, {})).toEqual({
      workspaceRoot: root,
      command: process.execPath,
      args: [script],
      cwd: root,
      source: "project_package",
      extraEnv: { KIBI_MCP_ATTACH_ROOT: root },
    });
  });

  test("finds the old package name hoisted above the workspace", () => {
    const outer = workspace(false);
    const script = install(outer, "node_modules/kibi-mcp", {
      bin: "bin/kibi-mcp",
    });
    write(outer, "app/.kb/manifest.json", {});
    expect(resolveMcpLaunchPlan(path.join(outer, "app"), {})?.args).toEqual([
      script,
    ]);
  });

  test("looks no higher than a workspace without Git", () => {
    const outer = workspace(false);
    fs.rmSync(path.join(outer, ".git"), { recursive: true });
    install(outer, "node_modules/@getkibi/mcp", { bin: "bin/kibi-mcp" });
    write(outer, "app/.kb/manifest.json", {});
    expect(resolveMcpLaunchPlan(path.join(outer, "app"), {})).toBeNull();
  });

  test("plans nothing for a workspace that has not adopted Kibi", () => {
    const root = workspace(false);
    install(root, "node_modules/@getkibi/mcp", { bin: "bin/kibi-mcp" });
    expect(resolveMcpLaunchPlan(root, {})).toBeNull();
  });

  test("plans nothing without a runnable installation", () => {
    const root = workspace();
    expect(resolveMcpLaunchPlan(root, {})).toBeNull();
    write(root, "node_modules/@getkibi/mcp/package.json", { name: "x" });
    expect(findLocalKibiMcpBin(root)).toBeNull();
    write(root, "node_modules/@getkibi/mcp/package.json", { bin: {} });
    expect(findLocalKibiMcpBin(root)).toBeNull();
    write(root, "node_modules/@getkibi/mcp/package.json", { bin: "missing" });
    expect(findLocalKibiMcpBin(root)).toBeNull();
  });

  test("runs packages/mcp only in a checkout of Kibi", () => {
    const root = workspace();
    const script = install(root, "packages/mcp", {
      name: "someone-else",
      bin: "bin/kibi-mcp",
    });
    expect(findLocalKibiMcpBin(root)).toBeNull();
    write(root, "packages/mcp/package.json", {
      name: "@getkibi/mcp",
      bin: "bin/kibi-mcp",
    });
    expect(findLocalKibiMcpBin(root)).toEqual({
      binPath: script,
      source: "monorepo_package",
    });
    fs.rmSync(script);
    expect(findLocalKibiMcpBin(root)).toBeNull();
  });
});
