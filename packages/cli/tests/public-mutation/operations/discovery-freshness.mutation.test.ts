import { afterEach, describe, expect, spyOn, test } from "bun:test";
import * as knowledge from "@getkibi/agent-core/knowledge-index";
import * as syncCacheModule from "../../../src/commands/sync/cache.js";
import * as quarantineModule from "../../../src/commands/sync/quarantine.js";
import * as untrackedModule from "../../../src/commands/sync/untracked-targets.js";
import * as decisionSearch from "../../../src/decision-search.js";
import * as intent from "../../../src/intent-search.js";
import * as entities from "../../../src/public/operations/discovery-entities.js";
import {
  executeQuery,
  executeSearch,
  searchNextActions,
  slimAnsweredMatches,
} from "../../../src/public/operations/discovery-executors.js";
import * as otherRules from "../../../src/public/operations/other-rules.js";
import * as prologJson from "../../../src/public/operations/prolog-json.js";
import * as subjects from "../../../src/public/operations/subject-domain.js";
import * as anchorsModule from "../../../src/search-anchors.js";
import * as answers from "../../../src/search-answer.js";
import * as hintsModule from "../../../src/search-hints.js";
import * as ranking from "../../../src/search-ranking.js";
import * as branchStore from "../../../src/utils/branch-store.js";
import * as freshness from "../../../src/utils/content-freshness.js";

// biome-ignore lint/suspicious/noExplicitAny: fakes stand in for wide types
type Loose = any;
type Row = Record<string, unknown>;

const spies: { mockRestore: () => void }[] = [];
afterEach(() => {
  for (const spy of spies.splice(0)) spy.mockRestore();
});

// biome-ignore lint/suspicious/noExplicitAny: see Loose
function spy(module: any, name: string): Loose {
  const created = spyOn(module, name);
  spies.push(created);
  return created;
}

const STORE = "/ws/.kb/branches/kb-main";
const PROLOG = { query: async () => ({ success: true, bindings: {} }) };

type World = {
  store?: Row;
  payload?: unknown;
  payloads?: unknown[];
  syncCache?: Row | null;
  confirmed?: (reasons: Row[]) => Row[];
  compiler?: Row | null;
  extraction?: Row[];
  quarantine?: Row[];
  untracked?: Row[];
  missing?: Row[];
  aborted?: boolean;
  noSignal?: boolean;
  noReason?: boolean;
  uncompiled?: Row;
  discovery?: unknown;
};

/** Stubs a healthy store and the evidence sources of one freshness check. */
function install(world: World) {
  for (const earlier of spies.splice(0)) earlier.mockRestore();
  spy(entities, "queryEntitiesViaQuery").mockResolvedValue({
    entities: [{ id: "A", type: "req", title: "T", status: "open" }],
    count: 1,
  });
  spy(branchStore, "inspectBranchStore").mockReturnValue(
    world.store ?? { state: "healthy", path: STORE },
  );
  if (world.noReason)
    spy(branchStore, "branchStoreReason").mockReturnValue(null);
  if (world.uncompiled)
    spy(branchStore, "uncompiledBranchStoreReason").mockReturnValue(
      world.uncompiled,
    );
  const calls: { file: string; goal: string; label: string }[] = [];
  const queue = [...(world.payloads ?? [world.payload])];
  spy(prologJson, "runOperationJsonQuery").mockImplementation(
    async (_port: unknown, file: string, goal: string, label: string) => {
      if (file === "discovery.pl") return world.discovery;
      calls.push({ file, goal, label });
      const next = queue.length > 1 ? queue.shift() : queue[0];
      if (next instanceof Error) throw next;
      return next;
    },
  );
  const read = spy(freshness, "readSyncCacheRecord").mockReturnValue(
    world.syncCache ?? null,
  );
  const confirm = spy(
    freshness,
    "confirmSourceNewerReasons",
  ).mockImplementation((_root: string, _store: string, reasons: Row[]) => ({
    kept: world.confirmed ? world.confirmed(reasons) : reasons,
    dropped: [],
  }));
  const compiler = spy(
    syncCacheModule,
    "compilerFingerprintReason",
  ).mockReturnValue(world.compiler ?? null);
  const extraction = spy(
    syncCacheModule,
    "sourceExtractionFailureReasons",
  ).mockReturnValue(world.extraction ?? []);
  const quarantine = spy(
    quarantineModule,
    "sourceQuarantineReasons",
  ).mockReturnValue(world.quarantine ?? []);
  const untracked = spy(
    untrackedModule,
    "untrackedAuthoredSourceReasons",
  ).mockReturnValue(world.untracked ?? []);
  const missing = spy(
    freshness,
    "missingCachedKbSourceReasons",
  ).mockReturnValue(world.missing ?? []);
  const controller = new AbortController();
  if (world.aborted) controller.abort();
  return {
    calls,
    read,
    confirm,
    compiler,
    extraction,
    quarantine,
    untracked,
    missing,
    context: (prolog: Loose = PROLOG) =>
      ({
        workspaceRoot: "/ws",
        signal: world.noSignal ? undefined : controller.signal,
        clock: () => new Date(0),
        prolog,
        branchAttachment: { gitBranch: "main", kbBranch: "kb-main" },
      }) as Loose,
  };
}

/** Run kb_query against a canned healthy store and the stubbed evidence. */
async function ask(world: World, input: Row = {}) {
  const stubs = install(world);
  const result = await executeQuery(input as never, stubs.context());
  return {
    ...stubs,
    text: result.content[0]?.text as string,
    data: result.structuredContent as Loose,
  };
}

const FRESH = { syncState: "fresh", staleReasons: [] };
const FOUND =
  "Found 1 entities. Showing 1 (offset 0, limit 100): A (T, status=open)";

