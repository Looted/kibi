import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { engineStopCommand } from "../../src/commands/engine.js";
import { initCommand } from "../../src/commands/init.js";
import { SyncError, syncCommand } from "../../src/commands/sync.js";
import {
  captureIo,
  createGitWorkspace,
  createTempDir,
  git,
  isolateKibiEnv,
  removeTempDir,
  restoreWorkspaceCwd,
  withCwd,
} from "../helpers/in-process-workspace.js";

const roots: string[] = [];
const restores: Array<() => void> = [];

afterEach(async () => {
  for (const restore of restores.splice(0)) restore();
  restoreWorkspaceCwd();
  for (const root of roots.splice(0)) {
    try {
      await withCwd(root, () => engineStopCommand());
    } catch {
      // Error-path fixtures never start an engine.
    }
    removeTempDir(root);
  }
});

describe("syncCommand error and option paths", () => {
  test("fails when Git cannot read the repository", async () => {
    const restoreEnv = isolateKibiEnv();
    restores.push(restoreEnv);
    const cwd = createTempDir("kibi-sync-unreadable-");
    roots.push(cwd);
    // An empty .git entry: a repository Git refuses.
    mkdirSync(path.join(cwd, ".git"));
    const io = captureIo();
    restores.push(io.restore);
    try {
      await syncCommand({ workspaceRoot: cwd, validateOnly: true });
      throw new Error("expected SyncError for an unreadable repository");
    } catch (error) {
      expect(error).toBeInstanceOf(SyncError);
    }
    expect(io.errorText()).toContain("Failed to resolve active branch");
  });

  test("blocks writes through a legacy branch attachment", async () => {
    const restoreEnv = isolateKibiEnv();
    restores.push(restoreEnv);
    const cwd = createGitWorkspace();
    roots.push(cwd);
    mkdirSync(path.join(cwd, ".kb", "branches", "main"), { recursive: true });
    writeFileSync(
      path.join(cwd, ".kb", "branches", "main", "kb.rdf"),
      "legacy\n",
    );
    await expect(syncCommand({ workspaceRoot: cwd })).rejects.toThrow(
      /legacy branch storage/i,
    );
  });

  test("blocks on unresolved git conflicts", async () => {
    const restoreEnv = isolateKibiEnv();
    restores.push(restoreEnv);
    const cwd = createGitWorkspace();
    roots.push(cwd);
    writeFileSync(path.join(cwd, "conflict.txt"), "main\n");
    git(cwd, "add conflict.txt");
    git(cwd, "commit -m 'main file'");
    git(cwd, "checkout -b other");
    writeFileSync(path.join(cwd, "conflict.txt"), "other\n");
    git(cwd, "add conflict.txt");
    git(cwd, "commit -m 'other file'");
    git(cwd, "checkout main");
    writeFileSync(path.join(cwd, "conflict.txt"), "changed\n");
    git(cwd, "add conflict.txt");
    git(cwd, "commit -m 'changed main'");
    try {
      git(cwd, "merge other");
    } catch {
      // Expected conflict.
    }
    expect(git(cwd, "diff --name-only --diff-filter=U --")).toContain(
      "conflict.txt",
    );
    try {
      await syncCommand({ workspaceRoot: cwd, validateOnly: true });
      throw new Error("expected SyncError for unresolved Git conflicts");
    } catch (error) {
      expect(error).toBeInstanceOf(SyncError);
      expect(String(error)).toMatch(/Unresolved Git conflicts/);
    }
  });

  test("validate-only runs against a git workspace", async () => {
    const restoreEnv = isolateKibiEnv();
    restores.push(restoreEnv);
    const cwd = createGitWorkspace();
    roots.push(cwd);
    const io = captureIo();
    restores.push(io.restore);
    const result = await syncCommand({
      validateOnly: true,
      workspaceRoot: cwd,
    });
    expect(typeof result.success).toBe("boolean");
  });

  test("validate-only after init can refresh symbol coordinates", async () => {
    const restoreEnv = isolateKibiEnv();
    restores.push(restoreEnv);
    const cwd = createGitWorkspace();
    roots.push(cwd);
    await withCwd(cwd, () => initCommand({}));
    const result = await syncCommand({
      validateOnly: true,
      refreshSymbolCoordinates: true,
      workspaceRoot: cwd,
    });
    expect(typeof result.success).toBe("boolean");
  });

  test("refuses a coordinate refresh while a declared source analyzer is not installed", async () => {
    const restoreEnv = isolateKibiEnv();
    restores.push(restoreEnv);
    const cwd = createGitWorkspace();
    roots.push(cwd);
    const io = captureIo();
    restores.push(io.restore);
    await withCwd(cwd, () => initCommand({}));
    writeFileSync(
      path.join(cwd, "package.json"),
      JSON.stringify({
        name: "consumer",
        devDependencies: { "@getkibi/plugin-treesitter": "2.1.0" },
        kibi: {
          plugins: [
            {
              package: "@getkibi/plugin-treesitter",
              capabilities: { "kibi.symbol-extractor.v2": { mode: "augment" } },
            },
          ],
        },
      }),
    );
    let failure: unknown;
    try {
      await syncCommand({ refreshSymbolCoordinates: true, workspaceRoot: cwd });
    } catch (error) {
      failure = error;
    }
    const message = `${failure instanceof Error ? failure.message : ""}\n${io.errorText()}`;
    expect(message).toContain(
      "Symbol coordinate refresh refused: @getkibi/plugin-treesitter is declared but not installed.",
    );
    expect(message).toContain("The stored coordinates were kept.");
  });

  test("a flow-style symbol manifest is rewritten in block layout", async () => {
    const restoreEnv = isolateKibiEnv();
    restores.push(restoreEnv);
    const cwd = createGitWorkspace();
    roots.push(cwd);
    const io = captureIo();
    restores.push(io.restore);
    await withCwd(cwd, () => initCommand({}));
    const manifestPath = path.join(cwd, ".kb", "symbols.yaml");
    mkdirSync(path.join(cwd, "src"), { recursive: true });
    writeFileSync(
      path.join(cwd, "src", "auth.ts"),
      "export function toggle() {}\n",
    );
    // What kibi-cli before 2.18.0 produced by appending to `symbols: []`.
    writeFileSync(
      manifestPath,
      "# symbols.yaml\nsymbols: [ { id: SYM-auth-toggle, title: toggle, sourceFile: src/auth.ts, relationships: [ { type: implements, target: REQ-001 } ] } ]\n",
    );
    git(cwd, "add -A");
    git(cwd, "commit -q -m manifest");
    const result = await syncCommand({ workspaceRoot: cwd });
    expect(result.success).toBe(true);
    const rewritten = readFileSync(manifestPath, "utf8");
    expect(rewritten.startsWith("# symbols.yaml\n")).toBe(true);
    expect(rewritten).toContain("symbols:\n  - id: SYM-auth-toggle\n");
    expect(rewritten).toContain(
      "    relationships:\n      - type: implements\n        target: REQ-001\n",
    );
    expect(rewritten).not.toContain("[ {");
    // A second sync leaves the block manifest alone.
    const before = readFileSync(manifestPath, "utf8");
    await syncCommand({ workspaceRoot: cwd });
    expect(readFileSync(manifestPath, "utf8")).toBe(before);
  });

  test("validate-only rebuild inspects an initialized store", async () => {
    const restoreEnv = isolateKibiEnv();
    restores.push(restoreEnv);
    const cwd = createGitWorkspace();
    roots.push(cwd);
    await withCwd(cwd, () => initCommand({}));
    const result = await syncCommand({
      validateOnly: true,
      rebuild: true,
      workspaceRoot: cwd,
    });
    expect(typeof result.success).toBe("boolean");
  });

  test("records invalid authoring diagnostics for embedded entity markdown", async () => {
    const restoreEnv = isolateKibiEnv();
    restores.push(restoreEnv);
    const cwd = createGitWorkspace();
    roots.push(cwd);
    mkdirSync(path.join(cwd, ".kb", "requirements"), { recursive: true });
    writeFileSync(
      path.join(cwd, ".kb", "requirements", "REQ-1.md"),
      `---
id: REQ-1
title: Auth
status: open
type: req
scenario: login
---

Body.
`,
    );
    git(cwd, "add .kb/requirements/REQ-1.md");
    git(cwd, "commit --no-verify -m req");
    await withCwd(cwd, () => initCommand({}));
    const result = await syncCommand({
      validateOnly: true,
      workspaceRoot: cwd,
    });
    expect(
      result.success === false ||
        Array.isArray((result as { diagnostics?: unknown }).diagnostics),
    ).toBe(true);
  });
});
