import { afterEach, describe, expect, mock, spyOn, test } from "bun:test";
import { AsyncLocalStorage } from "node:async_hooks";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { checkCommand } from "../../../src/commands/check.js";
import * as stagedConsistency from "../../../src/traceability/staged-consistency.js";
import * as inventoryDrift from "../../../src/traceability/staged-inventory-drift.js";
import * as tempKb from "../../../src/traceability/temp-kb.js";
import {
  captureIo,
  createGitWorkspace,
  git,
  isolateKibiEnv,
  removeTempDir,
  restoreWorkspaceCwd,
  withCwd,
} from "../../helpers/in-process-workspace.js";

const roots: string[] = [];
const restores: Array<() => void> = [];

afterEach(() => {
  mock.restore();
  for (const restore of restores.splice(0)) restore();
  restoreWorkspaceCwd();
  for (const root of roots.splice(0)) removeTempDir(root);
});

const REQ =
  "---\nid: REQ-1\ntitle: Req one\nstatus: open\ntype: req\n---\n\nThe system does one thing.\n\n## Context\n\nWhy it matters.\n";
const SOURCE = "export function a() {\n  return 1;\n}\n";

function stagedRepo(
  files: Record<string, string>,
  committed: Record<string, string> = {},
): string {
  restores.push(isolateKibiEnv());
  const root = createGitWorkspace("main");
  roots.push(root);
  const put = (entries: Record<string, string>) => {
    for (const [relative, content] of Object.entries(entries)) {
      const absolute = path.join(root, relative);
      mkdirSync(path.dirname(absolute), { recursive: true });
      writeFileSync(absolute, content);
    }
    git(root, "add -A");
  };
  if (Object.keys(committed).length > 0) {
    put(committed);
    git(root, "commit --no-verify -qm base");
  }
  put(files);
  return root;
}

async function stagedCheck(root: string) {
  const io = captureIo();
  try {
    return await withCwd(root, () =>
      checkCommand({
        staged: true,
        kbPath: path.join(root, "kb-store"),
      }),
    );
  } finally {
    io.restore();
  }
}

/**
 * Every scratch store the gate projects for its symbol rules, as it is handed
 * out. The consistency check projects its own store through the same function
 * and disposes it itself; it is left out.
 */
function recordProjectedStores() {
  const stores: string[] = [];
  const inConsistency = new AsyncLocalStorage<true>();
  const consistency = stagedConsistency.collectIntroducedConsistencyViolations;
  spyOn(
    stagedConsistency,
    "collectIntroducedConsistencyViolations",
  ).mockImplementation((...args) =>
    inConsistency.run(true, () => consistency(...args)),
  );
  const original = tempKb.projectedTempKb;
  spyOn(tempKb, "projectedTempKb").mockImplementation(
    async (entities, cacheDir) => {
      const ctx = await original(entities, cacheDir);
      if (inConsistency.getStore() === undefined) stores.push(ctx.tempDir);
      return ctx;
    },
  );
  return stores;
}

describe("the staged gate's early work", () => {
  test("a consistency refusal disposes the symbol store started beside it", async () => {
    const root = stagedRepo({
      ".kb/requirements/REQ-1.md": REQ,
      "src/a.ts": SOURCE,
    });
    const stores = recordProjectedStores();
    spyOn(
      stagedConsistency,
      "collectIntroducedConsistencyViolations",
    ).mockResolvedValue([
      { rule: "domain-contradictions", entityId: "REQ-1", description: "x" },
    ] as never);
    expect(await stagedCheck(root)).toStrictEqual({ exitCode: 1 });
    expect(stores).toHaveLength(1);
    expect(existsSync(stores[0] as string)).toBe(false);
  });

  test("a later refusal disposes the symbol store as well", async () => {
    const root = stagedRepo({
      ".kb/requirements/REQ-1.md": REQ,
      "src/a.ts": SOURCE,
    });
    const stores = recordProjectedStores();
    spyOn(inventoryDrift, "stagedInventoryDriftViolations").mockReturnValue([
      { rule: "semantic-inventory", message: "REQ-1 prose changed" },
    ] as never);
    expect(await stagedCheck(root)).toStrictEqual({ exitCode: 1 });
    expect(stores).toHaveLength(1);
    expect(existsSync(stores[0] as string)).toBe(false);
  });

  test("a failing consistency run surfaces its error and still disposes the symbol store", async () => {
    const root = stagedRepo({
      ".kb/requirements/REQ-1.md": REQ,
      "src/a.ts": SOURCE,
    });
    const stores = recordProjectedStores();
    spyOn(
      stagedConsistency,
      "collectIntroducedConsistencyViolations",
    ).mockRejectedValue(new Error("consistency exploded"));
    const io = captureIo();
    try {
      const result = await withCwd(root, () =>
        checkCommand({ staged: true, kbPath: path.join(root, "kb-store") }),
      );
      expect(result).toStrictEqual({ exitCode: 1 });
      expect(io.logText() + io.errorText()).toContain("consistency exploded");
    } finally {
      io.restore();
    }
    expect(stores).toHaveLength(1);
    expect(existsSync(stores[0] as string)).toBe(false);
  });

  test("a gate that consumes the symbol store leaves nothing behind", async () => {
    const root = stagedRepo({
      ".kb/requirements/REQ-1.md": REQ,
      "src/a.ts": SOURCE,
    });
    const stores = recordProjectedStores();
    await stagedCheck(root);
    expect(stores.length).toBeLessThanOrEqual(1);
    for (const store of stores) expect(existsSync(store)).toBe(false);
  });

  test("no store is made when no source file is staged and no symbol changed", async () => {
    const root = stagedRepo({ ".kb/requirements/REQ-1.md": REQ });
    const stores = recordProjectedStores();
    await stagedCheck(root);
    expect(stores).toHaveLength(0);
  });

  test("a staged symbol manifest without staged sources still gets its store, and disposes it", async () => {
    const root = stagedRepo(
      {
        ".kb/symbols.yaml":
          "symbols:\n  - id: SYM-1\n    title: a\n    sourceFile: src/a.ts\n    links: [REQ-1]\n",
      },
      { ".kb/requirements/REQ-1.md": REQ, "src/a.ts": SOURCE },
    );
    const stores = recordProjectedStores();
    await stagedCheck(root);
    expect(stores).toHaveLength(1);
    expect(existsSync(stores[0] as string)).toBe(false);
  });
});