describe("query freshness of the compiled store", () => {
  test("a fresh store adds no note and no meta", async () => {
    const run = await ask({ payload: FRESH });
    expect(run.text).toBe(FOUND);
    expect(run.data.meta).toBeUndefined();
    expect(Object.keys(run.data)).not.toContain("meta");
  });

  test("a store that needs attention is stale on its own reason", async () => {
    const run = await ask({
      store: {
        state: "corrupt",
        path: STORE,
        errorCode: "store_broken",
        detail: "broken",
        recoveryRequired: false,
      },
    });
    expect(run.calls).toEqual([]);
    expect(run.text).toBe(
      `${FOUND} Note: KB store is stale (1 uncompiled change (${STORE})). Run \`kibi sync\` before relying on these results.`,
    );
    expect(run.data.meta).toStrictEqual({
      syncState: "stale",
      dirty: true,
      staleReasonCount: 1,
      staleReasons: [{ code: "store_broken", path: STORE, entityIds: [] }],
    });
  });

  test("a missing store, or one without a reason, says nothing", async () => {
    const missing = await ask({ store: { state: "missing", path: STORE } });
    expect(missing.text).toBe(FOUND);
    expect(missing.data.meta).toBeUndefined();
    const none = await ask({
      store: { state: "corrupt", path: STORE },
      noReason: true,
    });
    expect(none.text).toBe(FOUND);
    expect(none.data.meta).toBeUndefined();
    expect(none.calls).toEqual([]);
  });

  test("asks the freshness goal for the normalized source filters", async () => {
    const run = await ask(
      { payload: FRESH },
      {
        sourceFile: " docs/a.md#heading ",
      },
    );
    expect(run.calls).toEqual([
      {
        file: "status.pl",
        goal: "status:kb_query_freshness_json(['docs/a.md'], JsonString)",
        label: "Query freshness",
      },
    ]);
    const none = await ask({ payload: FRESH }, { sourceFile: "#only" });
    expect(none.calls[0]?.goal).toBe(
      "status:kb_query_freshness_json([], JsonString)",
    );
    const outside = await ask({ payload: FRESH }, { sourceFile: "../x.md" });
    expect(outside.calls[0]?.goal).toBe(
      "status:kb_query_freshness_json([], JsonString)",
    );
    const parent = await ask({ payload: FRESH }, { sourceFile: ".." });
    expect(parent.calls[0]?.goal).toBe(
      "status:kb_query_freshness_json([], JsonString)",
    );
    const dotted = await ask({ payload: FRESH }, { sourceFile: "./a/../b.md" });
    expect(dotted.calls[0]?.goal).toBe(
      "status:kb_query_freshness_json(['b.md'], JsonString)",
    );
    const dotdot = await ask({ payload: FRESH }, { sourceFile: "..b/c.md" });
    expect(dotdot.calls[0]?.goal).toBe(
      "status:kb_query_freshness_json(['..b/c.md'], JsonString)",
    );
  });

  test("falls back to the full status when the freshness goal fails", async () => {
    const fallback = await ask({
      payloads: [new Error("no goal"), FRESH],
    });
    expect(fallback.calls).toEqual([
      {
        file: "status.pl",
        goal: "status:kb_query_freshness_json([], JsonString)",
        label: "Query freshness",
      },
      {
        file: "status.pl",
        goal: "status:kb_status_json(JsonString)",
        label: "Status execution",
      },
    ]);
    expect(fallback.text).toBe(FOUND);
    const both = await ask({
      payloads: [new Error("no goal"), new Error("no status")],
      compiler: { code: "compiler_changed", path: "a.md" },
    });
    expect(both.calls).toHaveLength(2);
    expect(both.data.meta.staleReasonCount).toBe(1);
    const aborted = await ask({ payloads: [new Error("gone")], aborted: true });
    expect(aborted.calls).toHaveLength(1);
    const unsigned = await ask({
      payloads: [new Error("no goal"), FRESH],
      noSignal: true,
    });
    expect(unsigned.calls).toHaveLength(2);
  });

  test("a filter list keeps a reason when any one filter overlaps it", async () => {
    const reasons = [{ code: "indexed_source_newer", path: "b/x.md" }];
    const run = await ask(
      { payload: { syncState: "stale", staleReasons: reasons } },
      { sourceFile: "a/y.md" },
    );
    expect(run.confirm.mock.calls[0]?.[2]).toEqual([]);
    const dotted = [{ code: "indexed_source_newer", path: "a./b.md" }];
    const kept = await ask(
      { payload: { syncState: "stale", staleReasons: dotted } },
      { sourceFile: "a./b.md" },
    );
    expect(kept.confirm.mock.calls[0]?.[2]).toEqual(dotted);
  });

  test("a note names no path for a reason without one", async () => {
    const run = await ask({
      payload: FRESH,
      compiler: { code: "compiler_changed" },
    });
    expect(run.text).toBe(
      `${FOUND} Note: KB store is stale (1 uncompiled change). Run \`kibi sync\` before relying on these results.`,
    );
  });

  test("a payload without a sync state leaves freshness unknown", async () => {
    for (const payload of [
      null,
      undefined,
      "text",
      { staleReasons: [] },
      { syncState: 3 },
      { syncState: "unknown", staleReasons: [] },
    ]) {
      const run = await ask({ payload });
      expect(run.text).toBe(FOUND);
      expect(run.data.meta).toBeUndefined();
      expect(run.confirm).toHaveBeenCalledTimes(1);
    }
  });

  test("an unreadable payload still reports stale evidence", async () => {
    const run = await ask({
      payload: "text",
      compiler: { code: "compiler_changed", path: "x.md" },
    });
    expect(run.data.meta.staleReasonCount).toBe(1);
    const unknown = await ask({
      payload: { syncState: "unknown", staleReasons: "none" },
      compiler: { code: "compiler_changed", path: "x.md" },
    });
    expect(unknown.data.meta.staleReasonCount).toBe(1);
    const stale = await ask({
      payload: { syncState: "stale", staleReasons: "none" },
    });
    expect(stale.confirm.mock.calls[0]?.[2]).toEqual([]);
  });

  test("hands the confirmation step only the reasons a query can care about", async () => {
    const reasons = [
      { code: "indexed_source_newer", path: "src/other.ts" },
      { code: "indexed_source_newer", path: "./docs\\a.md" },
      { code: "indexed_source_newer", path: "docs/a.md/inner.md" },
      { code: "indexed_source_newer", path: ".kb" },
      { code: "indexed_source_newer", path: ".kb/requirements/r.md" },
      { code: "indexed_source_newer", path: ".kbx/other.md" },
      { code: "indexed_source_newer" },
      { code: "knowledge_source_newer", path: "src/other.ts" },
    ];
    const run = await ask(
      { payload: { syncState: "stale", staleReasons: reasons } },
      { sourceFile: "docs/a.md" },
    );
    expect(run.confirm).toHaveBeenCalledWith("/ws", STORE, [
      reasons[1],
      reasons[2],
      reasons[3],
      reasons[4],
      reasons[6],
      reasons[7],
    ]);
    const unscoped = await ask({
      payload: { syncState: "stale", staleReasons: reasons },
    });
    expect(unscoped.confirm.mock.calls[0]?.[2]).toEqual([
      reasons[3],
      reasons[4],
      reasons[6],
      reasons[7],
    ]);
  });

  test("a filter overlaps a reason path as a file or a directory", async () => {
    const reason = (p: string) => ({ code: "indexed_source_newer", path: p });
    const kept = async (filter: string, p: string) =>
      (
        await ask(
          { payload: { syncState: "stale", staleReasons: [reason(p)] } },
          { sourceFile: filter },
        )
      ).confirm.mock.calls[0]?.[2].length;
    expect(await kept("src", "src/a.ts")).toBe(1);
    expect(await kept("src/a.ts", "src")).toBe(1);
    expect(await kept("src/a.ts", "src/a.ts")).toBe(1);
    expect(await kept("src", "srcx/a.ts")).toBe(0);
    expect(await kept("srcx/a.ts", "src")).toBe(0);
    expect(await kept("src/a.ts", "src/b.ts")).toBe(0);
    expect(await kept("src", "other/src/a.ts")).toBe(0);
    expect(await kept("a/b", "a")).toBe(1);
    expect(await kept("a", "a/b/c.ts")).toBe(1);
    expect(await kept(".", "src/a.ts")).toBe(1);
    expect(await kept("#frag", "src/a.ts")).toBe(0);
    expect(await kept("../src", "src/a.ts")).toBe(0);
  });

  test("passes the cached sync record to every evidence source", async () => {
    const cache = { fingerprint: "x" };
    const run = await ask({ payload: FRESH, syncCache: cache });
    expect(run.read).toHaveBeenCalledWith(STORE);
    expect(run.confirm.mock.calls[0]).toEqual(["/ws", STORE, [], cache]);
    expect(run.compiler.mock.calls[0]).toEqual([STORE, undefined, cache]);
    expect(run.extraction.mock.calls[0]).toEqual([
      "/ws",
      STORE,
      undefined,
      cache,
    ]);
    expect(run.quarantine.mock.calls[0]).toEqual(["/ws", STORE, cache]);
    expect(run.untracked.mock.calls[0]).toEqual(["/ws"]);
    expect(run.missing.mock.calls[0]).toEqual(["/ws", STORE, undefined, cache]);
    const bare = await ask({ payload: FRESH });
    expect(bare.confirm.mock.calls[0]).toEqual(["/ws", STORE, []]);
    expect(bare.compiler.mock.calls[0]).toEqual([STORE]);
    expect(bare.extraction.mock.calls[0]).toEqual(["/ws", STORE]);
    expect(bare.quarantine.mock.calls[0]).toEqual(["/ws", STORE, null]);
    expect(bare.missing.mock.calls[0]).toEqual(["/ws", STORE, undefined]);
  });

  test("gathers every evidence source, sorted by path", async () => {
    const run = await ask({
      payload: {
        syncState: "stale",
        staleReasons: [{ code: "kb_changed", path: "m.md" }],
      },
      compiler: { code: "compiler_changed", path: "z.md" },
      extraction: [{ code: "extraction_failed", path: "b.md" }],
      quarantine: [{ code: "source_quarantined", path: "d.md" }],
      untracked: [{ code: "untracked_authored_source", path: "a.md" }],
      missing: [{ code: "cached_source_missing", path: "c.md" }],
    });
    expect(run.data.meta.staleReasonCount).toBe(6);
    expect(
      run.data.meta.staleReasons.map((r: Row) => `${r.code}@${r.path}`),
    ).toEqual([
      "untracked_authored_source@a.md",
      "extraction_failed@b.md",
      "cached_source_missing@c.md",
      "source_quarantined@d.md",
      "kb_changed@m.md",
      "compiler_changed@z.md",
    ]);
    expect(run.text).toBe(
      `${FOUND} Note: KB store is stale (6 uncompiled changes (a.md, b.md, c.md (+3 more))), 1 of them quarantined. Run \`kibi sync\` for the others before relying on these results; \`kibi sync\` cannot lift a quarantine: fix the source as \`kibi check\` (kb_check) describes, then sync.`,
    );
  });

  test("reasons without a path sort first and a single reason reads singular", async () => {
    const run = await ask({
      payload: FRESH,
      compiler: { code: "compiler_changed" },
      missing: [{ code: "cached_source_missing", path: "a.md" }],
    });
    expect(run.data.meta.staleReasons).toEqual([
      { code: "compiler_changed", entityIds: [] },
      { code: "cached_source_missing", path: "a.md", entityIds: [] },
    ]);
    expect(Object.keys(run.data.meta.staleReasons[0])).toEqual([
      "code",
      "entityIds",
    ]);
    const one = await ask({
      payload: FRESH,
      missing: [{ code: "cached_source_missing", path: "a.md" }],
    });
    expect(one.text).toBe(
      `${FOUND} Note: KB store is stale (1 uncompiled change (a.md)). Run \`kibi sync\` before relying on these results.`,
    );
  });

  test("irrelevant stale evidence leaves a fresh store fresh", async () => {
    const run = await ask({
      payload: FRESH,
      compiler: { code: "indexed_source_newer", path: "src/other.ts" },
    });
    expect(run.text).toBe(FOUND);
    expect(run.data.meta).toBeUndefined();
    const filtered = await ask(
      {
        payload: FRESH,
        compiler: { code: "indexed_source_newer", path: "a.md" },
      },
      { sourceFile: "b.md" },
    );
    expect(filtered.data.meta).toBeUndefined();
    const stale = await ask({
      payload: { syncState: "stale", staleReasons: [] },
      compiler: { code: "indexed_source_newer", path: "src/other.ts" },
    });
    expect(stale.data.meta).toBeUndefined();
  });

  test("compacts a reason to a code, a path and at most ten entity ids", async () => {
    const ids = Array.from({ length: 12 }, (_, index) => `REQ-${index}`);
    const run = await ask({
      payload: FRESH,
      compiler: {
        code: 7,
        path: 9,
        entityIds: ["X", 1, null, ...ids],
        detail: "dropped",
      },
      missing: [
        { code: "a", path: "p.md", entityIds: "none" },
        { code: "b", path: "q.md", entityIds: ids.slice(0, 10) },
      ],
    });
    expect(run.data.meta.staleReasons).toStrictEqual([
      { code: "stale_source", entityIds: ["X", ...ids.slice(0, 9)] },
      { code: "a", path: "p.md", entityIds: [] },
      { code: "b", path: "q.md", entityIds: ids.slice(0, 10) },
    ]);
  });

  test("flags a truncated reason list only past ten reasons", async () => {
    const make = (count: number) =>
      Array.from({ length: count }, (_, index) => ({
        code: "cached_source_missing",
        path: `f${String(index).padStart(2, "0")}.md`,
      }));
    const ten = await ask({ payload: FRESH, missing: make(10) });
    expect(ten.data.meta).toStrictEqual({
      syncState: "stale",
      dirty: true,
      staleReasonCount: 10,
      staleReasons: make(10).map((r) => ({ ...r, entityIds: [] })),
    });
    const eleven = await ask({ payload: FRESH, missing: make(11) });
    expect(eleven.data.meta.staleReasonCount).toBe(11);
    expect(eleven.data.meta.staleReasons).toHaveLength(10);
    expect(eleven.data.meta.staleReasonsTruncated).toBe(true);
    expect(eleven.data.meta.staleReasons[9].path).toBe("f09.md");
  });
});

