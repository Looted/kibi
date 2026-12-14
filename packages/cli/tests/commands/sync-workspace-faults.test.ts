import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { engineStopCommand } from "../../src/commands/engine.js";
import { initCommand } from "../../src/commands/init.js";
import { syncCommand } from "../../src/commands/sync.js";
import { readSyncCache } from "../../src/commands/sync/cache.js";
import { branchStorePath } from "../../src/utils/branch-store-locator.js";
import {
  createGitWorkspace,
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
      // Fixtures that never started an engine, or already stopped one.
    }
    removeTempDir(root);
  }
});

async function workspace(): Promise<string> {
  restores.push(isolateKibiEnv());
  const cwd = createGitWorkspace();
  roots.push(cwd);
  await withCwd(cwd, () => initCommand({}));
  return cwd;
}

function writeRequirement(cwd: string, id: string, body: string): void {
  const file = path.join(cwd, ".kb", "requirements", `${id}.md`);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(
    file,
    `---
id: ${id}
title: Fault ${id}
status: open
type: req
---

${body}
`,
  );
}

describe("a workspace fault still stops the whole sync", () => {
  test("a pending-source receipt that escapes the workspace publishes nothing", async () => {
    const cwd = await workspace();
    writeRequirement(
      cwd,
      "REQ-FAULT-HEALTHY",
      "Must stay independently testable.",
    );
    git(cwd, "add .kb");
    git(cwd, "commit --no-verify -m healthy");
    const receipts = path.join(cwd, ".kb", "recovery", "pending-sources");
    mkdirSync(receipts, { recursive: true });
    writeFileSync(
      path.join(receipts, "escape.json"),
      `${JSON.stringify({ version: 1, path: "../outside.md", afterHash: "a".repeat(64), branch: "main" })}\n`,
    );

    await expect(syncCommand({ workspaceRoot: cwd })).rejects.toMatchObject({
      code: "PENDING_SOURCE_ESCAPES_WORKSPACE",
    });
    // Nothing was published: the healthy source was not compiled either.
    expect(
      readSyncCache(path.join(branchStorePath(cwd, "main"), "sync-cache.json"))
        .sourceEntityIds,
    ).toBeUndefined();
  }, 120_000);

  test("an unresolved Git conflict in an authored file publishes nothing", async () => {
    const cwd = await workspace();
    writeRequirement(cwd, "REQ-FAULT-CONFLICT", "Must start as one statement.");
    git(cwd, "add .kb");
    git(cwd, "commit --no-verify -m base");
    git(cwd, "checkout -q -b other");
    writeRequirement(
      cwd,
      "REQ-FAULT-CONFLICT",
      "Must change on the other branch.",
    );
    git(cwd, "commit -q --no-verify -am other");
    git(cwd, "checkout -q main");
    writeRequirement(cwd, "REQ-FAULT-CONFLICT", "Must change on main.");
    git(cwd, "commit -q --no-verify -am main");
    try {
      git(cwd, "merge other");
    } catch {
      // The merge stops on the conflict, which is the state under test.
    }

    await expect(syncCommand({ workspaceRoot: cwd })).rejects.toMatchObject({
      code: "GIT_CONFLICTS_UNRESOLVED",
    });
  }, 120_000);
});
