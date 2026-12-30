import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type {
  ExtractedEntity,
  ExtractionResult,
} from "../../src/extractors/markdown.js";
import type { Violation } from "../../src/public/check-types.js";
import {
  PROJECTION_CACHE_MANIFEST_FILE,
  ensurePrivateCacheDirectory,
  resetProjectionCacheKeyForTests,
} from "../../src/traceability/projection-cache.js";
import * as snapshotKnowledge from "../../src/traceability/snapshot-knowledge.js";
import { collectIntroducedConsistencyViolations } from "../../src/traceability/staged-consistency.js";
import { resetModuleState } from "../../src/traceability/temp-kb.js";

// A stamp from before this process started is an authored one: it is hashed.
const AUTHORED = "2026-04-05T00:00:00.000Z";

type Spec = {
  id: string;
  type: string;
  title?: string;
  /** Predicate fact properties, for a fact. */
  predicate?: { args: string[]; polarity: "assert" | "deny" };
  to?: Array<[string, string]>;
};

function result({ id, type, title, predicate, to = [] }: Spec) {
  return {
    entity: {
      id,
      type,
      title: title ?? id,
      status: type === "fact" ? "active" : "open",
      created_at: AUTHORED,
      updated_at: AUTHORED,
      source: `.kb/${id}.md`,
      ...(predicate === undefined
        ? {}
        : {
            fact_kind: "predicate",
            predicate_name: "permission_rule",
            predicate_args: predicate.args,
            polarity: predicate.polarity,
            canonical_key: `${id}-key`,
          }),
    } as ExtractedEntity,
    relationships: to.map(([rel, target]) => ({
      type: rel,
      from: id,
      to: target,
    })) as ExtractionResult["relationships"],
  } satisfies ExtractionResult;
}

const results = (specs: Spec[]) => specs.map(result);

const ALLOW = ["coach", "read", "requests", "allow"];

/** A consistent knowledge base, larger than the projection delta limit needs. */
function consistent(): Spec[] {
  return [
    {
      id: "FACT-allow",
      type: "fact",
      predicate: { args: ALLOW, polarity: "assert" },
    },
    {
      id: "REQ-allow",
      type: "req",
      to: [["requires_predicate", "FACT-allow"]],
    },
    { id: "REQ-dep", type: "req", to: [["depends_on", "REQ-allow"]] },
    { id: "TEST-1", type: "test", to: [["validates", "REQ-allow"]] },
    { id: "SYM-1", type: "symbol", to: [["implements", "REQ-allow"]] },
    ...Array.from({ length: 40 }, (_, i) => ({
      id: `REQ-F${i}`,
      type: "req",
    })),
  ];
}

/** The same decision denied by a second requirement: a contradiction. */
const CONTRADICTING: Spec[] = [
  {
    id: "FACT-deny",
    type: "fact",
    predicate: { args: ALLOW, polarity: "deny" },
  },
  { id: "REQ-deny", type: "req", to: [["requires_predicate", "FACT-deny"]] },
];

const edit = (specs: Spec[], id: string, change: Partial<Spec>) =>
  specs.map((spec) => (spec.id === id ? { ...spec, ...change } : spec));
const without = (specs: Spec[], id: string) =>
  specs.filter((spec) => spec.id !== id);

let sandbox = "";
let cacheDir = "";
let savedCacheHome: string | undefined;

beforeEach(() => {
  sandbox = mkdtempSync(path.join(tmpdir(), "kibi-consistency-cache-"));
  cacheDir = path.join(sandbox, "xdg", "kibi", "projection", "id");
  expect(ensurePrivateCacheDirectory(cacheDir)).toBe(true);
  savedCacheHome = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = path.join(sandbox, "xdg");
});

afterEach(() => {
  if (savedCacheHome === undefined)
    Reflect.deleteProperty(process.env, "XDG_CACHE_HOME");
  else process.env.XDG_CACHE_HOME = savedCacheHome;
  resetModuleState();
  resetProjectionCacheKeyForTests();
  rmSync(sandbox, { recursive: true, force: true });
});

const HEAD_CACHE = "consistency-head";
const BASE_CACHE = "consistency-base";

const SNAPSHOT = {
  baseTree: "base-tree",
  headTree: "head-tree",
  readGit: () => Buffer.alloc(0),
  readBlobs: () => new Map<string, Buffer>(),
};

/** The introduced violations of `head` over `base`, with or without caches. */
async function introduced(
  base: Spec[],
  head: Spec[],
  dir: string | undefined,
): Promise<Violation[]> {
  const read = spyOn(snapshotKnowledge, "readBaseSnapshotKnowledge");
  read.mockImplementation(() => results(base));
  try {
    return await collectIntroducedConsistencyViolations(
      SNAPSHOT,
      results(head),
      undefined,
      dir,
    );
  } finally {
    read.mockRestore();
  }
}