const card = (id: string) => ({
  id,
  type: id.startsWith("ADR") ? "adr" : "req",
  title: `Title ${id}`,
  statement: "",
  status: "open",
  firm: false,
  scope: "in",
  score: 1,
  coverage: 0.8,
  evidence: ["title words"],
  folded: [],
});
const seed = (id: string) => ({
  id,
  type: id.startsWith("ADR") ? "adr" : "req",
  title: `Title ${id}`,
  status: "open",
  score: 1,
  reasons: ["title words"],
});

type Decide = {
  ids?: string[];
  sources?: Record<string, string>;
  present?: unknown;
  seedIds?: string[];
  governing?: string[];
  summaries?: Record<string, Row>;
  queryThrows?: boolean;
  found?: Row;
  retrieval?: Row;
  anchors?: Row;
  hints?: unknown;
  cards?: Row[];
  others?: unknown;
  ensure?: () => Promise<unknown>;
  supersededBy?: Record<string, string>;
  input?: Row;
  detached?: boolean;
};

/** Run kb_search over decisions against a canned store and evidence. */
async function decide(world: World, options: Decide = {}) {
  const stubs = install(world);
  const ids = options.ids ?? ["REQ-1"];
  const cards = options.cards ?? ids.map(card);
  const seeds = (options.seedIds ?? ids).map(seed);
  if (options.anchors)
    spy(anchorsModule, "inferSourceAnchors").mockReturnValue(options.anchors);
  if (options.hints !== undefined)
    spy(hintsModule, "searchHintsAnalysis").mockReturnValue(options.hints);
  if (options.others !== undefined)
    spy(otherRules, "otherRulesOf").mockReturnValue(options.others);
  const reload = spy(entities, "reloadFullEntities").mockImplementation(
    async (_prolog: unknown, rows: Row[]) =>
      rows.map((row) => ({
        ...row,
        entity: { full: (row.entity as Row).id },
      })),
  );
  const searched = spy(decisionSearch, "searchDecisions").mockResolvedValue({
    cards,
    retrieval: {
      cards,
      ranking: ids,
      otherScopes: { count: 0, ids: [] },
      uncoveredTerms: [],
      coverage: 0.8,
      ...options.retrieval,
    },
    meaning: [],
    fused: false,
    seeds,
    weak: false,
    decisionCount: 5,
    sources: options.sources,
    supersededBy: options.supersededBy,
    ...options.found,
  });
  const answer = spy(answers, "buildSearchAnswer").mockResolvedValue({
    governing: (options.governing ?? [ids[0]]).map((id) => ({
      id,
      facts: [],
    })),
    ungoverned: [],
  });
  const summaries = options.summaries ?? {};
  const read = spy(knowledge, "readEntitySummary").mockImplementation(
    (_root: string, id: string) => ({ id, ...(summaries[id] ?? {}) }),
  );
  const queries: string[] = [];
  const prolog = {
    query: async (goal: string) => {
      queries.push(goal);
      if (options.queryThrows) throw new Error("engine down");
      if (options.present === null) return { success: false, bindings: {} };
      return {
        success: true,
        bindings: {
          Present:
            options.present === undefined
              ? `[${ids.join(",")}]`
              : options.present,
        },
      };
    },
  };
  const base = stubs.context(prolog);
  const result = await executeSearch(
    { query: "q", ...options.input } as never,
    {
      ...base,
      ...(options.detached ? { branchAttachment: undefined } : {}),
      ...(options.ensure ? { ensurePlugins: options.ensure } : {}),
    },
  );
  return {
    ...stubs,
    answer,
    reload,
    searched,
    read,
    queries,
    text: result.content[0]?.text as string,
    data: result.structuredContent as Loose,
    options: answer.mock.calls[0]?.[2] as Loose,
  };
}

