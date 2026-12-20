import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  truncateSync,
  writeFileSync,
} from "node:fs";
import os, { tmpdir } from "node:os";
import path from "node:path";
import type {
  ExtractedEntity,
  ExtractionResult,
} from "../../src/extractors/markdown.js";
import { PrologProcess, type QueryResult } from "../../src/prolog.js";
import { escapeAtom } from "../../src/prolog/codec.js";
import * as cacheModule from "../../src/traceability/projection-cache.js";
import {
  PROJECTION_CACHE_MANIFEST_FILE,
  PROJECTION_CACHE_SNAPSHOT_FILE,
  PROJECTION_CACHE_VERSION,
  PROJECTION_DELTA_LIMIT,
  type ProjectedEntity,
  currentProjectionCacheKey,
  discardProjectionFile,
  ensurePrivateCacheDirectory,
  projectionCacheKey,
  projectionCacheLocation,
  projectionCachePaths,
  projectionDelta,
  readProjectionCache,
  resetProjectionCacheKeyForTests,
  writeProjectionCache,
} from "../../src/traceability/projection-cache.js";
import {
  type TempKbContext,
  _setPrologFactory,
  cleanupTempKb,
  projectBase,
  projectedTempKb,
  projectionEntities,
  resetModuleState,
} from "../../src/traceability/temp-kb.js";

// A stamp from before this process started is an authored one: it is hashed.
const AUTHORED = "2026-04-05T00:00:00.000Z";

type Spec = {
  id: string;
  type: string;
  title?: string;
  to?: Array<[string, string]>;
};

function result({ id, type, title, to = [] }: Spec): ExtractionResult {
  return {
    entity: {
      id,
      type,
      title: title ?? id,
      status: "open",
      created_at: AUTHORED,
      updated_at: AUTHORED,
      source: `.kb/${id}.md`,
    } as ExtractedEntity,
    relationships: to.map(([rel, target]) => ({
      type: rel,
      from: id,
      to: target,
    })) as ExtractionResult["relationships"],
  };
}

/** A small knowledge base with links in every direction the gate reads. */
function base(): Spec[] {
  return [
    { id: "REQ-1", type: "req", to: [["verified_by", "TEST-1"]] },
    {
      id: "REQ-2",
      type: "req",
      to: [
        ["verified_by", "TEST-2"],
        ["depends_on", "REQ-1"],
      ],
    },
    { id: "REQ-3", type: "req", to: [["relates_to", "REQ-1"]] },
    { id: "REQ-4", type: "req" },
    { id: "TEST-1", type: "test", to: [["validates", "REQ-1"]] },
    { id: "TEST-2", type: "test", to: [["validates", "REQ-2"]] },
    { id: "TEST-3", type: "test" },
    { id: "ADR-1", type: "adr" },
    { id: "SYM-1", type: "symbol", to: [["implements", "REQ-1"]] },
    { id: "SYM-2", type: "symbol", to: [["covered_by", "TEST-2"]] },
    { id: "SYM-3", type: "symbol", to: [["constrained_by", "ADR-1"]] },
    { id: "SCEN-1", type: "scenario", to: [["verified_by", "TEST-3"]] },
    { id: "FLAG-1", type: "flag", to: [["guards", "REQ-4"]] },
    // Enough other entities that one entity's links stay under the delta limit.
    ...Array.from({ length: 24 }, (_, i) => ({
      id: `REQ-F${i}`,
      type: "req",
    })),
  ];
}

const results = (specs: Spec[]) => specs.map(result);

function edit(specs: Spec[], id: string, change: Partial<Spec>): Spec[] {
  return specs.map((spec) => (spec.id === id ? { ...spec, ...change } : spec));
}

const without = (specs: Spec[], id: string) =>
  specs.filter((spec) => spec.id !== id);

let sandbox = "";
let storeDir = "";
const contexts: TempKbContext[] = [];

beforeEach(() => {
  sandbox = mkdtempSync(path.join(tmpdir(), "kibi-projection-cache-"));
  storeDir = path.join(sandbox, "xdg", "kibi", "projection", "id");
  expect(ensurePrivateCacheDirectory(storeDir)).toBe(true);
});

afterEach(async () => {
  for (const ctx of contexts.splice(0)) await cleanupTempKb(ctx.tempDir);
  resetModuleState();
  _setPrologFactory();
  resetProjectionCacheKeyForTests();
  rmSync(sandbox, { recursive: true, force: true });
});

async function project(specs: Spec[], dir: string | null = storeDir) {
  const projected = await projectBase(results(specs), dir ?? undefined);
  contexts.push(projected.ctx);
  return projected;
}

async function fresh(specs: Spec[]): Promise<TempKbContext> {
  const ctx = await projectedTempKb(results(specs));
  contexts.push(ctx);
  return ctx;
}

