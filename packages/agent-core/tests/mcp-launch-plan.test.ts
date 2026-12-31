import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  findLocalKibiMcpBin,
  resolveMcpLaunchPlan,
} from "../src/mcp-launcher.js";
import { mainCheckoutOfWorktree } from "../src/version-control.js";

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

describe("a linked worktree", () => {
  /** A real checkout with one installation and a worktree beside it. */
  function checkouts(installed = "") {
    const main = fs.realpathSync(
      fs.mkdtempSync(path.join(os.tmpdir(), "kibi-mcp-main-")),
    );
    tempDirs.push(main);
    write(main, path.join(installed, ".kb/manifest.json"), {});
    const git = (...args: string[]) => {
      const result = spawnSync("git", args, { cwd: main, encoding: "utf8" });
      if (result.status !== 0) throw new Error(result.stderr);
    };
    git("init", "-q");
    git("add", "-A");
    git("-c", "user.name=t", "-c", "user.email=t@e", "commit", "-qm", "base");
    const tree = `${main}-tree`;
    tempDirs.push(tree);
    git("worktree", "add", "-q", tree);
    const script = install(
      main,
      path.join(installed, "node_modules/@getkibi/mcp"),
      {
        name: "@getkibi/mcp",
        bin: "bin/kibi-mcp",
      },
    );
    return { main, tree, script };
  }

  test("without node_modules runs the main checkout's installation", () => {
    const { tree, script } = checkouts();
    expect(resolveMcpLaunchPlan(tree, {})).toMatchObject({
      workspaceRoot: tree,
      args: [script],
      cwd: tree,
    });
  });

  test("looks in the same member folder of the main checkout", () => {
    const { tree, script } = checkouts("app");
    expect(resolveMcpLaunchPlan(path.join(tree, "app"), {})?.args).toEqual([
      script,
    ]);
  });

  test("keeps its own installation, even one that cannot run", () => {
    const { tree } = checkouts();
    write(tree, "node_modules/@getkibi/mcp/package.json", {});
    expect(resolveMcpLaunchPlan(tree, {})).toBeNull();
  });

  test("is read only from a marker and records that agree", () => {
    const { main, tree } = checkouts();
    const marker = path.join(tree, ".git");
    const record = path.join(main, ".git/worktrees", path.basename(tree));
    expect(mainCheckoutOfWorktree(marker)).toBe(main);
    expect(mainCheckoutOfWorktree(path.join(main, ".git"))).toBeNull();
    const link = fs.readFileSync(marker, "utf8");
    fs.writeFileSync(marker, `# ${link}`);
    expect(mainCheckoutOfWorktree(marker)).toBeNull();
    fs.writeFileSync(marker, link);
    fs.writeFileSync(path.join(record, "gitdir"), `${main}/.git/HEAD\n`);
    expect(mainCheckoutOfWorktree(marker)).toBeNull();
    fs.writeFileSync(path.join(record, "gitdir"), `${marker}\n`);
    // A common directory that is no checkout's `.git` is a bare repository.
    fs.writeFileSync(path.join(record, "commondir"), `${main}\n`);
    expect(mainCheckoutOfWorktree(marker)).toBeNull();
  });

  test("is not looked for from a main checkout without an installation", () => {
    expect(findLocalKibiMcpBin(workspace(), {})).toBeNull();
  });

  test("is not taken from a .git file the other checkout does not record", () => {
    const { main } = checkouts();
    const forged = workspace();
    fs.rmSync(path.join(forged, ".git"), { recursive: true });
    write(
      forged,
      ".git",
      `gitdir: ${main}/.git/worktrees/${path.basename(main)}-tree\n`,
    );
    expect(resolveMcpLaunchPlan(forged, {})).toBeNull();
    write(forged, ".git", "not a link\n");
    expect(resolveMcpLaunchPlan(forged, {})).toBeNull();
  });
});