describe("decision search freshness", () => {
  test("a fresh store and every card in it leaves the search fresh", async () => {
    const run = await decide({ payload: FRESH });
    expect(run.options.syncState).toBe("fresh");
    expect(run.options.staleReasonCount).toBeUndefined();
    expect(Object.keys(run.options)).not.toContain("staleWarningNote");
    expect(run.data.meta).toBeUndefined();
    expect(run.queries).toEqual([
      "findall(Id, (member(Id, ['REQ-1']), kb_entity(Id, _, _)), Present)",
    ]);
    expect(run.text).not.toContain("stale");
  });

  test("an unattached or unreadable store leaves the search unknown", async () => {
    const stubs = install({ payload: FRESH });
    spy(decisionSearch, "searchDecisions").mockResolvedValue({
      cards: [],
      retrieval: {
        cards: [],
        ranking: [],
        otherScopes: { count: 0, ids: [] },
        uncoveredTerms: [],
        coverage: 0,
      },
      meaning: [],
      fused: false,
      seeds: [],
      weak: true,
      decisionCount: 5,
    });
    const answer = spy(answers, "buildSearchAnswer").mockResolvedValue({
      governing: [],
      ungoverned: [],
    });
    const result = await executeSearch({ query: "q" } as never, {
      ...stubs.context(),
      branchAttachment: undefined,
    });
    expect(result.structuredContent as Loose).toMatchObject({ branch: null });
    expect(stubs.calls).toEqual([]);
    expect(answer).not.toHaveBeenCalled();
    for (const world of [
      { store: { state: "missing", path: STORE } },
      { store: { state: "corrupt", path: STORE }, noReason: true },
    ]) {
      const run = await decide(world);
      expect(run.options.syncState).toBe("unknown");
      expect(run.calls).toEqual([]);
    }
    const detached = await decide({ payload: FRESH }, { detached: true });
    expect(detached.options.syncState).toBe("unknown");
    expect(detached.calls).toEqual([]);
  });

  test("a store that cannot be read leaves the search unknown", async () => {
    const run = await decide({ payload: null });
    expect(run.options.syncState).toBe("unknown");
    expect(run.data.meta).toBeUndefined();
    const unknown = await decide({
      payload: { syncState: "unknown", staleReasons: [] },
    });
    expect(unknown.options.syncState).toBe("unknown");
  });

  test("asks freshness for the located files, without a leading ./", async () => {
    const run = await decide(
      { payload: FRESH },
      {
        input: {
          sourceLocations: [{ path: "./docs/a.md" }, { path: "src/b.ts" }],
        },
      },
    );
    expect(run.calls[0]?.goal).toBe(
      "status:kb_query_freshness_json(['docs/a.md','src/b.ts'], JsonString)",
    );
  });

  test("a card missing from the compiled store is reported and not seeded", async () => {
    const run = await decide(
      { payload: FRESH },
      {
        ids: ["REQ-1", "REQ-2", "REQ-3"],
        sources: { "REQ-2": "docs/two.md" },
        present: "[REQ-1]",
      },
    );
    expect(run.options.syncState).toBe("stale");
    expect(run.options.staleReasonCount).toBe(2);
    expect(run.options.staleWarningNote).toBe(
      "Note: KB store is stale (2 uncompiled changes (docs/two.md (+1 more))). Run `kibi sync` before relying on these results.",
    );
    expect(
      run.answer.mock.calls[0]?.[1].map((m: Loose) => m.entity.id),
    ).toEqual(["REQ-1"]);
    expect(run.data.meta).toStrictEqual({
      syncState: "stale",
      dirty: true,
      staleReasonCount: 2,
      staleReasons: [
        {
          code: "unindexed_corpus_entity",
          path: "docs/two.md",
          entityIds: ["REQ-2"],
        },
        { code: "unindexed_corpus_entity", entityIds: ["REQ-3"] },
      ],
    });
    expect(run.text).toEndWith(` ${run.options.staleWarningNote}`);
  });

  test("when no card is in the compiled store nothing seeds the answer", async () => {
    const run = await decide({ payload: FRESH }, { present: "[]" });
    expect(run.answer).not.toHaveBeenCalled();
    expect(run.data.answer).toBeUndefined();
    expect(run.data.meta.staleReasonCount).toBe(1);
  });

  test("a store the engine cannot answer about drops no seed", async () => {
    const run = await decide({ payload: FRESH }, { present: null });
    expect(run.options.syncState).toBe("fresh");
    expect(run.answer.mock.calls[0]?.[1]).toHaveLength(1);
    const throwing = install({ payload: FRESH });
    expect(throwing.calls).toEqual([]);
  });

  test("stale evidence adds to the cards missing from the store", async () => {
    const run = await decide(
      {
        payload: FRESH,
        missing: [{ code: "cached_source_missing", path: "m.md" }],
      },
      {
        ids: ["REQ-1", "REQ-2"],
        present: "[REQ-1]",
        sources: { "REQ-2": "n.md" },
      },
    );
    expect(run.data.meta.staleReasonCount).toBe(2);
    expect(run.data.meta.staleReasons.map((r: Row) => r.code)).toEqual([
      "cached_source_missing",
      "unindexed_corpus_entity",
    ]);
    expect(run.options.staleReasonCount).toBe(2);
    expect(run.options.staleWarningNote).toBe(
      "Note: KB store is stale (1 uncompiled change (m.md)). Run `kibi sync` before relying on these results.",
    );
  });

  test("a stale store reports its own meta and count when every card is indexed", async () => {
    const run = await decide({
      payload: FRESH,
      missing: [{ code: "cached_source_missing", path: "m.md" }],
    });
    expect(run.options.syncState).toBe("stale");
    expect(run.options.staleReasonCount).toBe(1);
    expect(run.data.meta.staleReasonCount).toBe(1);
  });

  test("a quarantined source is named for the cards it holds, and not reported as unindexed", async () => {
    const quarantined = {
      code: "source_quarantined",
      path: "docs/q.md",
      remediation: "Fix the front matter.",
    };
    const run = await decide(
      { payload: FRESH, quarantine: [quarantined] },
      {
        ids: ["REQ-1", "REQ-2", "REQ-3"],
        sources: {
          "REQ-1": "docs/q.md",
          "REQ-2": "docs/q.md",
          "REQ-3": "x.md",
        },
        present: "[REQ-3]",
      },
    );
    expect(run.data.notes).toEqual([
      "REQ-1, REQ-2 come from docs/q.md, a quarantined source: it is not compiled as written, so it may be missing from the governing answer or differ from the compiled KB. Fix the front matter.",
    ]);
    expect(run.data.meta.staleReasons.map((r: Row) => r.code)).toEqual([
      "source_quarantined",
    ]);
    const single = await decide(
      {
        payload: FRESH,
        extraction: [{ code: "source_extraction_failed", path: "docs/q.md" }],
      },
      { sources: { "REQ-1": "docs/q.md" } },
    );
    expect(single.data.notes).toEqual([
      "REQ-1 comes from docs/q.md, a quarantined source: it is not compiled as written, so it may be missing from the governing answer or differ from the compiled KB.",
    ]);
    const elsewhere = await decide(
      { payload: FRESH, quarantine: [quarantined] },
      { sources: { "REQ-1": "other.md" } },
    );
    expect(elsewhere.data.notes).toBeUndefined();
    const neither = await decide(
      { payload: FRESH, quarantine: [quarantined] },
      {},
    );
    expect(neither.data.notes).toBeUndefined();
  });

  test("an untracked source holds back the unindexed report of its cards", async () => {
    const run = await decide(
      {
        payload: FRESH,
        untracked: [{ code: "untracked_authored_source", path: "docs/u.md" }],
      },
      {
        ids: ["REQ-1", "REQ-2"],
        sources: { "REQ-1": "docs/u.md", "REQ-2": "docs/v.md" },
        present: "[]",
      },
    );
    expect(
      run.data.meta.staleReasons.map((r: Row) => `${r.code}@${r.path}`),
    ).toEqual([
      "untracked_authored_source@docs/u.md",
      "unindexed_corpus_entity@docs/v.md",
    ]);
    expect(run.data.notes).toBeUndefined();
  });

  test("only an untracked or quarantined source with a path holds back a card", async () => {
    const run = await decide(
      {
        payload: FRESH,
        untracked: [
          { code: "untracked_authored_source", path: "u.md" },
          { code: "untracked_authored_source" },
        ],
        missing: [{ code: "cached_source_missing", path: "m.md" }],
        quarantine: [{ code: "source_quarantined" }],
      },
      {
        ids: ["REQ-u", "REQ-m", "REQ-n"],
        sources: { "REQ-u": "u.md", "REQ-m": "m.md" },
        present: "[]",
      },
    );
    expect(
      run.data.meta.staleReasons.flatMap((r: Row) =>
        r.code === "unindexed_corpus_entity"
          ? [(r.entityIds as string[])[0]]
          : [],
      ),
    ).toEqual(["REQ-m", "REQ-n"]);
    expect(run.data.notes).toBeUndefined();
  });

  test("a store the engine cannot read is named in the answer and the text", async () => {
    const run = await decide({
      store: {
        state: "corrupt",
        path: STORE,
        errorCode: "bad",
        detail: "broken",
      },
    });
    expect(run.options.syncState).toBe("stale");
    expect(run.options.staleReasonCount).toBe(1);
    expect(run.queries).toHaveLength(1);
  });

  test("asks the store about each distinct card and seed once", async () => {
    const run = await decide(
      { payload: FRESH },
      {
        ids: ["REQ-1", "REQ-2"],
        seedIds: ["REQ-2", "REQ-3", ""],
        present: "[kb:entity/REQ-1, REQ-2, 'REQ-3']",
      },
    );
    expect(run.queries).toEqual([
      "findall(Id, (member(Id, ['REQ-1','REQ-2','REQ-3']), kb_entity(Id, _, _)), Present)",
    ]);
    expect(run.options.syncState).toBe("fresh");
    const none = await decide({ payload: FRESH }, { ids: [] });
    expect(none.queries).toEqual([]);
    expect(none.data.meta).toBeUndefined();
  });

  test("an answer the engine cannot give drops nothing", async () => {
    for (const options of [
      { queryThrows: true },
      { present: null },
      { present: 5 },
    ]) {
      const run = await decide({ payload: FRESH }, options);
      expect(run.options.syncState).toBe("fresh");
      expect(run.data.meta).toBeUndefined();
      expect(run.answer.mock.calls[0]?.[1]).toHaveLength(1);
    }
  });

  test("a requirement in doubt says so in its row, the answer and the text", async () => {
    const run = await decide(
      { payload: FRESH },
      {
        ids: ["REQ-1", "ADR-1", "REQ-2", "REQ-3"],
        governing: ["REQ-1", "REQ-2"],
        summaries: {
          "REQ-1": {
            contradicted: {
              symbol: "expire",
              sourceFile: "src/k.ts",
              note: "  wrong\n  way ",
            },
          },
          "ADR-1": {
            contradicted: { symbol: "s", sourceFile: "f.ts", note: "n" },
          },
          "REQ-3": {
            codeChanged: {
              anchor: "added",
              changes: [
                { commit: "c0ffee", subject: "Rework", notes: [], lines: [] },
              ],
            },
          },
        },
      },
    );
    expect(run.read.mock.calls).toEqual([
      ["/ws", "REQ-1"],
      ["/ws", "REQ-2"],
      ["/ws", "REQ-3"],
    ]);
    const first =
      "in doubt: the code was recorded as contradicting it (expire in src/k.ts: wrong way); not support for a change: ask the person which holds";
    const third =
      "in doubt: its code changed after it was added: c0ffee Rework; check the code and that change before relying on it; not support for a change: ask the person which holds";
    const rows = run.data.results as Loose[];
    expect(rows.map((row) => row.reasons)).toEqual([
      [first, "title words"],
      ["title words"],
      ["title words"],
      [third, "title words"],
    ]);
    expect(run.data.answer.governing).toStrictEqual([
      { id: "REQ-1", facts: [], doubt: first },
      { id: "REQ-2", facts: [] },
    ]);
    expect(run.text).toContain(
      " In doubt: REQ-1 (the code was recorded as contradicting it), REQ-3 (its code changed after it was added: c0ffee Rework). A record in doubt is not support for a change: ask the person which holds.",
    );
    const quiet = await decide({ payload: FRESH }, { ids: ["REQ-1"] });
    expect(quiet.text).not.toContain("In doubt");
    expect(quiet.data.answer.governing).toStrictEqual([
      { id: "REQ-1", facts: [] },
    ]);
    const noAnswer = await decide(
      { payload: FRESH },
      {
        ids: ["REQ-1"],
        summaries: {
          "REQ-1": {
            contradicted: { symbol: "s", sourceFile: "f", note: "n" },
          },
        },
        input: { answer: false },
      },
    );
    expect(noAnswer.data.answer).toBeUndefined();
    expect(noAnswer.text).toContain("In doubt: REQ-1");
  });

  test("a superseded card is passed to the answer", async () => {
    const run = await decide(
      { payload: FRESH },
      { supersededBy: { "REQ-old": "REQ-1" } },
    );
    expect(run.options.supersededBy).toStrictEqual({ "REQ-old": "REQ-1" });
    const none = await decide({ payload: FRESH });
    expect(Object.keys(none.options)).not.toContain("supersededBy");
  });
});