/**
 * Everything the gate can read from a scratch store, as sorted text: the RDF
 * triples with their graph left out (a restored store names its own), the
 * relationship and entity indexes, and the audit changesets (none expected).
 */
async function dump(ctx: TempKbContext): Promise<string[]> {
  const file = path.join(ctx.tempDir, "dump.txt");
  const goal = [
    "findall(rdf(S, P, O), rdf_db:rdf(S, P, O), Triples)",
    "findall(index(Name, A, B), (member(Name-Goal, [entity-kb:kb_index_entity(A, B), type-kb:kb_index_type(A, B), tag-kb:kb_index_tag(A, B), source-kb:kb_index_source(A, B), token-kb:kb_index_token(A, B)]), call(Goal)), Indexes)",
    "findall(count(C), kb:kb_index_entity_count(C), Counts)",
    "findall(dirty, kb:kb_index_dirty, Dirty)",
    "findall(edge(T, F, X), (member(T, [verified_by, validates, implements, covered_by, depends_on, relates_to, guards, constrained_by]), kb:kb_relationship(T, F, X)), Edges)",
    "findall(changeset(T, Op, Id), kb:changeset(T, Op, Id, _), Changesets)",
    "findall(entity(Id, Type, Props), kb:kb_entity(Id, Type, Props), Entities)",
    "append([Triples, Indexes, Counts, Dirty, Edges, Changesets, Entities], Rows)",
    "msort(Rows, Sorted)",
    `open('${escapeAtom(file)}', write, Out)`,
    "forall(member(Row, Sorted), format(Out, '~q~n', [Row]))",
    "close(Out)",
  ].join(", ");
  const answered = await ctx.prolog.query(goal);
  expect(answered.error ?? "").toBe("");
  return readFileSync(file, "utf8").split("\n").sort();
}

async function expectSameAsFresh(
  specs: Spec[],
  projected: { ctx: TempKbContext },
): Promise<void> {
  const rows = await dump(projected.ctx);
  expect(rows.length).toBeGreaterThan(100);
  expect(rows).toEqual(await dump(await fresh(specs)));
}

/** Cache the base, then project `next` against it. */
async function cachedThen(next: Spec[], first: Spec[] = base()) {
  const seeded = await project(first);
  expect(seeded.outcome).toEqual({ kind: "miss", reason: "no-cache" });
  return project(next);
}

describe("a store restored from the cache holds what a fresh projection holds", () => {
  it("with no change, as a hit", async () => {
    const projected = await cachedThen(base());
    expect(projected.outcome).toEqual({ kind: "hit" });
    await expectSameAsFresh(base(), projected);
  });

  it("with a field of an entity changed", async () => {
    const next = edit(base(), "REQ-4", { title: "A new title" });
    const projected = await cachedThen(next);
    // REQ-4 and FLAG-1, whose guards edge points at it.
    expect(projected.outcome).toEqual({
      kind: "delta",
      reprojected: 2,
      removed: 0,
    });
    await expectSameAsFresh(next, projected);
  });

  it("with an entity added", async () => {
    const next = [
      ...base(),
      { id: "REQ-5", type: "req", to: [["verified_by", "TEST-3"]] } as Spec,
    ];
    const projected = await cachedThen(next);
    expect(projected.outcome).toEqual({
      kind: "delta",
      reprojected: 1,
      removed: 0,
    });
    await expectSameAsFresh(next, projected);
  });

  it("with an entity removed and the links to it removed with it", async () => {
    const next = edit(without(base(), "TEST-2"), "REQ-2", {
      to: [["depends_on", "REQ-1"]],
    }).map((spec) =>
      spec.id === "SYM-2" ? { ...spec, to: [] as Spec["to"] } : spec,
    );
    const projected = await cachedThen(next);
    expect(projected.outcome).toEqual({
      kind: "delta",
      reprojected: 2,
      removed: 1,
    });
    await expectSameAsFresh(next, projected);
  });

  it("with a relationship added to an entity that is otherwise unchanged", async () => {
    const next = edit(base(), "REQ-4", {
      to: [["depends_on", "REQ-1"]],
    });
    const projected = await cachedThen(next);
    // REQ-4, and FLAG-1 whose edge points at REQ-4 is re-checked with it.
    expect(projected.outcome).toEqual({
      kind: "delta",
      reprojected: 2,
      removed: 0,
    });
    await expectSameAsFresh(next, projected);
  });

  it("with a relationship removed from an entity that is otherwise unchanged", async () => {
    const next = edit(base(), "REQ-2", { to: [["verified_by", "TEST-2"]] });
    const projected = await cachedThen(next);
    // REQ-2, and TEST-2 whose validates edge points at it.
    expect(projected.outcome).toEqual({
      kind: "delta",
      reprojected: 2,
      removed: 0,
    });
    await expectSameAsFresh(next, projected);
  });

  it("with the incoming relationships of a changed entity kept", async () => {
    // TEST-1 is the target of REQ-1's verified_by and nothing else changes
    // in REQ-1, SYM-1 or the symbols' edges: all of them point at entities
    // that stay, so the incoming edges must survive the update.
    const next = edit(base(), "REQ-1", { title: "Retitled" });
    const projected = await cachedThen(next);
    expect(projected.outcome.kind).toBe("delta");
    await expectSameAsFresh(next, projected);
    const edges = await projected.ctx.prolog.query(
      "findall(F, (member(T, [depends_on, relates_to, validates, implements]), kb:kb_relationship(T, F, 'REQ-1')), Sources)",
    );
    for (const source of ["REQ-2", "REQ-3", "TEST-1", "SYM-1"])
      expect(edges.bindings.Sources).toContain(source);
  });

  it("with the type of an entity changed under a link that accepts any type", async () => {
    const next = edit(base(), "REQ-4", { type: "adr" });
    const projected = await cachedThen(
      // FLAG-1 guards a req; relate to it instead so the new type is valid.
      edit(next, "FLAG-1", { to: [["relates_to", "REQ-4"]] }),
      edit(base(), "FLAG-1", { to: [["relates_to", "REQ-4"]] }),
    );
    expect(projected.outcome.kind).toBe("delta");
    await expectSameAsFresh(
      edit(next, "FLAG-1", { to: [["relates_to", "REQ-4"]] }),
      projected,
    );
  });

  it("with a change followed by a run that finds the cache brought up to date", async () => {
    const next = edit(base(), "REQ-4", { title: "Retitled" });
    expect((await cachedThen(next)).outcome.kind).toBe("delta");
    const again = await project(next);
    expect(again.outcome).toEqual({ kind: "hit" });
    await expectSameAsFresh(next, again);
  });

  it("with the entity back as it was after a change", async () => {
    const changed = edit(base(), "REQ-4", { title: "Retitled" });
    await cachedThen(changed);
    const back = await project(base());
    expect(back.outcome.kind).toBe("delta");
    await expectSameAsFresh(base(), back);
  });

  it("with an entity listed twice", async () => {
    const twice = (title: string) => [
      ...results(base()),
      result({ id: "REQ-4", type: "req", title }),
    ];
    const first = await projectBase(twice("one"), storeDir);
    contexts.push(first.ctx);
    const second = await projectBase(twice("two"), storeDir);
    contexts.push(second.ctx);
    expect(second.outcome.kind).toBe("delta");
    const reference = await projectedTempKb(twice("two"));
    contexts.push(reference);
    expect(await dump(second.ctx)).toEqual(await dump(reference));
  });
});

