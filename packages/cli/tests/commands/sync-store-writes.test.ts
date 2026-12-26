import { afterEach, describe, expect, spyOn, test } from "bun:test";
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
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
  noteStoreWrites,
  readStoreWrites,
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

/** The context, running `before` when it is about to commit its upsert. */
function pausedAtStoreWrite<Context extends { prolog?: unknown }>(
  context: Context,
  before: () => Promise<void>,
): Context {
  const prolog = context.prolog as {
    query: (...args: unknown[]) => Promise<unknown>;
  };
  const paused = new Proxy(prolog, {
    get(target, key) {
      if (key !== "query") {
        const value = Reflect.get(target, key);
        return typeof value === "function" ? value.bind(target) : value;
      }
      return async (...args: unknown[]) => {
        if (String(args[0]).includes("kb_commit_upsert")) await before();
        return target.query(...args);
      };
    },
  });
  return { ...context, prolog: paused };
}

async function run(
  cwd: string,
  spec: typeof upsertSpec | typeof querySpec,
  name: string,
  input: Record<string, unknown>,
  beforeStoreWrite?: () => Promise<void>,
): Promise<string> {
  const runtime = createCliRuntime({ workspaceRoot: cwd });
  const context = await runtime.open(spec, { workspaceRoot: cwd });
  const result = await executeOperation(
    name,
    input,
    beforeStoreWrite === undefined
      ? context
      : pausedAtStoreWrite(context, beforeStoreWrite),
  );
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

const noted = (cwd: string) =>
  readStoreWrites(branchStorePath(cwd, "main")).writes.map(({ id }) => id);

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
    expect(noted(cwd)).toStrictEqual([]);
  }, 180_000);

  test("keeps the note of a write that reaches the store after a sync", async () => {
    const cwd = await syncedWorkspace();
    const before = readFileSync(path.join(cwd, REQUIREMENT), "utf8");
    let synced = 0;

    // The file is reverted and a sync runs between the note and the write.
    await run(
      cwd,
      upsertSpec,
      "kb_upsert",
      {
        type: "req",
        id: "REQ-orders",
        properties: {
          title: "Orders are unlimited",
          status: "open",
          semantic_text: "Orders are limited.",
        },
      },
      async () => {
        writeFileSync(path.join(cwd, REQUIREMENT), before);
        await sync(cwd);
        synced += 1;
      },
    );
    expect(synced).toBe(1);
    expect(await stored(cwd, "REQ-orders")).toContain("unlimited");
    expect(noted(cwd)).toContain("REQ-orders");

    await sync(cwd);

    expect(await stored(cwd, "REQ-orders")).not.toContain("unlimited");
    expect(noted(cwd)).toStrictEqual([]);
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

  test.each([
    ["a plain sync compiles everything again and names it", {}, 1],
    ["--rebuild does not depend on it", { rebuild: true }, 0],
  ] as const)(
    "with a note that cannot be read, %s",
    async (_label, options, warnings) => {
      const cwd = await syncedWorkspace();
      const before = readFileSync(path.join(cwd, REQUIREMENT), "utf8");
      // The unreadable note stands for this write: nothing names what it wrote.
      await upsert(cwd, "REQ-orders", "Orders are unlimited");
      writeFileSync(path.join(cwd, REQUIREMENT), before);
      const directory = path.join(branchStorePath(cwd, "main"), "store-writes");
      rmSync(directory, { recursive: true });
      mkdirSync(directory);
      const note = path.join(directory, "99999999-bbbb.json");
      writeFileSync(note, "");
      const warn = spyOn(console, "warn").mockImplementation(() => {});

      await sync(cwd, options);

      const named = warn.mock.calls.filter(([message]) =>
        String(message).includes(note),
      );
      warn.mockRestore();
      expect(named).toHaveLength(warnings);
      expect(await stored(cwd, "REQ-orders")).not.toContain("unlimited");
      expect(readdirSync(directory)).toStrictEqual([]);
    },
    180_000,
  );

  test("forgets a note once a sync with nothing to change or a rebuild covers it", async () => {
    const cwd = await syncedWorkspace();
    const store = branchStorePath(cwd, "main");

    noteStoreWrites(store, [{ id: "REQ-never-written" }])();
    await sync(cwd);
    expect(noted(cwd)).toStrictEqual([]);

    noteStoreWrites(store, [{ id: "REQ-orders" }])();
    await sync(cwd, { rebuild: true });
    expect(noted(cwd)).toStrictEqual([]);
  }, 180_000);
});