describe("store state beside typed query answers", () => {
  const STALE = {
    payload: FRESH,
    missing: [{ code: "cached_source_missing", path: "m.md" }],
  };
  const NOTE =
    "Note: KB store is stale (1 uncompiled change (m.md)). Run `kibi sync` before relying on these results.";
  const UNCOMPILED = { detail: "empty.", remediation: {} };
  const UNCOMPILED_NOTE =
    "Note: empty. Run kibi sync before relying on query results.";
  const domain = (defined: boolean) => ({
    defined,
    subjectFacts: defined ? [{ id: "F1", title: "T", definition: "d" }] : [],
    broader: [],
    narrower: [],
    distinctFrom: [],
    requirements: [],
    claims: [],
    scenarios: [],
  });

  type Kind = {
    name: string;
    input: Row;
    page: (empty: boolean) => Pick<World, "discovery">;
    separator: string;
  };
  const kinds: Kind[] = [
    {
      name: "fact",
      input: { predicate: "color" },
      page: (empty) => ({
        discovery: {
          mode: "predicate",
          rows: empty ? [] : [{ id: "F1", name: "color", args: ["a"] }],
          count: empty ? 0 : 1,
        },
      }),
      separator: "\n",
    },
    {
      name: "subject",
      input: { factKind: "subject", subjectKey: "order" },
      page: (empty) => ({ discovery: empty }),
      separator: "\n",
    },
    {
      name: "entity",
      input: {},
      page: () => ({}),
      separator: " ",
    },
  ];

  async function runKind(kind: Kind, empty: boolean, world: World) {
    const stubs = install({ ...kind.page(empty), ...world });
    spy(subjects, "readSubjectDomain").mockResolvedValue(domain(!empty));
    spy(entities, "queryEntitiesViaQuery").mockResolvedValue({
      entities: empty
        ? []
        : [{ id: "A", type: "req", title: "T", status: "open" }],
      count: empty ? 0 : 1,
    });
    const result = await executeQuery(kind.input as never, stubs.context());
    return {
      ...stubs,
      text: result.content[0]?.text as string,
      data: result.structuredContent as Loose,
    };
  }

  for (const kind of kinds) {
    test(`${kind.name}: a stale store adds its note and meta, empty or not`, async () => {
      for (const empty of [true, false]) {
        const run = await runKind(kind, empty, STALE);
        expect(run.text).toEndWith(`${kind.separator}${NOTE}`);
        expect(run.data.meta.staleReasonCount).toBe(1);
        expect(run.data.branchStore).toBeUndefined();
        expect(run.calls.map((call) => call.goal)).toEqual([
          "status:kb_query_freshness_json([], JsonString)",
        ]);
      }
    });

    test(`${kind.name}: a fresh store adds nothing`, async () => {
      for (const empty of [true, false]) {
        const run = await runKind(kind, empty, { payload: FRESH });
        expect(run.text).not.toContain("Note:");
        expect(Object.keys(run.data)).not.toContain("meta");
        expect(Object.keys(run.data)).not.toContain("branchStore");
      }
    });

    test(`${kind.name}: an empty answer from a store never compiled names it`, async () => {
      const run = await runKind(kind, true, {
        uncompiled: UNCOMPILED,
        ...STALE,
      });
      expect(run.text).toEndWith(`${kind.separator}${UNCOMPILED_NOTE}`);
      expect(run.text).not.toContain("KB store is stale");
      expect(run.data.branchStore).toStrictEqual({
        state: "not_compiled",
        code: branchStore.BRANCH_STORE_NOT_COMPILED,
        path: STORE,
        detail: "empty.",
        remediation: {},
      });
      expect(Object.keys(run.data)).not.toContain("meta");
      expect(run.calls).toEqual([]);
    });

    test(`${kind.name}: an answer with rows ignores an uncompiled store`, async () => {
      const run = await runKind(kind, false, {
        store: { state: "missing", path: STORE },
        uncompiled: UNCOMPILED,
      });
      expect(run.text).not.toContain("Note:");
      expect(Object.keys(run.data)).not.toContain("branchStore");
    });
  }
});