describe("a cache that cannot be trusted is rebuilt from a full projection", () => {
  const files = () => projectionCachePaths(storeDir);

  async function rebuilt(damage: () => void): Promise<void> {
    rmSync(files().manifest, { force: true });
    rmSync(files().snapshot, { force: true });
    const seeded = await project(base());
    expect(seeded.outcome.kind).toBe("miss");
    damage();
    const projected = await project(base());
    expect(projected.outcome).toEqual({ kind: "miss", reason: "no-cache" });
    await expectSameAsFresh(base(), projected);
    // The rewritten cache serves the next run.
    expect((await project(base())).outcome).toEqual({ kind: "hit" });
  }

  it("when the snapshot is truncated", async () => {
    await rebuilt(() => truncateSync(files().snapshot, 1000));
  });

  it("when the snapshot is altered without changing its size", async () => {
    await rebuilt(() => {
      const bytes = readFileSync(files().snapshot);
      bytes[bytes.length - 10] = (bytes[bytes.length - 10] ?? 0) ^ 0xff;
      writeFileSync(files().snapshot, bytes);
    });
  });

  it("when the snapshot is missing", async () => {
    await rebuilt(() => rmSync(files().snapshot));
  });

  it("when the manifest is truncated", async () => {
    await rebuilt(() => truncateSync(files().manifest, 100));
  });

  it("when the manifest is empty or not an object", async () => {
    for (const text of ["", "null", "[]", "42"]) {
      await rebuilt(() => writeFileSync(files().manifest, text));
    }
  });

  it("when the manifest is missing", async () => {
    await rebuilt(() => rmSync(files().manifest));
  });

  it("when the manifest's entity records are malformed", async () => {
    for (const entities of [
      null,
      { "REQ-1": null },
      { "REQ-1": { hash: 1, targets: [] } },
      { "REQ-1": { hash: "h", targets: "REQ-2" } },
      { "REQ-1": { hash: "h", targets: [1] } },
    ]) {
      await rebuilt(() => {
        const manifest = JSON.parse(readFileSync(files().manifest, "utf8"));
        writeFileSync(
          files().manifest,
          JSON.stringify({ ...manifest, entities }),
        );
      });
    }
  });

  it("when the manifest's snapshot record is malformed", async () => {
    for (const snapshot of [
      null,
      7,
      { sha256: 1, triples: 1 },
      { sha256: "x" },
    ]) {
      await rebuilt(() => {
        const manifest = JSON.parse(readFileSync(files().manifest, "utf8"));
        writeFileSync(
          files().manifest,
          JSON.stringify({ ...manifest, snapshot }),
        );
      });
    }
  });

  it("when the manifest is of another version", async () => {
    await rebuilt(() => {
      const manifest = JSON.parse(readFileSync(files().manifest, "utf8"));
      writeFileSync(
        files().manifest,
        JSON.stringify({ ...manifest, version: PROJECTION_CACHE_VERSION + 1 }),
      );
    });
  });

  it("when it was written for another key (another kb.pl, SWI-Prolog or Kibi)", async () => {
    await rebuilt(() => {
      const manifest = JSON.parse(readFileSync(files().manifest, "utf8"));
      writeFileSync(
        files().manifest,
        JSON.stringify({ ...manifest, key: "another-core" }),
      );
    });
  });

  it("when the snapshot and manifest come from two different runs", async () => {
    await project(base());
    const older = readFileSync(files().snapshot);
    await project(edit(base(), "REQ-4", { title: "Retitled" }));
    writeFileSync(files().snapshot, older);
    const projected = await project(
      edit(base(), "REQ-4", { title: "Retitled" }),
    );
    expect(projected.outcome.kind).toBe("miss");
    await expectSameAsFresh(
      edit(base(), "REQ-4", { title: "Retitled" }),
      projected,
    );
  });

  it("when the snapshot is intact but cannot be loaded", async () => {
    const seeded = await project(base());
    expect(seeded.outcome.kind).toBe("miss");
    const garbage = Buffer.from("not an rdf snapshot");
    writeFileSync(files().snapshot, garbage);
    const manifest = JSON.parse(readFileSync(files().manifest, "utf8"));
    const { createHash } = await import("node:crypto");
    writeFileSync(
      files().manifest,
      JSON.stringify({
        ...manifest,
        snapshot: {
          ...manifest.snapshot,
          sha256: createHash("sha256").update(garbage).digest("hex"),
        },
      }),
    );
    const projected = await project(base());
    expect(projected.outcome).toEqual({ kind: "miss", reason: "unusable" });
    await expectSameAsFresh(base(), projected);
    expect((await project(base())).outcome).toEqual({ kind: "hit" });
  });

  it("when the snapshot holds other triples than the manifest counts", async () => {
    await project(base());
    const manifest = JSON.parse(readFileSync(files().manifest, "utf8"));
    writeFileSync(
      files().manifest,
      JSON.stringify({
        ...manifest,
        snapshot: {
          ...manifest.snapshot,
          triples: manifest.snapshot.triples + 1,
        },
      }),
    );
    const projected = await project(base());
    expect(projected.outcome).toEqual({ kind: "miss", reason: "unusable" });
    await expectSameAsFresh(base(), projected);
  });

  it("when the delta would project more than a quarter of the entities", async () => {
    await project(base());
    const next = base().map((spec) => ({ ...spec, title: `${spec.id}!` }));
    const projected = await project(next);
    expect(projected.outcome).toEqual({
      kind: "miss",
      reason: "delta-too-large",
    });
    await expectSameAsFresh(next, projected);
    expect((await project(next)).outcome).toEqual({ kind: "hit" });
  });
});

