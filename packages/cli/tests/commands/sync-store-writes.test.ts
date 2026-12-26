import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { executeOperation } from "../../src/cli-protocol.js";
import { engineStopCommand } from "../../src/commands/engine.js";
import { initCommand } from "../../src/commands/init.js";
import { syncCommand } from "../../src/commands/sync.js";
import { querySpec } from "../../src/public/operations/specs/discovery.js";
import { upsertSpec } from "../../src/public/operations/specs/upsert.js";
import { createCliRuntime } from "../../src/runtime/cli-runtime.js";
import { branchStorePath } from "../../src/utils/branch-store-locator.js";
import {
  STORE_WRITES_FILE,
  noteStoreWrites,
} from "../../src/utils/store-writes.js";
import {
  createGitWorkspace,
  git,
  isolateKibiEnv,
  removeTempDir,
  restoreWorkspaceCwd,
  withCwd,
} from "../helpers/in-process-workspace.js";

/**
 * The store after a write sync did not compile, with the authored files put
 * back to what the last sync compiled.
 */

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

const REQUIREMENT = ".kb/requirements/REQ-orders.md";

async function run(
  cwd: string,
  spec: typeof upsertSpec | typeof querySpec,
  name: string,
  input: Record<string, unknown>,
): Promise<string> {
  const runtime = createCliRuntime({ workspaceRoot: cwd });
  const context = await runtime.open(spec, { workspaceRoot: cwd });
  const result = await executeOperation(name, input, context);
  await runtime.close(context, { status: "success", result });
  expect([result.exitCode, result.stderr ?? ""]).toEqual([0, ""]);
  return result.stdout ?? "";
}

const upsert = (cwd: string, id: string, title: string) =>
  run(cwd, upsertSpec, "kb_upsert", {
    type: "req",
    id,
    properties: { title, status: "open", semantic_text: "Orders are limited." },
  });

const stored = (cwd: string, id: string) =>
  run(cwd, querySpec, "kb_query", { id });

const sync = (cwd: string, options: Parameters<typeof syncCommand>[0] = {}) =>
  withCwd(cwd, () => syncCommand({ quiet: true, ...options }));

const log = (cwd: string) =>
  path.join(branchStorePath(cwd, "main"), STORE_WRITES_FILE);
const noted = (cwd: string) =>
  existsSync(log(cwd)) ? readFileSync(log(cwd), "utf8") : "";

async function syncedWorkspace(): Promise<string> {
  restores.push(isolateKibiEnv());
  const cwd = createGitWorkspace();
  roots.push(cwd);
  await withCwd(cwd, () => initCommand({}));
  await upsert(cwd, "REQ-orders", "Orders are limited");
  git(cwd, "add -A");
  git(cwd, "commit -m base");
  await sync(cwd);
  return cwd;
}

describe("syncCommand after a write it did not compile", () => {
  test("compiles a written entity again from its reverted source", async () => {
    const cwd = await syncedWorkspace();
    const before = readFileSync(path.join(cwd, REQUIREMENT), "utf8");
    await upsert(cwd, "REQ-orders", "Orders are unlimited");
    expect(noted(cwd)).toContain("REQ-orders");
    writeFileSync(path.join(cwd, REQUIREMENT), before);

    await sync(cwd, { validateOnly: true });
    expect(noted(cwd)).toContain("REQ-orders");
    await sync(cwd);

    expect(await stored(cwd, "REQ-orders")).not.toContain("unlimited");
    expect(noted(cwd)).toBe("");
  }, 180_000);

  test("removes a written symbol its reverted manifest no longer declares", async () => {
    const cwd = await syncedWorkspace();
    mkdirSync(path.join(cwd, "src"));
    writeFileSync(
      path.join(cwd, "src/orders.ts"),
      "export function limit() {}\n",
    );
    await run(cwd, upsertSpec, "kb_upsert", {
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
    expect(await stored(cwd, "SYM-limit")).toContain('"count":1');
    git(cwd, "checkout HEAD -- .kb");
    git(cwd, "clean -qfd -- .kb");

    await sync(cwd);

    expect(await stored(cwd, "SYM-limit")).toContain('"count":0');
  }, 180_000);

  test("keeps a written entity whose file fails to compile", async () => {
    const cwd = await syncedWorkspace();
    await upsert(cwd, "REQ-broken", "Refunds are limited");
    writeFileSync(
      path.join(cwd, ".kb/requirements/REQ-broken.md"),
      "---\nid: [REQ-broken\n---\n",
    );

    await sync(cwd);

    expect(await stored(cwd, "REQ-broken")).toContain("Refunds are limited");
  }, 180_000);

  test("forgets a note once a sync with nothing to change or a rebuild covers it", async () => {
    const cwd = await syncedWorkspace();
    const store = branchStorePath(cwd, "main");

    noteStoreWrites(store, [{ id: "REQ-never-written" }]);
    await sync(cwd);
    expect(noted(cwd)).toBe("");

    noteStoreWrites(store, [{ id: "REQ-orders" }]);
    await sync(cwd, { rebuild: true });
    expect(noted(cwd)).toBe("");
  }, 180_000);
});