describe("decision search analysis", () => {
  const found = (extra: Row = {}) => ({ payload: FRESH, ...extra });

  test("the type filter and located paths reach the decision search", async () => {
    const asked = async (input: Row) =>
      (await decide(found(), { input })).searched.mock.calls[0]?.[1];
    expect((await asked({})).types).toBeUndefined();
    expect(Object.keys(await asked({}))).not.toContain("types");
    expect((await asked({ type: "req" })).types).toEqual(["req"]);
    expect((await asked({ type: "adr" })).types).toEqual(["adr"]);
    const located = await asked({
      sourceLocations: [{ path: "./docs/a.md" }, { path: "a./b.md" }],
    });
    expect(located.paths).toEqual(["docs/a.md", "a./b.md"]);
    expect(located).toMatchObject({ query: "q", limit: 5, offset: 0 });
    const faceted = await asked({
      semanticFacets: { subject: ["order", "cart"], action: ["pay"] },
    });
    expect(faceted.query).toBe("q order cart pay");
  });

  test("an uncompiled store, not stale evidence, speaks for the store", async () => {
    const run = await decide({
      payload: FRESH,
      uncompiled: { detail: "empty.", remediation: {} },
      missing: [{ code: "cached_source_missing", path: "m.md" }],
    });
    expect(run.calls).toEqual([]);
    expect(run.queries).toEqual([]);
    expect(run.data.meta).toBeUndefined();
    expect(run.options).toMatchObject({
      syncState: "stale",
      staleReasonCount: 1,
      staleWarningNote:
        "Note: empty. Run kibi sync before relying on search results.",
    });
    expect(run.text).toEndWith(
      " Note: empty. Run kibi sync before relying on search results.",
    );
  });

  test("a stale list longer than the meta keeps its true count", async () => {
    const missing = Array.from({ length: 12 }, (_, index) => ({
      code: "cached_source_missing",
      path: `f${String(index).padStart(2, "0")}.md`,
    }));
    const run = await decide(found({ missing }), {
      ids: ["REQ-1", "REQ-2"],
      present: "[REQ-1]",
    });
    expect(run.data.meta.staleReasonCount).toBe(13);
    expect(run.data.meta.staleReasons).toHaveLength(10);
    expect(run.data.meta.staleReasonsTruncated).toBe(true);
    expect(run.options.staleReasonCount).toBe(13);
  });

  test("unindexed cards are reported in id order", async () => {
    const run = await decide(found(), {
      ids: ["REQ-3", "REQ-1", "REQ-2"],
      present: "[]",
    });
    expect(
      run.data.meta.staleReasons.map(
        (reason: Row) => (reason.entityIds as string[])[0],
      ),
    ).toEqual(["REQ-1", "REQ-2", "REQ-3"]);
  });

  test("a quarantine note names the cards and the seeds of the source", async () => {
    const run = await decide(
      {
        payload: FRESH,
        quarantine: [{ code: "source_quarantined", path: "q.md" }],
      },
      {
        ids: ["REQ-1"],
        seedIds: ["REQ-2"],
        sources: { "REQ-1": "q.md", "REQ-2": "q.md" },
        present: "[REQ-1, REQ-2]",
      },
    );
    expect(run.data.notes).toEqual([
      "REQ-1, REQ-2 come from q.md, a quarantined source: it is not compiled as written, so it may be missing from the governing answer or differ from the compiled KB.",
    ]);
    const fresh = await decide(found(), {
      sources: { "REQ-1": "q.md" },
    });
    expect(fresh.data.notes).toBeUndefined();
  });

  test("cards without a stored seed give no answer", async () => {
    const run = await decide(found(), { ids: ["REQ-1"], seedIds: [] });
    expect(run.answer).not.toHaveBeenCalled();
    const noCards = await decide(found(), {
      cards: [],
      ids: [],
      seedIds: ["REQ-1"],
      found: { weak: true },
      retrieval: { ranking: [] },
    });
    expect(noCards.answer).not.toHaveBeenCalled();
  });

  test("an ambiguous answer passes the flag on", async () => {
    const run = await decide(found(), { found: { ambiguous: true } });
    expect(run.options.ambiguous).toBe(true);
    expect(run.data.queryAnalysis.ambiguous).toBe(true);
    const plain = await decide(found());
    expect(Object.keys(plain.options)).not.toContain("ambiguous");
    expect(Object.keys(plain.data.queryAnalysis)).not.toContain("ambiguous");
  });

  test("the summary analysis lists only what it has", async () => {
    const bare = await decide(found());
    expect(bare.data.queryAnalysis).toStrictEqual({
      rankingMode: "intent-v1",
      unit: "decision",
      decisionCount: 5,
      fused: false,
      coverage: 0.8,
    });
    const rich = await decide(found(), {
      found: { weak: true, abstained: true },
      retrieval: {
        uncoveredTerms: ["zebra", "yak"],
        otherScopes: { count: 2, ids: ["REQ-x", "REQ-y"] },
        coverage: 0.81234,
      },
    });
    expect(rich.data.queryAnalysis).toStrictEqual({
      rankingMode: "intent-v1",
      unit: "decision",
      decisionCount: 5,
      fused: false,
      weak: true,
      coverage: 0.812,
      uncoveredTerms: ["zebra", "yak"],
      otherScopes: { count: 2, ids: ["REQ-x", "REQ-y"] },
    });
    expect(rich.text).toContain(
      "Not in any card: zebra, yak. 2 more in other scopes (REQ-x, REQ-y).",
    );
  });

  test("the full analysis states every field", async () => {
    const run = await decide(found(), {
      input: { fields: "full" },
      retrieval: { coverage: 0.81234 },
    });
    expect(run.data.queryAnalysis).toStrictEqual({
      rankingMode: "intent-v1",
      unit: "decision",
      decisionCount: 5,
      fused: false,
      weak: false,
      ambiguous: false,
      abstained: false,
      coverage: 0.812,
      uncoveredTerms: [],
      otherScopes: { count: 0, ids: [] },
    });
    expect(run.options.detail).toBe("full");
    const summary = await decide(found());
    expect(summary.options.detail).toBe("summary");
  });

  test("a card with no shared word abstains, and says what the question names", async () => {
    const zero = { ...card("REQ-1"), coverage: 0 };
    const run = await decide(found(), { cards: [zero] });
    expect(run.data.queryAnalysis.abstained).toBe(true);
    const named = (inferred: Row[], ambiguous: Row[]) => ({
      anchors: { inferred, ambiguous },
      cards: [] as Row[],
      ids: [] as string[],
      seedIds: [] as string[],
      retrieval: { ranking: [] as string[] },
    });
    const file = [{ path: "src/a.ts", via: "path" }];
    const several = [{ name: "go", paths: ["a.ts", "b.ts"] }];
    const notes = async (options: Row) =>
      (await decide(found(), options as Decide)).data.notes[0];
    const anchored = (await notes(named(file, []))) as string;
    expect(anchored).toStartWith(
      "The search abstained: no entity shares enough of the question's words, though the question names code the KB records.",
    );
    expect(anchored).toContain("kb_query sourceFile");
    expect(await notes(named([], several))).toContain(
      "names code the KB records in several files",
    );
    expect(await notes(named([], []))).toStartWith(
      "The search abstained: no entity shares enough of the question's words.",
    );
    expect(await notes(named([], []))).not.toContain("names code");
    const weak = (inferred: Row[], ambiguous: Row[]) => ({
      ...named(inferred, ambiguous),
      cards: [card("REQ-1")],
      ids: ["REQ-1"],
      found: { weak: true },
      retrieval: { ranking: ["REQ-1"] },
    });
    expect(await notes(weak(file, []))).toContain(
      "the question names code the KB records, and the cards are the nearest decisions. Read what is linked to that code with kb_query sourceFile",
    );
    expect(await notes(weak([], several))).toContain(
      "the question names code the KB records in several files, and the cards are the nearest decisions. Search again with sourceLocations",
    );
    expect(await notes(weak([], []))).toContain(
      "the cards are the nearest decisions, and the words listed in queryAnalysis.uncoveredTerms appear in none of them",
    );
  });

  test("an empty knowledge base and an empty page have their own notes", async () => {
    const empty = await decide(found(), {
      cards: [],
      ids: [],
      seedIds: [],
      found: { decisionCount: 0, weak: true },
      retrieval: { ranking: [] },
    });
    expect(empty.data.notes).toEqual([
      "No decisions (requirements or ADRs) are recorded in this knowledge base yet.",
    ]);
    const page = async (offset: number, ranked: number) =>
      (
        await decide(found(), {
          cards: [],
          ids: [],
          seedIds: [],
          found: { weak: true },
          retrieval: {
            ranking: Array.from({ length: ranked }, (_, i) => `R-${i}`),
          },
          input: { offset },
        })
      ).data.notes[0];
    expect(await page(5, 1)).toBe(
      "No rows on this page: the question matched 1 decision, and this page starts at offset 5 with the limit given. Lower the offset or raise the limit to see them.",
    );
    expect(await page(5, 3)).toContain("matched 3 decisions, and");
  });

  test("a weak search lists titles on the first page only", async () => {
    const first = await decide(found(), { found: { weak: true } });
    expect(first.data.nextActions).toHaveLength(1);
    const later = await decide(found(), {
      found: { weak: true },
      input: { offset: 1 },
    });
    expect(later.data.nextActions).toBeUndefined();
    const strong = await decide(found());
    expect(strong.data.nextActions).toBeUndefined();
  });
});