const manifestEntities = (dir: string): string[] =>
  Object.keys(
    JSON.parse(
      readFileSync(path.join(dir, PROJECTION_CACHE_MANIFEST_FILE), "utf8"),
    ).entities,
  ).sort();

describe("the cached consistency check gives the verdict of a fresh one", () => {
  const heads: Array<[string, Spec[]]> = [
    ["unchanged", consistent()],
    ["a requirement changed", edit(consistent(), "REQ-F3", { title: "New" })],
    ["a requirement removed", without(consistent(), "REQ-F4")],
    [
      "a requirement added",
      [...consistent(), { id: "REQ-new", type: "req", title: "Added" }],
    ],
    ["a contradiction introduced", [...consistent(), ...CONTRADICTING]],
  ];

  for (const [name, head] of heads) {
    it(`cold, warm and after a delta: ${name}`, async () => {
      const expected = await introduced(consistent(), head, undefined);
      // Cold: nothing cached for this directory yet.
      expect(await introduced(consistent(), head, cacheDir)).toEqual(expected);
      // Warm: the cache the cold run wrote.
      expect(await introduced(consistent(), head, cacheDir)).toEqual(expected);
      // After a delta: the next staged tree differs from the cached one.
      const next = edit(head, "REQ-F5", { title: "Another" });
      expect(await introduced(consistent(), next, cacheDir)).toEqual(
        await introduced(consistent(), next, undefined),
      );
      expect(existsSync(path.join(cacheDir, HEAD_CACHE))).toBe(true);
    });
  }

  it("reports the introduced contradiction, from the cache as without it", async () => {
    const head = [...consistent(), ...CONTRADICTING];
    const expected = await introduced(consistent(), head, undefined);
    expect(expected.length).toBeGreaterThan(0);
    expect(expected.map((violation) => violation.rule)).toContain(
      "domain-contradictions",
    );
    for (let run = 0; run < 2; run++)
      expect(await introduced(consistent(), head, cacheDir)).toEqual(expected);
  });

  it("reports nothing for a contradiction the base tree already has", async () => {
    const both = [...consistent(), ...CONTRADICTING];
    expect(await introduced(both, both, undefined)).toEqual([]);
    for (let run = 0; run < 2; run++)
      expect(await introduced(both, both, cacheDir)).toEqual([]);
  });
});

describe("the head and base trees cache separately", () => {
  it("keeps each tree's knowledge, without symbols, in its own directory", async () => {
    const head = [...consistent(), ...CONTRADICTING];
    await introduced(consistent(), head, cacheDir);
    const headDir = path.join(cacheDir, HEAD_CACHE);
    const baseDir = path.join(cacheDir, BASE_CACHE);
    for (const dir of [headDir, baseDir])
      expect(statSync(dir).mode & 0o777).toBe(0o700);
    const headIds = manifestEntities(headDir);
    const baseIds = manifestEntities(baseDir);
    expect(headIds).toContain("REQ-deny");
    expect(baseIds).not.toContain("REQ-deny");
    expect(headIds).not.toContain("SYM-1");
    expect(baseIds).not.toContain("SYM-1");
    // Nothing is written beside them, where the gate's symbol store caches.
    expect(
      readdirSync(cacheDir)
        .filter((name) => !name.startsWith("consistency-"))
        .sort(),
    ).toEqual([]);
  });

  it("does not rewrite the base cache when only the head tree changes", async () => {
    const withFirst = [...consistent(), ...CONTRADICTING];
    await introduced(consistent(), withFirst, cacheDir);
    const manifest = path.join(
      cacheDir,
      BASE_CACHE,
      PROJECTION_CACHE_MANIFEST_FILE,
    );
    const written = readFileSync(manifest, "utf8");
    const stamp = statSync(manifest).mtimeMs;
    await introduced(
      consistent(),
      edit(withFirst, "REQ-F1", { title: "Changed" }),
      cacheDir,
    );
    expect(readFileSync(manifest, "utf8")).toBe(written);
    expect(statSync(manifest).mtimeMs).toBe(stamp);
  });

  it("goes without a cache whose directory is a symbolic link, giving the same verdict", async () => {
    const elsewhere = path.join(sandbox, "elsewhere");
    mkdirSync(elsewhere, { mode: 0o700 });
    symlinkSync(elsewhere, path.join(cacheDir, HEAD_CACHE));
    const head = [...consistent(), ...CONTRADICTING];
    expect(await introduced(consistent(), head, cacheDir)).toEqual(
      await introduced(consistent(), head, undefined),
    );
    expect(readdirSync(elsewhere)).toEqual([]);
  });

  it("caches nothing when no cache directory is given", async () => {
    const head = [...consistent(), ...CONTRADICTING];
    const violations = await introduced(consistent(), head, undefined);
    expect(violations.length).toBeGreaterThan(0);
    expect(readdirSync(cacheDir)).toEqual([]);
  });
});