describe("a delta projects only the entities it names", () => {
  it("and leaves the cached ones alone", async () => {
    const goals: string[] = [];
    class Recording extends PrologProcess {
      override async query(goal: string | string[]): Promise<QueryResult> {
        goals.push(...[goal].flat());
        return super.query(goal);
      }
    }
    await project(base());
    _setPrologFactory((options) => new Recording(options));
    const projected = await project(edit(base(), "REQ-4", { title: "Again" }));
    expect(projected.outcome).toEqual({
      kind: "delta",
      reprojected: 2,
      removed: 0,
    });
    // REQ-4 and FLAG-1 (which guards it) are projected again; the rest of the
    // base, ADR-1 and the symbol that is constrained by it among it, is not.
    expect(goals.some((goal) => goal.includes("Again"))).toBe(true);
    expect(goals.some((goal) => goal.includes("ADR-1"))).toBe(false);
    expect(goals.some((goal) => goal.includes("SYM-3"))).toBe(false);
  });
});

describe("a delta that cannot be applied falls back to a full projection", () => {
  it("and reports the failure of the full projection when it fails too", async () => {
    await project(base());
    const next = edit(base(), "REQ-4", { to: [["depends_on", "REQ-MISSING"]] });
    // Only this process's stores: other test processes share the temp directory.
    const ownStores = () =>
      readdirSync(tmpdir()).filter((name) =>
        name.startsWith(`kibi-precommit-${process.pid}-`),
      );
    const before = ownStores();
    const message = await project(next).then(
      () => "projected",
      (error: Error) => error.message,
    );
    expect(message).toContain("REQ-MISSING");
    // Neither the failed delta's store nor the failed projection's is left.
    expect(ownStores()).toEqual(before);
    // The cache of the earlier projection stays usable.
    expect((await project(base())).outcome).toEqual({ kind: "hit" });
  });

  it("when removing a cached entity fails", async () => {
    class FailingRemoval extends PrologProcess {
      override async query(goal: string | string[]): Promise<QueryResult> {
        if ([goal].flat().some((one) => one.includes("remove cached entity")))
          return { success: false, bindings: {}, error: "removal failed" };
        return super.query(goal);
      }
    }
    await project(base());
    _setPrologFactory((options) => new FailingRemoval(options));
    const next = without(edit(base(), "FLAG-1", { to: [] }), "REQ-4");
    const projected = await project(next);
    expect(projected.outcome).toEqual({ kind: "miss", reason: "unusable" });
    _setPrologFactory();
    await expectSameAsFresh(next, projected);
  });
});

