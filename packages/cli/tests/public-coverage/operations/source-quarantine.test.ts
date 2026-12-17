import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { engineStopCommand } from "../../../src/commands/engine.js";
import { initCommand } from "../../../src/commands/init.js";
import { syncCommand } from "../../../src/commands/sync.js";
import { writePendingSourceReceipt } from "../../../src/operations/mutation/source-authoring.js";
import { executeSearch } from "../../../src/public/operations/discovery-executors.js";
import { nodeFilesystem } from "../../../src/public/operations/node-ports.js";
import type { OperationContext } from "../../../src/public/operations/runtime-types.js";
import {
  collectSourceQuarantineViolations,
  currentQuarantine,
  isGitWorkspace,
  quarantineViolations,
  quarantinedEntityIds,
  recordedQuarantine,
} from "../../../src/public/operations/source-quarantine.js";
import { resolveReadBranchAttachment } from "../../../src/utils/branch-resolver.js";
import {
  createGitWorkspace,
  git,
  isolateKibiEnv,
  removeTempDir,
  restoreWorkspaceCwd,
  withCwd,
} from "../../helpers/in-process-workspace.js";

const roots: string[] = [];
const restores: Array<() => void> = [];

afterEach(async () => {
  for (const restore of restores.splice(0)) restore();
  restoreWorkspaceCwd();
  for (const root of roots.splice(0)) {
    try {
      await withCwd(root, () => engineStopCommand());
    } catch {
      // Fixtures that never started an engine.
    }
    removeTempDir(root);
  }
});

function write(root: string, relative: string, text: string): void {
  mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
  writeFileSync(path.join(root, relative), text);
}

function requirement(id: string, status = "open", idLine = true): string {
  return `---\n${idLine ? `id: ${id}\n` : ""}title: ${id}\nstatus: ${status}\ntype: req\n---\n\nMust remain independently testable.\n`;
}

async function quarantinedWorkspace(): Promise<string> {
  restores.push(isolateKibiEnv());
  const root = createGitWorkspace();
  roots.push(root);
  await withCwd(root, () => initCommand({}));
  write(root, ".kb/requirements/REQ-OLD.md", requirement("REQ-OLD"));
  git(root, "add .kb");
  git(root, "commit --no-verify -m base");
  await syncCommand({ workspaceRoot: root, quiet: true });
  write(root, ".kb/requirements/REQ-NEW.md", requirement("REQ-NEW"));
  write(root, ".kb/requirements/REQ-BAD.md", requirement("REQ-BAD", "wip"));
  // A file with no `id` line is named by its file.
  write(
    root,
    ".kb/requirements/REQ-NOID.md",
    requirement("REQ-NOID", "wip", false),
  );
  git(root, "add .kb");
  git(root, "commit --no-verify -m more");
  write(
    root,
    ".kb/scenarios/SCEN-PENDING.md",
    "---\nid: SCEN-PENDING\ntitle: Pending\nstatus: active\ntype: scenario\n---\n\nGiven a, when b, then c.\n",
  );
  writePendingSourceReceipt(
    root,
    ".kb/scenarios/SCEN-PENDING.md",
    "a".repeat(64),
  );
  await syncCommand({ workspaceRoot: root, quiet: true });
  return root;
}

/** A search over the workspace's own sources, with its branch store attached. */
async function search(root: string, query: string) {
  const attachment = resolveReadBranchAttachment(root);
  if ("error" in attachment) throw new Error(attachment.error);
  const result = await executeSearch({ query }, {
    workspaceRoot: root,
    signal: new AbortController().signal,
    clock: () => new Date("2026-12-16T00:00:00Z"),
    fs: nodeFilesystem,
    branchAttachment: attachment,
    prolog: {
      // The store holds the entity as it last compiled.
      query: async () => ({ success: true, bindings: { Present: "[]" } }),
      nextSolution: async () => null,
      save: async () => ({ success: true, bindings: {} }),
      searchEntities: async () => ({ entities: [], count: 0 }),
    },
  } as unknown as OperationContext);
  return result.structuredContent as unknown as {
    notes?: string[];
    meta?: {
      staleReasons: Array<{
        code: string;
        path: string;
        entityIds?: string[];
      }>;
    };
    results: Array<{ entity: { id: string } }>;
  };
}

describe("kb_search over a quarantined source", () => {
  test("still finds the requirement, names the quarantined source and gives its fix rather than kibi sync", async () => {
    const root = await quarantinedWorkspace();
    const found = await search(root, "remain independently testable");
    expect(found.results.map((row) => row.entity.id)).toContain("REQ-BAD");
    const bad = found.notes?.find((entry) => entry.startsWith("REQ-BAD"));
    expect(bad).toContain(
      "comes from .kb/requirements/REQ-BAD.md, a quarantined source",
    );
    expect(bad).toContain("Run 'kibi migrate --yes'");
    const inventory = found.notes?.find((entry) => entry.startsWith("REQ-NEW"));
    expect(inventory).toContain("Run 'kibi migrate'");
    // No note sends the person to a sync that cannot lift the quarantine.
    expect(found.notes?.join(" ")).not.toContain("Run `kibi sync`");
    expect(found.meta?.staleReasons.map(({ code }) => code)).toContain(
      "source_extraction_failed",
    );
  }, 120_000);
});

