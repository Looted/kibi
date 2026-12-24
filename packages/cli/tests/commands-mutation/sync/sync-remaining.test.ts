import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  compiledSyncCache,
  trackedRelationshipFiles,
} from "../../../src/commands/sync.js";
import type { NextSyncCache } from "../../../src/commands/sync.js";
import {
  type SourceQuarantine,
  pendingDriftQuarantine,
  pendingMissingQuarantine,
} from "../../../src/commands/sync/quarantine.js";
import * as renames from "../../../src/commands/sync/symbol-renames.js";
import * as untracked from "../../../src/commands/sync/untracked-targets.js";
import {
  EngineClient,
  enginePidPath,
  engineSocketPath,
} from "../../../src/engine.js";
import type { ExtractionResult } from "../../../src/extractors/markdown.js";
import { writePendingSourceReceipt } from "../../../src/operations/mutation/source-authoring.js";
import * as noGit from "../../../src/vcs/no-git-adoption.js";
import * as inventory from "../../../src/vcs/source-inventory.js";
import { createGitWorkspace, git } from "../../helpers/in-process-workspace.js";
import { type SyncHarness, emptyCache, syncHarness } from "./sync-harness.js";

const A = "docs/a.md";
const B = "docs/b.md";
const rel = (type: string, from: string, to: string) => ({ type, from, to });

describe("trackedRelationshipFiles outside Git", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true });
  });
  function workspace(): string {
    const root = mkdtempSync(path.join(os.tmpdir(), "kibi-shards-"));
    dirs.push(root);
    return root;
  }

  test("every YAML shard on disk is input, sorted, and a missing folder has none", () => {
    for (const order of [
      ["b.yaml", "a.yml", "c.yaml", "notes.md"],
      ["c.yaml", "notes.md", "a.yml", "b.yaml"],
      ["a.yml", "b.yaml", "c.yaml"],
    ].map((names) =>
      [...names, ...names].filter((_, i, all) => all.indexOf(_) === i),
    )) {
      const root = workspace();
      const dir = path.join(root, ".kb", "relationships");
      mkdirSync(dir, { recursive: true });
      for (const name of order) writeFileSync(path.join(dir, name), "x\n");
      expect(trackedRelationshipFiles(root, dir)).toEqual([
        path.join(dir, "a.yml"),
        path.join(dir, "b.yaml"),
        path.join(dir, "c.yaml"),
      ]);
    }
    // Enough names that no directory order returns them sorted by chance.
    const root = workspace();
    const dir = path.join(root, ".kb", "relationships");
    mkdirSync(dir, { recursive: true });
    const many = Array.from({ length: 60 }, (_, i) => `s${i + 10}.yaml`);
    for (let i = 0; i < many.length; i++) {
      writeFileSync(path.join(dir, many[(i * 37) % many.length] ?? ""), "x\n");
    }
    expect(trackedRelationshipFiles(root, dir)).toEqual(
      many.map((name) => path.join(dir, name)),
    );
    const bare = workspace();
    expect(
      trackedRelationshipFiles(bare, path.join(bare, ".kb", "relationships")),
    ).toEqual([]);
  });

  test("a repository Git cannot list vouches for no shard", () => {
    const root = workspace();
    const dir = path.join(root, ".kb", "relationships");
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, "a.yaml"), "x\n");
    mkdirSync(path.join(root, ".git"));
    expect(trackedRelationshipFiles(root, dir)).toEqual([]);
  });

  test("Git is asked only about the relationships folder", () => {
    const root = workspace();
    git(root, "init -q -b main --template=");
    const spy = spyOn(inventory, "authoredSourcesSync");
    try {
      trackedRelationshipFiles(root, path.join(root, ".kb", "relationships"));
      expect(spy.mock.calls).toEqual([[root, [".kb/relationships"]]]);
    } finally {
      spy.mockRestore();
    }
  });
});

describe("a pending shard whose file drifted", () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const root of roots.splice(0)) rmSync(root, { recursive: true });
  });

  function drifted() {
    const root = createGitWorkspace();
    roots.push(root);
    const dir = path.join(root, ".kb", "relationships");
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, "new.yaml"), "edited\n");
    writePendingSourceReceipt(
      root,
      ".kb/relationships/new.yaml",
      createHash("sha256").update("authored\n").digest("hex"),
    );
    return { root, dir };
  }

  test("is quarantined when the sync can leave a source out", () => {
    const { root, dir } = drifted();
    const quarantined: SourceQuarantine[] = [];
    expect(
      trackedRelationshipFiles(root, dir, false, undefined, quarantined),
    ).toEqual([]);
    expect(quarantined).toEqual([
      pendingDriftQuarantine(
        ".kb/relationships/new.yaml",
        createHash("sha256").update("authored\n").digest("hex"),
        createHash("sha256").update("edited\n").digest("hex"),
      ),
    ]);
  });

  test("stops the sync otherwise", () => {
    const { root, dir } = drifted();
    expect(() => trackedRelationshipFiles(root, dir)).toThrow(
      /\.kb\/relationships\/new\.yaml/,
    );
  });
});