describe("typed row search store state", () => {
  const ROW_NOTE =
    "Note: KB store is stale (1 uncompiled change (m.md)). Run `kibi sync` before relying on these results.";
  const STALE = {
    payload: FRESH,
    missing: [{ code: "cached_source_missing", path: "m.md" }],
  };

  async function rows(
    world: World,
    options: {
      input?: Row;
      matches?: Row[];
      analysis?: Row;
      answer?: Row;
      anchors?: Row;
    } = {},
  ) {
    const stubs = install(world);
    const infer = spy(anchorsModule, "inferSourceAnchors").mockReturnValue(
      options.anchors ?? { inferred: [], ambiguous: [] },
    );
    spy(entities, "reloadFullEntities").mockImplementation(
      async (_prolog: unknown, rows: Row[]) =>
        rows.map((row) => ({
          ...row,
          entity: { ...(row.entity as Row), full: true },
        })),
    );
    const matches = options.matches ?? [
      {
        entity: { id: "SC-1", type: "scenario", title: "S" },
        score: 1,
        reasons: ["title"],
      },
    ];
    const analysis = { ambiguous: false, topScore: 0.9, ...options.analysis };
    spy(intent, "validateIntentSearchInput").mockImplementation(
      () => undefined,
    );
    const searched = spy(intent, "executeIntentSearch").mockResolvedValue({
      matches,
      analysis,
    });
    const answer = spy(answers, "buildSearchAnswer").mockResolvedValue(
      options.answer ?? {
        governing: [{ id: "REQ-g1", facts: [] }],
        ungoverned: [],
      },
    );
    const result = await executeSearch(
      { query: "q", type: "scenario", ...options.input } as never,
      stubs.context(),
    );
    return {
      ...stubs,
      infer,
      searched,
      answer,
      text: result.content[0]?.text as string,
      data: result.structuredContent as Loose,
      options: answer.mock.calls[0]?.[2] as Loose,
    };
  }

  test("a stale store is named in the text, the meta and the answer", async () => {
    const run = await rows(STALE);
    expect(run.text).toEndWith(` ${ROW_NOTE}`);
    expect(run.data.meta.staleReasonCount).toBe(1);
    expect(run.options).toMatchObject({
      syncState: "stale",
      staleReasonCount: 1,
      staleWarningNote: ROW_NOTE,
    });
    expect(run.calls.map((call) => call.goal)).toEqual([
      "status:kb_query_freshness_json([], JsonString)",
    ]);
  });

  test("a fresh or unreadable store adds nothing but its state", async () => {
    const fresh = await rows({ payload: FRESH });
    expect(fresh.text).not.toContain("Note:");
    expect(Object.keys(fresh.data)).not.toContain("meta");
    expect(fresh.options.syncState).toBe("fresh");
    expect(Object.keys(fresh.options)).not.toContain("staleReasonCount");
    expect(Object.keys(fresh.options)).not.toContain("staleWarningNote");
    const unknown = await rows({ payload: null });
    expect(unknown.options.syncState).toBe("unknown");
  });

  test("an uncompiled store is named instead of the stale evidence", async () => {
    const run = await rows({
      ...STALE,
      uncompiled: { detail: "empty.", remediation: {} },
    });
    expect(run.calls).toEqual([]);
    expect(run.text).toEndWith(
      " Note: empty. Run kibi sync before relying on search results.",
    );
    expect(run.text).not.toContain("KB store is stale");
    expect(Object.keys(run.data)).not.toContain("meta");
    expect(run.options).toStrictEqual({
      workspaceRoot: "/ws",
      branch: "kb-main",
      detail: "summary",
      syncState: "stale",
      staleReasonCount: 1,
    });
  });

  test("the answer covers the first page of a ranking that found something", async () => {
    const none = await rows({ payload: FRESH }, { matches: [] });
    expect(none.answer).not.toHaveBeenCalled();
    expect(none.data.notes).toHaveLength(1);
    const later = await rows({ payload: FRESH }, { input: { offset: 1 } });
    expect(later.answer).not.toHaveBeenCalled();
    const off = await rows({ payload: FRESH }, { input: { answer: false } });
    expect(off.answer).not.toHaveBeenCalled();
    const close = await rows(
      { payload: FRESH },
      { analysis: { ambiguous: true } },
    );
    expect(close.options.ambiguous).toBe(true);
    expect(close.text).toContain(
      " (top matches are close; confirm before relying on one)",
    );
    const plain = await rows({ payload: FRESH });
    expect(Object.keys(plain.options)).not.toContain("ambiguous");
  });

  test("passes the facets, locations and score floor to the ranking", async () => {
    const run = await rows(
      { payload: FRESH },
      {
        input: {
          semanticFacets: { subject: ["order"] },
          sourceLocations: [{ path: "src/a.ts" }],
          minScore: 0.3,
        },
      },
    );
    expect(run.searched.mock.calls[0]?.[0]).toStrictEqual({
      query: "q",
      type: "scenario",
      semanticFacets: { subject: ["order"] },
      sourceLocations: [{ path: "src/a.ts" }],
      minScore: 0.3,
    });
    expect(run.calls[0]?.goal).toBe(
      "status:kb_query_freshness_json(['src/a.ts'], JsonString)",
    );
    const bare = await rows({ payload: FRESH });
    expect(bare.searched.mock.calls[0]?.[0]).toStrictEqual({
      query: "q",
      type: "scenario",
    });
  });

  test("a question naming a missing file suggests the search with it", async () => {
    const run = await rows(
      { payload: FRESH },
      {
        input: { query: "what about src/missing.ts" },
        analysis: { topScore: 0.9 },
      },
    );
    expect(run.data.nextActions).toEqual([
      {
        operation: "kb_search",
        input: {
          query: "what about src/missing.ts",
          sourceLocations: [{ path: "src/missing.ts" }],
        },
        reason:
          "The question names src/missing.ts; its words were left out of the topic. Pass it as sourceLocations to also see the requirements linked to that file.",
        required: false,
      },
    ]);
    expect(run.text).toContain(
      " The question names src/missing.ts; its words were left out of the topic.",
    );
  });

  test("a weak top match lists titles only below the score floor", async () => {
    const at = async (topScore: number | undefined) =>
      (await rows({ payload: FRESH }, { analysis: { topScore } })).data
        .nextActions;
    expect(await at(0.43)).toHaveLength(1);
    expect(await at(0.44)).toBeUndefined();
    expect(await at(undefined)).toHaveLength(1);
  });

  test("infers the files a question names unless locations were given", async () => {
    const run = await rows({ payload: FRESH });
    expect(run.infer.mock.calls).toEqual([["/ws", "q"]]);
    const located = await rows(
      { payload: FRESH },
      { input: { sourceLocations: [{ path: "src/a.ts" }] } },
    );
    expect(located.infer).not.toHaveBeenCalled();
    const facets = await rows(
      { payload: FRESH },
      { input: { rankingMode: "legacy", semanticFacets: { subject: ["a"] } } },
    );
    expect(facets.infer).toHaveBeenCalledTimes(1);
    const inferred = await rows(
      { payload: FRESH },
      {
        anchors: {
          inferred: [{ path: "src/a.ts", via: "path" }],
          ambiguous: [],
        },
      },
    );
    expect(inferred.searched.mock.calls[0]?.[0].sourceLocations).toEqual([
      { path: "src/a.ts" },
    ]);
    expect(inferred.text).toContain(" The question names src/a.ts;");
  });

  test("an abstained search says so in its text", async () => {
    const run = await rows({ payload: FRESH }, { matches: [] });
    expect(run.text).toBe(
      "No intent search results for 'q' (abstained). No entity shares enough of the question's words: ask again in the words and language the KB is written in, or pass sourceLocations.",
    );
  });

  test("names a top match that no requirement owns", async () => {
    const answer = (rank: number) => ({
      governing: [],
      ungoverned: [{ id: "SC-1", type: "scenario", title: "S", rank }],
    });
    const owned = async (value: Row) =>
      (await rows({ payload: FRESH }, { answer: value })).text;
    expect(await owned(answer(1))).toContain(
      ". Governing: none found (the top match SC-1 is linked to no requirement).",
    );
    expect(await owned(answer(2))).toEndWith("Governing: none found.");
    expect(await owned({ governing: [] })).toEndWith("Governing: none found.");
  });

  test("a requirement the answer quotes is cut to its identity, unless full", async () => {
    const matches = [
      {
        entity: {
          id: "REQ-g1",
          type: "req",
          title: "T",
          status: "open",
          extra: 1,
        },
        score: 1,
        reasons: ["title"],
      },
    ];
    const answer = {
      governing: [{ id: "REQ-g1", statement: "Whole.", facts: [] }],
      ungoverned: [],
    };
    const slim = await rows({ payload: FRESH }, { matches, answer });
    expect(slim.data.results[0].entity).toStrictEqual({
      id: "REQ-g1",
      type: "req",
      title: "T",
    });
    const full = await rows(
      { payload: FRESH },
      { matches, answer, input: { fields: "full" } },
    );
    expect(full.data.results[0].entity).toStrictEqual({
      id: "REQ-g1",
      type: "req",
      title: "T",
      status: "open",
      extra: 1,
      full: true,
    });
  });

  test("full fields ask the answer for full detail", async () => {
    const run = await rows({ payload: FRESH }, { input: { fields: "full" } });
    expect(run.options.detail).toBe("full");
  });
});