describe("without a branch store the projection is not cached", () => {
  it("projects fresh when no directory is named", async () => {
    const projected = await project(base(), null);
    expect(projected.outcome).toEqual({ kind: "miss", reason: "uncached" });
    expect(readdirSync(storeDir)).toEqual([]);
    await expectSameAsFresh(base(), projected);
  });

  it("creates a private directory that does not exist yet", async () => {
    const created = path.join(sandbox, "other", "kibi", "projection", "id");
    const projected = await project(base(), created);
    expect(projected.outcome).toEqual({ kind: "miss", reason: "no-cache" });
    expect(statSync(created).mode & 0o777).toBe(0o700);
    expect(statSync(path.dirname(created)).mode & 0o777).toBe(0o700);
    expect((await project(base(), created)).outcome).toEqual({ kind: "hit" });
  });

  it("projects fresh in a directory others can write to", async () => {
    chmodSync(storeDir, 0o770);
    const projected = await project(base());
    expect(projected.outcome).toEqual({ kind: "miss", reason: "uncached" });
    expect(readdirSync(storeDir)).toEqual([]);
    await expectSameAsFresh(base(), projected);
  });

  it("projects fresh when the directory is a symbolic link", async () => {
    const target = path.join(sandbox, "target");
    mkdirSync(target, { mode: 0o700 });
    const link = path.join(path.dirname(storeDir), "linked");
    symlinkSync(target, link);
    const projected = await project(base(), link);
    expect(projected.outcome).toEqual({ kind: "miss", reason: "uncached" });
    expect(readdirSync(target)).toEqual([]);
  });

  it("projects fresh when the directory cannot be created", async () => {
    const file = path.join(sandbox, "file");
    writeFileSync(file, "");
    const projected = await project(base(), path.join(file, "a", "b"));
    expect(projected.outcome).toEqual({ kind: "miss", reason: "uncached" });
  });

  it("projects fresh when the runtime cannot be identified", async () => {
    const saved = process.env.KIBI_SWIPL;
    const savedPath = process.env.PATH;
    try {
      // The key reads the resolved runtime; one that resolves nowhere has none.
      process.env.KIBI_SWIPL = path.join(sandbox, "no-swipl");
      resetProjectionCacheKeyForTests();
      expect(currentProjectionCacheKey()).toBeNull();
    } finally {
      if (saved === undefined)
        Reflect.deleteProperty(process.env, "KIBI_SWIPL");
      else process.env.KIBI_SWIPL = saved;
      process.env.PATH = savedPath;
      resetProjectionCacheKeyForTests();
    }
  });

  it("projects fresh and writes nothing when the runtime has no key", async () => {
    const keyed = spyOn(
      cacheModule,
      "currentProjectionCacheKey",
    ).mockReturnValue(null);
    try {
      const projected = await project(base());
      expect(projected.outcome).toEqual({ kind: "miss", reason: "uncached" });
      expect(readdirSync(storeDir)).toEqual([]);
      await expectSameAsFresh(base(), projected);
    } finally {
      keyed.mockRestore();
    }
  });

  it("goes without a cache it cannot write", async () => {
    // A directory in the place of the snapshot's temporary file cannot be
    // written to, so the projection is kept but no cache is.
    const blocked = path.join(
      storeDir,
      `${PROJECTION_CACHE_SNAPSHOT_FILE}.${process.pid}.tmp`,
    );
    mkdirSync(blocked);
    const projected = await project(base());
    expect(projected.outcome.kind).toBe("miss");
    await expectSameAsFresh(base(), projected);
    expect(existsSync(projectionCachePaths(storeDir).manifest)).toBe(false);
    expect(existsSync(blocked)).toBe(false);
  });
});