describe("compiledSyncCache manifest hashes", () => {
  const next = (extra: Partial<NextSyncCache> = {}): NextSyncCache => ({
    hashes: { "a.md": "1", "m.yaml": "2" },
    seenAt: {},
    semanticHashes: {},
    semanticContracts: {},
    relationshipHashes: {},
    entityHashes: {},
    sourceEntityIds: {},
    shardRelationships: {},
    extractionFailures: {},
    quarantined: {},
    nowIso: "2026-01-01T00:00:00.000Z",
    ...extra,
  });

  test("a skipped manifest is left out of its byte hashes", () => {
    const cache = compiledSyncCache(
      next({ manifestBytesHashes: { "m.yaml": "mb", "n.yaml": "nb" } }),
      (key) => key === "n.yaml",
    );
    expect(cache.manifestBytesHashes).toStrictEqual({ "m.yaml": "mb" });
  });

  test("no byte hashes are written when the sync read none", () => {
    expect(compiledSyncCache(next(), () => false)).not.toHaveProperty(
      "manifestBytesHashes",
    );
    expect(
      compiledSyncCache(next({ manifestBytesHashes: {} }), () => false)
        .manifestBytesHashes,
    ).toStrictEqual({});
  });
});

describe("a sync", () => {
  let h: SyncHarness;
  beforeEach(() => {
    h = syncHarness();
  });
  afterEach(() => h.restore());

  function result(id: string, source: string, relationships: unknown[] = []) {
    return {
      entity: { id, type: "scenario", title: id, source },
      relationships,
    } as unknown as ExtractionResult;
  }
  function sources(markdown: string[], manifests: string[] = []) {
    h.world.discovery.markdownFiles = markdown.map((file) => h.path(file));
    h.world.discovery.manifestFiles = manifests.map((file) => h.path(file));
    for (const file of [...markdown, ...manifests])
      h.world.hashes[file] ??= `hash-${file}`;
  }
  function extracted(results: ExtractionResult[]) {
    h.set("processExtractions", async () => ({
      results,
      failures: [],
      failedCacheKeys: new Set<string>(),
      errors: [],
    }));
  }
  /** Have discovery quarantine `items`, as it does for a drifted receipt. */
  function quarantining(
    ...items: ReturnType<typeof pendingMissingQuarantine>[]
  ) {
    h.set("discoverSourceFiles", async (_root: string, options: never) => {
      (options as { quarantined?: unknown[] }).quarantined?.push(...items);
      return h.world.discovery;
    });
  }

  describe("the compiler lock", () => {
    test("waits as long as the caller allows, and by default as long as the lock says", async () => {
      const seen: unknown[][] = [];
      const acquire = (async (...args: unknown[]) => {
        seen.push(args);
        return { lock: "held" };
      }) as never;
      await h.run(
        { lockTimeoutMs: 1234 },
        { acquireSymbolCompilerLock: acquire },
      );
      await h.run({}, { acquireSymbolCompilerLock: acquire });
      expect(seen).toEqual([
        [h.world.root, { timeoutMs: 1234 }],
        [h.world.root, undefined],
      ]);
    });
  });

  describe("adopting a store recorded without Git", () => {
    test("announces what it adopted", async () => {
      const spy = spyOn(noGit, "adoptNoGitStore").mockReturnValue({
        notice: "took over the old store",
      } as never);
      try {
        await h.run();
        expect(spy.mock.calls as unknown[][]).toEqual([
          [h.world.root, h.world.attachment],
        ]);
        expect(h.errors).toEqual(["[KIBI] took over the old store"]);
      } finally {
        spy.mockRestore();
      }
    });

    test("says nothing when there was nothing to adopt", async () => {
      const spy = spyOn(noGit, "adoptNoGitStore").mockReturnValue(null);
      try {
        await h.run();
        expect(spy).toHaveBeenCalledTimes(1);
        expect(h.errors).toEqual([]);
      } finally {
        spy.mockRestore();
      }
    });

    test("is skipped by a validation and by a recovery", async () => {
      const spy = spyOn(noGit, "adoptNoGitStore").mockReturnValue({
        notice: "took over",
      } as never);
      try {
        await h.run({ validateOnly: true });
        await h.run({ recoveryBackupPath: h.path("backup") }).catch(() => {});
        expect(spy).not.toHaveBeenCalled();
        expect(h.errors).toEqual([]);
      } finally {
        spy.mockRestore();
      }
    });
  });

  describe("a rebuild that finds engine files", () => {
    const stopOrReclaim = () =>
      spyOn(EngineClient.prototype, "stopOrReclaim").mockResolvedValue(
        undefined as never,
      );

    test("reclaims an engine that left only its pid file", async () => {
      const spy = stopOrReclaim();
      try {
        const pid = enginePidPath(h.world.root, "main");
        mkdirSync(path.dirname(pid), { recursive: true });
        writeFileSync(pid, "1\n");
        await h.run({ rebuild: true }, { createProlog: () => h.fakeProlog() });
        expect(spy.mock.calls).toEqual([[{ holdsPublicationLease: true }]]);
      } finally {
        spy.mockRestore();
      }
    });

    test("reclaims nothing when no engine file exists", async () => {
      const spy = stopOrReclaim();
      try {
        await h.run({ rebuild: true }, { createProlog: () => h.fakeProlog() });
        expect(spy).not.toHaveBeenCalled();
      } finally {
        spy.mockRestore();
      }
    });

    test("reclaims an engine whose socket vanished under the lease", async () => {
      const spy = stopOrReclaim();
      try {
        const file = engineSocketPath(h.world.root, "main");
        mkdirSync(path.dirname(file), { recursive: true });
        writeFileSync(file, "");
        h.set("acquireEnginePublicationLease", () => {
          rmSync(file);
          return { release: () => {} };
        });
        await h.run({ rebuild: true }, { createProlog: () => h.fakeProlog() });
        expect(spy.mock.calls).toEqual([[{ holdsPublicationLease: true }]]);
      } finally {
        spy.mockRestore();
      }
    });

    test("names a reclaim that did not stop the engine", async () => {
      const pid = enginePidPath(h.world.root, "main");
      mkdirSync(path.dirname(pid), { recursive: true });
      writeFileSync(pid, "1\n");
      const spy = spyOn(EngineClient.prototype, "stopOrReclaim");
      try {
        spy.mockRejectedValueOnce(new Error("engine did not stop in time"));
        await expect(
          h.run({ rebuild: true }, { createProlog: () => h.fakeProlog() }),
        ).rejects.toMatchObject({
          message: "engine did not stop in time",
          code: "ENGINE_SHUTDOWN_TIMEOUT",
        });
        spy.mockRejectedValueOnce(new Error("socket is stuck"));
        await expect(
          h.run({ rebuild: true }, { createProlog: () => h.fakeProlog() }),
        ).rejects.toMatchObject({
          message: "socket is stuck",
          code: "ENGINE_SOCKET_UNREACHABLE",
        });
        spy.mockRejectedValueOnce("plain");
        await expect(
          h.run({ rebuild: true }, { createProlog: () => h.fakeProlog() }),
        ).rejects.toMatchObject({
          message: "plain",
          code: "ENGINE_SOCKET_UNREACHABLE",
        });
      } finally {
        spy.mockRestore();
      }
    });
  });

  describe("renamed symbol links", () => {
    const M1 = ".kb/symbols.yaml";
    const M2 = "other/symbols.yaml";
    let moveSpy: ReturnType<typeof spyOn>;
    let describeSpy: ReturnType<typeof spyOn>;
    beforeEach(() => {
      sources([], [M1, M2]);
      moveSpy = spyOn(renames, "moveRenamedSymbolLinks").mockImplementation(((
        file: string,
      ) => [{ file }]) as never);
      describeSpy = spyOn(
        renames,
        "describeMovedSymbolLinks",
      ).mockImplementation(
        ((moved: { file: string }, root: string, file: string) =>
          `moved in ${path.relative(root, moved.file)} via ${path.relative(root, file)}`) as never,
      );
    });
    afterEach(() => {
      moveSpy.mockRestore();
      describeSpy.mockRestore();
    });

    test("a compile moves each manifest's links and says what moved", async () => {
      await h.run();
      expect(moveSpy.mock.calls).toEqual([
        [h.path(M1), h.world.root],
        [h.path(M2), h.world.root],
      ]);
      expect(h.logs.slice(0, 2)).toEqual([
        `moved in ${M1} via ${M1}`,
        `moved in ${M2} via ${M2}`,
      ]);
    });

    test("a validation, and a compile-only run, leave the manifests alone", async () => {
      const staged = { createProlog: () => h.fakeProlog() };
      await h.run({ validateOnly: true }, staged);
      await h.run({ compileOnly: true }, staged);
      expect(moveSpy).not.toHaveBeenCalled();
      expect(h.logs.some((line) => line.startsWith("moved in"))).toBe(false);
    });
  });

  describe("quarantined sources", () => {
    test("each source is kept once, in the order it was found", async () => {
      sources([A, B]);
      const first = pendingMissingQuarantine(B, "h1");
      const other = pendingMissingQuarantine(A, "h2");
      const again = { ...first, receiptHash: "h3" };
      quarantining(first, other, again);
      const result = await h.run();
      expect(result.quarantined).toEqual([other, first]);
      expect(result.quarantineCount).toBe(2);
      // The copy found first is the one kept.
      expect(result.quarantined?.[1]?.receiptHash).toBe("h1");
    });

    test("a lone source stays quarantined", async () => {
      sources([A]);
      quarantining(pendingMissingQuarantine(A, "h1"));
      const result = await h.run();
      expect(result.quarantined?.map((item) => item.source)).toEqual([A]);
    });

    test("a quarantined shard keeps its edges, and no other source gets any", async () => {
      const shard = ".kb/relationships/new.yaml";
      sources([A]);
      quarantining(
        pendingMissingQuarantine(shard, "h1"),
        pendingMissingQuarantine(A, "h2"),
      );
      h.world.cache = emptyCache({
        hashes: { [A]: "old" },
        shardRelationships: { [shard]: ["depends_on\0REQ-1\0REQ-2"] },
      });
      await h.run();
      const written = h.written()[0];
      // Its edges are still wanted, so none is retracted.
      expect(written?.shardRelationships).toStrictEqual({
        [shard]: ["depends_on\0REQ-1\0REQ-2"],
      });
      // With nothing compiled before, no hash is invented.
      expect(Object.keys(written?.relationshipHashes ?? {})).toEqual([]);
      expect(h.calls["engine.query"]).toBeUndefined();
    });

    test("a quarantined shard with no earlier edges has none now", async () => {
      const shard = ".kb/relationships/new.yaml";
      sources([A]);
      quarantining(pendingMissingQuarantine(shard, "h1"));
      await h.run();
      expect(h.written()[0]?.shardRelationships).toStrictEqual({ [shard]: [] });
    });

    test("it counts the relationships a source blocks, old ids and new", async () => {
      sources([A, B]);
      quarantining(pendingMissingQuarantine(A, "h1"));
      h.world.cache = emptyCache({
        hashes: { [A]: "old", [B]: "old" },
        sourceEntityIds: { [A]: ["REQ-OLD"] },
      });
      extracted([
        result("REQ-NEW", A),
        result("REQ-B", B, [
          rel("relates_to", "REQ-B", "REQ-OLD"),
          rel("relates_to", "REQ-B", "REQ-NEW"),
          rel("relates_to", "REQ-B", "REQ-C"),
        ]),
      ]);
      const out = await h.run();
      expect(out.quarantined?.[0]?.blockedRelationships).toBe(2);
      expect(h.written()[0]?.quarantined?.[A]).toMatchObject({
        blockedRelationships: 2,
      });
    });

    test("a source declaring nothing blocks nothing", async () => {
      sources([A, B]);
      quarantining(pendingMissingQuarantine(A, "h1"));
      extracted([result("REQ-B", B, [rel("relates_to", "REQ-B", "REQ-C")])]);
      const out = await h.run();
      expect(out.quarantined?.[0]?.blockedRelationships).toBe(0);
    });

    test("an edge cut by a quarantined end is not also reported as dangling", async () => {
      sources([A, B]);
      quarantining(pendingMissingQuarantine(A, "h1"));
      h.world.cache = emptyCache({
        hashes: { [A]: "old" },
        sourceEntityIds: { [A]: ["REQ-Q"] },
      });
      extracted([result("REQ-B", B)]);
      const dangling = (from: string, to: string, error: string) => ({
        relationship: rel("relates_to", from, to),
        error,
      });
      h.set("validateRelationships", () => [
        // The missing end is the quarantined one: not reported.
        dangling("REQ-Q", "REQ-B1", "missing_from"),
        dangling("REQ-B2", "REQ-Q", "missing_to"),
        // The missing end is another one, whatever the other end is.
        dangling("REQ-X3", "REQ-Q", "missing_from"),
        dangling("REQ-Q", "REQ-Y4", "missing_to"),
      ]);
      await h.run();
      expect(h.warnings.filter((line) => line.startsWith("  - "))).toEqual([
        "  - missing_from: relates_to REQ-X3 -> REQ-Q (REQ-X3 is not in this branch's sources)",
        "  - missing_to: relates_to REQ-Q -> REQ-Y4 (REQ-Y4 is not in this branch's sources)",
      ]);
      expect(h.warnings).toContain("Warning: 2 dangling relationship(s) found");
    });

    test("a source whose inventory failed is not compiled", async () => {
      sources([A, B]);
      const inventoried = (id: string, source: string) =>
        ({
          entity: {
            id,
            type: "req",
            title: id,
            source,
            semantic_inventory_version: 1,
          },
          relationships: [],
        }) as unknown as ExtractionResult;
      extracted([inventoried("REQ-BAD", A), inventoried("REQ-GOOD", B)]);
      h.set("validateSemanticInventoryBoundary", (payload: { id: string }) => ({
        sourceHash: "s",
        errors: payload.id === "REQ-BAD" ? ["stale"] : [],
      }));
      const out = await h.run();
      expect(out.quarantined?.map((item) => item.source)).toEqual([A]);
      const persisted = h.calls.persistEntities?.[0]?.[1] as ExtractionResult[];
      expect(persisted.map(({ entity }) => entity.id)).toEqual(["REQ-GOOD"]);
    });
  });

  describe("manifest byte hashes", () => {
    test("a cache written beside manifests records their bytes", async () => {
      sources([A], [".kb/symbols.yaml"]);
      await h.run();
      expect(h.written()[0]?.manifestBytesHashes).toStrictEqual({
        ".kb/symbols.yaml": "hash-.kb/symbols.yaml",
      });
    });

    test("a cache written without manifests records none", async () => {
      sources([A]);
      await h.run();
      expect(h.written()[0]).not.toHaveProperty("manifestBytesHashes");
    });
  });

  describe("untracked authored files", () => {
    const reasons = () =>
      spyOn(untracked, "untrackedAuthoredSourceReasons").mockReturnValue([
        { detail: "docs/x.md is untracked.", remediation: "Stage it." },
      ] as never);
    const note = "Note: docs/x.md is untracked. Stage it.";

    test("a sync that finds nothing to compile names them", async () => {
      const spy = reasons();
      try {
        const now = new Date().toISOString();
        sources([A, B]);
        h.world.cache = emptyCache({
          hashes: { [A]: `hash-${A}`, [B]: `hash-${B}` },
          seenAt: { [A]: now, [B]: now },
          entityHashes: {},
          sourceEntityIds: {},
        });
        // One source was edited, and fails to extract: nothing to publish.
        h.world.hashes[B] = "edited";
        h.set("processExtractions", async () => ({
          results: [],
          failures: [{ file: h.path(B), message: "bad" }],
          failedCacheKeys: new Set([B]),
          errors: [],
        }));
        await h.run();
        expect(h.calls.writeSyncCache).toHaveLength(1);
        expect(h.logs).toEqual([
          "✓ Imported 0 entities, 0 relationships (no changes)",
        ]);
        expect(h.warnings).toContain(note);
      } finally {
        spy.mockRestore();
      }
    });

    test("a sync whose cache is fresh names them", async () => {
      const spy = reasons();
      try {
        const now = new Date().toISOString();
        sources([A]);
        h.world.cache = emptyCache({
          hashes: { [A]: `hash-${A}` },
          seenAt: { [A]: now },
          entityHashes: {},
          sourceEntityIds: {},
        });
        await h.run();
        expect(h.calls.processExtractions).toBeUndefined();
        expect(h.warnings).toEqual([note]);
      } finally {
        spy.mockRestore();
      }
    });

    test("a sync that publishes through the engine names them", async () => {
      const spy = reasons();
      try {
        sources([A]);
        extracted([result("SC-A", A)]);
        await h.run();
        expect(h.warnings).toEqual([note]);
      } finally {
        spy.mockRestore();
      }
    });

    test("a staged sync names them", async () => {
      const spy = reasons();
      try {
        sources([A]);
        extracted([result("SC-A", A)]);
        await h.run({}, { createProlog: () => h.fakeProlog() });
        expect(h.warnings).toEqual([note]);
      } finally {
        spy.mockRestore();
      }
    });
  });
});