describe("lexical search store state", () => {
  const NOTE =
    "Note: KB store is stale (1 uncompiled change (m.md)). Run `kibi sync` before relying on these results.";
  const STALE = {
    payload: FRESH,
    missing: [{ code: "cached_source_missing", path: "m.md" }],
  };

  async function lexical(world: World) {
    const stubs = install(world);
    spy(entities, "loadSearchCandidates").mockResolvedValue([{ id: "A" }]);
    spy(ranking, "rankEntities").mockResolvedValue([
      { entity: { id: "A" }, score: 1, reasons: ["title"] },
    ]);
    const result = await executeSearch(
      { query: "q", rankingMode: "legacy" } as never,
      stubs.context(),
    );
    return {
      ...stubs,
      text: result.content[0]?.text as string,
      data: result.structuredContent as Loose,
    };
  }

  test("a stale store is named in the text and the meta", async () => {
    const run = await lexical(STALE);
    expect(run.text).toBe(
      `Found 1 search results for 'q'. Showing 1 (offset 0, limit 10): A [title] ${NOTE}`,
    );
    expect(run.data.meta.staleReasonCount).toBe(1);
    expect(run.calls.map((call) => call.goal)).toEqual([
      "status:kb_query_freshness_json([], JsonString)",
    ]);
  });

  test("a fresh store adds nothing, and an uncompiled one is named alone", async () => {
    const fresh = await lexical({ payload: FRESH });
    expect(fresh.text).toBe(
      "Found 1 search results for 'q'. Showing 1 (offset 0, limit 10): A [title]",
    );
    expect(Object.keys(fresh.data)).not.toContain("meta");
    const uncompiled = await lexical({
      ...STALE,
      uncompiled: { detail: "empty.", remediation: {} },
    });
    expect(uncompiled.calls).toEqual([]);
    expect(uncompiled.text).toEndWith(
      " Note: empty. Run kibi sync before relying on search results.",
    );
    expect(Object.keys(uncompiled.data)).not.toContain("meta");
  });
});

describe("decision search details", () => {
  const found = (extra: Row = {}) => ({ payload: FRESH, ...extra });

  test("a store with a problem leaves no source held back", async () => {
    const run = await decide({
      store: { state: "corrupt", path: STORE, errorCode: "bad", detail: "x" },
    });
    expect(run.data.notes).toBeUndefined();
    expect(run.data.meta.staleReasons.map((r: Row) => r.code)).toEqual(["bad"]);
  });

  test("an answer needs a stored seed and a card", async () => {
    const run = await decide(found(), {
      cards: [],
      ids: [],
      seedIds: ["REQ-1"],
      present: "[REQ-1]",
      found: { weak: true },
    });
    expect(run.answer).not.toHaveBeenCalled();
  });

  test("lists several governing requirements and the other rules of a firm card", async () => {
    const run = await decide(found(), {
      ids: ["REQ-1", "REQ-2"],
      governing: ["REQ-1", "REQ-2"],
      cards: [{ ...card("REQ-1"), firm: true }, card("REQ-2")],
      others: {
        rules: [
          { id: "REQ-9", statement: "Nine.", via: { kind: "same_file" } },
        ],
        text: "Others.",
        nextAction: {
          operation: "ask_person",
          input: {},
          reason: "Ask.",
          required: false,
        },
      },
    });
    expect(run.text).toContain("Governing: REQ-1, REQ-2.");
    expect(run.text).toContain("\nOthers.");
    expect(run.data.otherRules).toHaveLength(1);
    const plain = await decide(found(), { governing: [] });
    expect(plain.text).not.toContain("Others.");
  });

  test("a firm card is reloaded with its firmness", async () => {
    const run = await decide(found(), {
      cards: [{ ...card("REQ-1"), firm: true }, card("REQ-2")],
      ids: ["REQ-1", "REQ-2"],
      input: { fields: "full" },
    });
    const rows = run.reload.mock.calls[0]?.[1] as Row[];
    expect(rows.map((row) => row.entity)).toEqual([
      {
        id: "REQ-1",
        type: "req",
        title: "Title REQ-1",
        status: "open",
        firmness: "firm",
      },
      { id: "REQ-2", type: "req", title: "Title REQ-2", status: "open" },
    ]);
  });

  test("a provider that cannot load is listed with no items", async () => {
    const run = await decide(found(), {
      input: { fields: "full" },
      ensure: async () => {
        throw new Error("no provider");
      },
    });
    expect(run.data.queryAnalysis.hints).toStrictEqual({
      provider: null,
      items: [],
      diagnostics: [
        {
          pluginId: "unresolved",
          packageName: null,
          mode: "replace",
          code: "provider_unavailable",
          message: "no provider",
        },
      ],
    });
  });

  describe("hints in a summary", () => {
    const item = { id: "R1", score: 0.5, title: "Related" };
    const shadow = [{ provider: "p", items: [{ id: "S1", score: 0.2 }] }];
    const diagnostics = [{ pluginId: "x", code: "c", message: "m" }];
    const hinted = async (hints: Row, extra: Decide = {}) => {
      const run = await decide(found(), {
        hints,
        found: { fused: true },
        ...extra,
      });
      return { hints: run.data.queryAnalysis.hints, text: run.text };
    };

    test("keep the ids and scores of a fused strong answer", async () => {
      const run = await hinted({ items: [item] });
      expect(run.hints).toStrictEqual({ items: [{ id: "R1", score: 0.5 }] });
      expect(run.text).toContain(" Related by meaning: R1.");
    });

    test("keep a shadow and diagnostics even without items", async () => {
      expect((await hinted({ items: [], diagnostics })).hints).toStrictEqual({
        diagnostics,
      });
      expect((await hinted({ shadow })).hints).toStrictEqual({ shadow });
      expect(
        (await hinted({ items: [item], shadow, diagnostics })).hints,
      ).toStrictEqual({
        items: [{ id: "R1", score: 0.5 }],
        shadow,
        diagnostics,
      });
    });

    test("say nothing when there is nothing to show", async () => {
      expect((await hinted({ items: [] })).hints).toBeUndefined();
      expect((await hinted({})).hints).toBeUndefined();
      const run = await decide(found());
      expect(run.data.queryAnalysis.hints).toBeUndefined();
    });

    test("stay whole when the answer is not fused, weak, abstained or full", async () => {
      const whole = { items: [item], shadow };
      expect(
        (await hinted(whole, { found: { fused: false } })).hints,
      ).toStrictEqual(whole);
      expect(
        (await hinted(whole, { found: { fused: true, weak: true } })).hints,
      ).toStrictEqual(whole);
      expect(
        (
          await hinted(whole, {
            cards: [{ ...card("REQ-1"), coverage: 0 }],
          })
        ).hints,
      ).toStrictEqual(whole);
      expect(
        (await hinted(whole, { input: { fields: "full" } })).hints,
      ).toStrictEqual(whole);
    });

    test("a later page carries none", async () => {
      const run = await hinted({ items: [item] }, { input: { offset: 1 } });
      expect(run.hints).toBeUndefined();
    });
  });

  test("inferred anchors become the located paths, and given ones are not inferred over", async () => {
    const anchors = {
      inferred: [{ path: "src/a.ts", via: "path" }],
      ambiguous: [],
    };
    const run = await decide(found(), { anchors });
    expect(run.searched.mock.calls[0]?.[1].paths).toEqual(["src/a.ts"]);
    expect(run.calls[0]?.goal).toBe(
      "status:kb_query_freshness_json(['src/a.ts'], JsonString)",
    );
    const given = await decide(found(), {
      anchors,
      input: { sourceLocations: [{ path: "docs/b.md" }] },
    });
    expect(given.searched.mock.calls[0]?.[1].paths).toEqual(["docs/b.md"]);
  });
});

describe("answer helpers", () => {
  test("a quoted answer cuts a match to its identity", () => {
    const rows = [
      {
        entity: { id: "A", type: "req", title: "T", status: "open" },
        score: 1,
        reasons: ["r"],
      },
      { entity: { id: "B", status: "open" }, score: 2, reasons: [] },
      { entity: { id: "C", type: "req" }, score: 3, reasons: [] },
      { entity: { type: "req" }, score: 4, reasons: [] },
    ];
    expect(slimAnsweredMatches(rows, new Set())).toStrictEqual(rows);
    expect(
      slimAnsweredMatches(rows, new Set(["A", "B", "C"])) as unknown,
    ).toStrictEqual([
      {
        entity: { id: "A", type: "req", title: "T" },
        score: 1,
        reasons: ["r"],
      },
      { entity: { id: "B" }, score: 2, reasons: [] },
      { entity: { id: "C", type: "req" }, score: 3, reasons: [] },
      rows[3],
    ]);
  });

  test("next actions list titles only for a weak or abstained page", () => {
    const base = {
      query: "q",
      type: undefined,
      abstained: false,
      listTitles: false,
      unlocatedPaths: [],
      sourceLocations: undefined,
    };
    const anchors = {
      inferred: [{ path: "src/a.ts", via: "path" as const }],
      ambiguous: [],
    };
    expect(searchNextActions({ ...base, anchors })).toEqual([]);
    expect(
      searchNextActions({ ...base, listTitles: true, anchors }).map(
        (action) => [action.operation, action.input],
      ),
    ).toEqual([
      ["kb_query", { sourceFile: "src/a.ts" }],
      ["kb_query", { type: "req" }],
    ]);
    expect(
      searchNextActions({
        ...base,
        listTitles: true,
        type: "adr",
        abstained: true,
      })[0]?.reason,
    ).toStartWith("The search abstained:");
  });
});