describe("projectionCacheKey", () => {
  const inputs = {
    cacheVersion: PROJECTION_CACHE_VERSION,
    packageVersions: "@getkibi/cli@1,@getkibi/core@1",
    coreSources: "aaaa",
    coreSchemas: "bbbb",
    swipl: "/usr/bin/swipl@10.0.2",
  };

  it("is stable for the same inputs", () => {
    expect(projectionCacheKey({ ...inputs })).toBe(projectionCacheKey(inputs));
  });

  it("changes with every input", () => {
    const key = projectionCacheKey(inputs);
    for (const changed of [
      { cacheVersion: PROJECTION_CACHE_VERSION + 1 },
      { packageVersions: "@getkibi/cli@2,@getkibi/core@1" },
      { coreSources: "cccc" },
      { coreSchemas: "cccc" },
      { coreSources: undefined },
      { swipl: "/usr/bin/swipl@11.0.3" },
    ])
      expect(projectionCacheKey({ ...inputs, ...changed })).not.toBe(key);
  });

  it("follows the Prolog core's files", () => {
    const core = path.join(sandbox, "core");
    cpSync(
      path.resolve(__dirname, "../../../core/src"),
      path.join(core, "src"),
      {
        recursive: true,
      },
    );
    cpSync(
      path.resolve(__dirname, "../../../core/schema"),
      path.join(core, "schema"),
      { recursive: true },
    );
    const saved = process.env.KIBI_KB_PL_PATH;
    try {
      process.env.KIBI_KB_PL_PATH = path.join(core, "src", "kb.pl");
      resetProjectionCacheKeyForTests();
      const before = currentProjectionCacheKey();
      expect(before).not.toBeNull();
      expect(currentProjectionCacheKey()).toBe(before);
      writeFileSync(path.join(core, "src", "kb.pl"), "% changed\n", {
        flag: "a",
      });
      resetProjectionCacheKeyForTests();
      const afterSource = currentProjectionCacheKey();
      expect(afterSource).not.toBe(before);
      writeFileSync(path.join(core, "schema", "entities.pl"), "% changed\n", {
        flag: "a",
      });
      resetProjectionCacheKeyForTests();
      expect(currentProjectionCacheKey()).not.toBe(afterSource);
    } finally {
      if (saved === undefined)
        Reflect.deleteProperty(process.env, "KIBI_KB_PL_PATH");
      else process.env.KIBI_KB_PL_PATH = saved;
      resetProjectionCacheKeyForTests();
    }
  });
});

describe("projectionDelta", () => {
  const record = (hash: string, ...targets: string[]): ProjectedEntity => ({
    hash,
    targets,
  });
  const map = (entries: Record<string, ProjectedEntity>) =>
    new Map(Object.entries(entries));

  it("is empty for the same projection", () => {
    const same = map({ a: record("1"), b: record("2", "a") });
    expect(projectionDelta(same, same)).toEqual({
      removed: [],
      reproject: new Set(),
    });
  });

  it("names changed, new and removed entities and those pointing at a changed one", () => {
    const cached = map(
      Object.fromEntries([
        ...Array.from({ length: 20 }, (_, i) => [`e${i}`, record(`${i}`)]),
        ["p", record("p", "c")],
        ["c", record("c")],
        ["q", record("q", "r")],
        ["r", record("r")],
        ["s", record("s", "e0")],
      ]),
    );
    const next = new Map(cached);
    next.set("c", record("new"));
    next.delete("r");
    next.set("e0", record("changed"));
    next.set("q", record("q2", "e1"));
    const delta = projectionDelta(cached, next);
    expect(delta?.removed).toEqual(["r"]);
    expect([...(delta?.reproject ?? [])].sort()).toEqual([
      "c",
      "e0",
      "p",
      "q",
      "s",
    ]);
  });

  it("gives up past the limit and keeps within it", () => {
    const cached = map(
      Object.fromEntries(
        Array.from({ length: 8 }, (_, i) => [`e${i}`, record(`${i}`)]),
      ),
    );
    const changed = (count: number) =>
      new Map(
        [...cached].map(([id, entity], i) => [
          id,
          i < count ? record("other") : entity,
        ]),
      );
    expect(PROJECTION_DELTA_LIMIT).toBe(0.25);
    expect(projectionDelta(cached, changed(2))?.reproject.size).toBe(2);
    expect(projectionDelta(cached, changed(3))).toBeUndefined();
  });

  it("gives up when nothing is left to project", () => {
    expect(projectionDelta(map({ a: record("1") }), new Map())).toBeUndefined();
    expect(projectionDelta(new Map(), new Map())).toEqual({
      removed: [],
      reproject: new Set(),
    });
  });
});