describe("an authored file Git does not track", () => {
  test("sync names it, and search says to stage it instead of syncing again", async () => {
    restores.push(isolateKibiEnv());
    const root = createGitWorkspace();
    roots.push(root);
    await withCwd(root, () => initCommand({}));
    write(root, ".kb/requirements/REQ-OLD.md", requirement("REQ-OLD"));
    git(root, "add .kb");
    git(root, "commit --no-verify -m base");
    await syncCommand({ workspaceRoot: root, quiet: true });
    write(root, ".kb/requirements/REQ-HAND.md", requirement("REQ-HAND"));
    const warn = spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      await syncCommand({ workspaceRoot: root, quiet: true });
      expect(warn.mock.calls.map(([line]) => String(line))).toContain(
        "Note: .kb/requirements/REQ-HAND.md is not tracked by Git and no pending-source receipt covers it, so sync ignores it and what it declares is missing from the KB. Run `git add .kb/requirements/REQ-HAND.md` (staging is enough), then kibi sync.",
      );
    } finally {
      warn.mockRestore();
    }
    const found = await search(root, "remain independently testable");
    expect(found.meta?.staleReasons).toContainEqual({
      code: "untracked_authored_source",
      path: ".kb/requirements/REQ-HAND.md",
      entityIds: [],
    });
    // The stub store holds nothing, so REQ-OLD is unindexed; REQ-HAND is
    // already reported by its untracked file.
    expect(
      found.meta?.staleReasons.filter(
        ({ code, path: source }) =>
          code === "unindexed_corpus_entity" &&
          source === ".kb/requirements/REQ-HAND.md",
      ),
    ).toEqual([]);
  }, 120_000);
});

describe("source-quarantined", () => {
  test("every quarantined source is one blocking finding with its code and fix", async () => {
    const root = await quarantinedWorkspace();

    const recorded = recordedQuarantine(root);
    expect(recorded.map(({ source, code }) => [source, code])).toEqual([
      [".kb/requirements/REQ-BAD.md", "SOURCE_EXTRACTION_FAILED"],
      [".kb/requirements/REQ-NEW.md", "INVENTORY_INGESTION_FAILED"],
      [".kb/requirements/REQ-NOID.md", "SOURCE_EXTRACTION_FAILED"],
      [".kb/scenarios/SCEN-PENDING.md", "PENDING_SOURCE_HASH_DRIFT"],
    ]);

    const current = await currentQuarantine(root);
    expect(current.map(({ source, code }) => [source, code])).toEqual(
      recorded.map(({ source, code }) => [source, code]),
    );

    const findings = await collectSourceQuarantineViolations(root);
    expect(findings).toHaveLength(4);
    expect(findings[1]).toMatchObject({
      rule: "source-quarantined",
      entityId: ".kb/requirements/REQ-NEW.md",
      source: ".kb/requirements/REQ-NEW.md",
      description: expect.stringContaining(
        ".kb/requirements/REQ-NEW.md is quarantined (INVENTORY_INGESTION_FAILED)",
      ),
      suggestion: expect.stringMatching(/kibi migrate.*Then rerun kb_check\.$/),
      evidence: {
        code: "INVENTORY_INGESTION_FAILED",
        source: ".kb/requirements/REQ-NEW.md",
        blockedRelationships: 0,
      },
    });
  }, 120_000);

  test("a finding says how many relationships its source blocks", () => {
    const [finding] = quarantineViolations([
      {
        source: ".kb/requirements/REQ-A.md",
        code: "SOURCE_EXTRACTION_FAILED",
        message: "bad",
        fix: "Fix it.",
        blockedRelationships: 3,
      },
    ]);
    expect(finding?.description).toBe(
      ".kb/requirements/REQ-A.md is quarantined (SOURCE_EXTRACTION_FAILED), so the entities and relationships it declares are left out of the compiled KB: bad It blocks 3 relationship(s).",
    );
  });

  test("a quarantined source declares the ids it compiled and the id it states now", async () => {
    const root = await quarantinedWorkspace();
    const ids = quarantinedEntityIds(root, [
      {
        source: ".kb/requirements/REQ-NEW.md",
        code: "INVENTORY_INGESTION_FAILED",
        message: "m",
        fix: "f",
        blockedRelationships: 0,
      },
      {
        source: ".kb/requirements/REQ-NOID.md",
        code: "SOURCE_EXTRACTION_FAILED",
        message: "m",
        fix: "f",
        blockedRelationships: 0,
      },
      {
        source: ".kb/requirements/REQ-OLD.md",
        code: "SOURCE_EXTRACTION_FAILED",
        message: "m",
        fix: "f",
        blockedRelationships: 0,
      },
      {
        source: ".kb/requirements/REQ-DELETED.md",
        code: "PENDING_SOURCE_MISSING",
        message: "m",
        fix: "f",
        blockedRelationships: 0,
      },
    ]);
    expect([...ids].sort()).toEqual([
      "REQ-DELETED",
      "REQ-NEW",
      "REQ-NOID",
      "REQ-OLD",
    ]);
    // A source whose file cannot be read states no id.
    mkdirSync(path.join(root, ".kb/requirements/REQ-DIR.md"));
    expect([
      ...quarantinedEntityIds(root, [
        {
          source: ".kb/requirements/REQ-DIR.md",
          code: "SOURCE_EXTRACTION_FAILED",
          message: "m",
          fix: "f",
          blockedRelationships: 0,
        },
      ]),
    ]).toEqual(["REQ-DIR"]);
  }, 120_000);

  test("a clean workspace, a workspace without a store and one outside Git report nothing", async () => {
    restores.push(isolateKibiEnv());
    const root = createGitWorkspace();
    roots.push(root);
    expect(isGitWorkspace(root)).toBe(true);
    expect(recordedQuarantine(root)).toEqual([]);
    expect(await collectSourceQuarantineViolations(root)).toEqual([]);

    const outside = mkdtempSync(path.join(tmpdir(), "kibi-not-git-"));
    try {
      expect(isGitWorkspace(outside)).toBe(false);
      expect(await currentQuarantine(outside)).toEqual([]);
      expect(recordedQuarantine(outside)).toEqual([]);
    } finally {
      rmSync(outside, { recursive: true });
    }
  });
});