describe("projectionEntities", () => {
  it("hashes what is projected, relationships included, and nothing else", () => {
    const entities = (specs: Spec[]) =>
      projectionEntities(results(specs)).get("REQ-2");
    const original = entities(base());
    expect(entities(base())).toEqual(original);
    expect(original?.targets).toEqual(["REQ-1", "TEST-2"]);
    expect(entities(edit(base(), "REQ-2", { title: "x" }))?.hash).not.toBe(
      original?.hash,
    );
    expect(
      entities(edit(base(), "REQ-2", { to: [["verified_by", "TEST-2"]] }))
        ?.hash,
    ).not.toBe(original?.hash);
    // Another entity's change leaves it as it was.
    expect(entities(edit(base(), "REQ-4", { title: "x" }))).toEqual(original);
  });

  it("takes a stamp from the process start on for the run's own, to the millisecond", async () => {
    const realNow = Date.now;
    const realUptime = process.uptime;
    Date.now = () => 5_000_000;
    process.uptime = () => 0;
    try {
      const fresh = (await import(
        `../../src/traceability/temp-kb.js?process-start=${Math.random()}`
      )) as typeof import("../../src/traceability/temp-kb.js");
      const hashOf = (stamp: string) => {
        const one = result({ id: "REQ-9", type: "req" });
        one.entity.created_at = stamp;
        one.entity.updated_at = stamp;
        return fresh.projectionEntities([one]).get("REQ-9")?.hash;
      };
      const own = hashOf(new Date(5_000_000).toISOString());
      expect(hashOf(new Date(5_000_007).toISOString())).toBe(own);
      expect(hashOf(new Date(4_999_999).toISOString())).not.toBe(own);
    } finally {
      Date.now = realNow;
      process.uptime = realUptime;
    }
  });

  it("does not take the extraction time for a change", () => {
    const stamped = (stamp: string) => {
      const one = result({ id: "REQ-9", type: "req" });
      one.entity.created_at = stamp;
      one.entity.updated_at = stamp;
      return projectionEntities([one]).get("REQ-9")?.hash;
    };
    // Two stamps taken during this run are the same entity ...
    expect(stamped(new Date().toISOString())).toBe(
      stamped(new Date(Date.now() + 5000).toISOString()),
    );
    // ... and an authored one is a different entity.
    expect(stamped(AUTHORED)).not.toBe(stamped("2026-04-06T00:00:00.000Z"));
    expect(stamped(AUTHORED)).not.toBe(stamped(new Date().toISOString()));
    // An unreadable authored stamp is not the run's own.
    expect(stamped("")).not.toBe(stamped(new Date().toISOString()));
    // A stamp from early in this process's lifetime is still the run's own.
    const started = Date.now() - process.uptime() * 1000;
    expect(stamped(new Date(started + 6).toISOString())).toBe(
      stamped(new Date(started + 12).toISOString()),
    );
  });
});

describe("the cache files", () => {
  const entities = new Map<string, ProjectedEntity>([
    ["a", { hash: "h", targets: ["b"] }],
  ]);

  it("are written atomically and read back for their key", () => {
    const temporary = path.join(storeDir, "snapshot.tmp");
    writeFileSync(temporary, "snapshot");
    writeProjectionCache(storeDir, "key", temporary, 3, entities);
    expect(existsSync(temporary)).toBe(false);
    expect(readdirSync(storeDir).sort()).toEqual([
      PROJECTION_CACHE_MANIFEST_FILE,
      PROJECTION_CACHE_SNAPSHOT_FILE,
    ]);
    const cache = readProjectionCache(storeDir, "key");
    expect(Buffer.from(cache?.snapshot ?? []).toString()).toBe("snapshot");
    expect(cache?.manifest.entities).toEqual({
      a: { hash: "h", targets: ["b"] },
    });
    expect(cache?.manifest.snapshot.triples).toBe(3);
    expect(readProjectionCache(storeDir, "other")).toBeUndefined();
  });

  it("leave nothing behind when they cannot be written", () => {
    const temporary = path.join(storeDir, "snapshot.tmp");
    writeFileSync(temporary, "snapshot");
    // The manifest's temporary name is taken by a directory.
    mkdirSync(
      `${projectionCachePaths(storeDir).manifest}.${process.pid}.tmp/inner`,
      { recursive: true },
    );
    writeProjectionCache(storeDir, "key", temporary, 3, entities);
    expect(readProjectionCache(storeDir, "key")).toBeUndefined();
    expect(existsSync(temporary)).toBe(false);
    expect(
      existsSync(
        `${projectionCachePaths(storeDir).manifest}.${process.pid}.tmp`,
      ),
    ).toBe(false);
  });

  it("are not required to be tidied", () => {
    expect(() => discardProjectionFile("bad\0name")).not.toThrow();
    expect(() =>
      discardProjectionFile(path.join(sandbox, "none")),
    ).not.toThrow();
  });

  it("are kept in a private directory the cache creates", () => {
    expect(ensurePrivateCacheDirectory(storeDir)).toBe(true);
    chmodSync(path.dirname(storeDir), 0o755);
    expect(ensurePrivateCacheDirectory(storeDir)).toBe(false);
  });
});

describe("projectionCacheLocation", () => {
  it("is outside the store, named by the store's real path", () => {
    const store = path.join(sandbox, "branches", "main");
    mkdirSync(store, { recursive: true });
    const env = { XDG_CACHE_HOME: path.join(sandbox, "xdg") };
    const location = projectionCacheLocation(store, env);
    expect(path.dirname(location ?? "")).toBe(
      path.join(sandbox, "xdg", "kibi", "projection"),
    );
    expect(path.basename(location ?? "")).toMatch(/^[0-9a-f]{32}$/);
    const link = path.join(sandbox, "link");
    symlinkSync(store, link);
    expect(projectionCacheLocation(link, env)).toBe(location);
    const other = path.join(sandbox, "branches", "other");
    mkdirSync(other);
    expect(projectionCacheLocation(other, env)).not.toBe(location);
  });

  it("falls back to the cache directory of the home directory", () => {
    expect(
      projectionCacheLocation(sandbox, { XDG_CACHE_HOME: " " }),
    ).toStartWith(path.join(os.homedir(), ".cache", "kibi", "projection"));
  });

  it("is none for a store that does not exist", () => {
    expect(projectionCacheLocation(path.join(sandbox, "none"))).toBeUndefined();
  });
});

describe("a delta that removes more entities than one batch holds", () => {
  it("removes them in batches", async () => {
    const batches: number[] = [];
    class Counting extends PrologProcess {
      override async query(goal: string | string[]): Promise<QueryResult> {
        const goals = [goal].flat();
        if (
          Array.isArray(goal) &&
          goals.some((one) => one.includes("remove cached entity"))
        )
          batches.push(goals.length);
        return super.query(goal);
      }
    }
    const many: Spec[] = Array.from({ length: 700 }, (_, i) => ({
      id: `REQ-M${i}`,
      type: "req",
    }));
    await project(many);
    _setPrologFactory((options) => new Counting(options));
    // 130 removed of 570 left stays under the delta limit.
    const projected = await project(many.slice(0, 570));
    expect(projected.outcome).toEqual({
      kind: "delta",
      reprojected: 0,
      removed: 130,
    });
    expect(batches).toEqual([128, 2]);
  }, 120_000);
});

describe("the cache traces what it did", () => {
  let lines: string[] = [];
  let restoreLog: (() => void) | undefined;
  let savedTrace: string | undefined;
  beforeEach(() => {
    lines = [];
    savedTrace = process.env.KIBI_TRACE;
    process.env.KIBI_TRACE = "1";
    const spy = spyOn(console, "log").mockImplementation((...args) => {
      lines.push(args.map(String).join(" "));
    });
    restoreLog = () => spy.mockRestore();
  });
  afterEach(() => {
    restoreLog?.();
    if (savedTrace === undefined)
      Reflect.deleteProperty(process.env, "KIBI_TRACE");
    else process.env.KIBI_TRACE = savedTrace;
  });
  const cacheLines = () =>
    lines.filter((line) => line.startsWith("[kibi-trace] projection cache"));

  it("names a miss, a delta and a hit", async () => {
    await project(base());
    await project(edit(base(), "REQ-4", { title: "A new title" }));
    await project(edit(base(), "REQ-4", { title: "A new title" }));
    expect(cacheLines()).toEqual([
      "[kibi-trace] projection cache miss (no-cache)",
      "[kibi-trace] projection cache delta (2 projected again, 0 removed)",
      "[kibi-trace] projection cache hit",
    ]);
  });

  it("names why a cached snapshot could not be used", async () => {
    class FailingLoad extends PrologProcess {
      override async query(goal: string | string[]): Promise<QueryResult> {
        if ([goal].flat().some((one) => one.includes("rdf_load_db")))
          throw new Error("load blew up");
        return super.query(goal);
      }
    }
    await project(base());
    _setPrologFactory((options) => new FailingLoad(options));
    const projected = await project(base());
    expect(projected.outcome).toEqual({ kind: "miss", reason: "unusable" });
    expect(cacheLines()).toContain(
      "[kibi-trace] projection cache unusable: load blew up",
    );
  });

  it("names why a snapshot was not saved", async () => {
    const save: { error?: string } = {};
    class FailingSave extends PrologProcess {
      override async query(goal: string | string[]): Promise<QueryResult> {
        if ([goal].flat().some((one) => one.includes("rdf_save_db")))
          return {
            success: false,
            bindings: {},
            ...(save.error === undefined ? {} : { error: save.error }),
          };
        return super.query(goal);
      }
    }
    _setPrologFactory((options) => new FailingSave(options));
    await project(base());
    save.error = "disk full";
    await project(base());
    expect(cacheLines().filter((line) => line.includes("not saved"))).toEqual([
      "[kibi-trace] projection cache not saved: snapshot not saved",
      "[kibi-trace] projection cache not saved: disk full",
    ]);
    expect(readdirSync(storeDir)).toEqual([]);
  });
});
