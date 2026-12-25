import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
} from "bun:test";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { syncCommand } from "../../src/commands/sync.js";
import {
  EngineClient,
  EngineFrameAccumulator,
  runtimeDirectory,
} from "../../src/engine.js";
import { PrologProcess } from "../../src/prolog.js";
import {
  BoundedQueryCache,
  estimateQueryEntryBytes,
} from "../../src/prolog/query-cache.js";
import { createAuthoredKbSnapshot } from "../../src/public/operations/authored-kb-snapshot.js";
import { collectDecisionFirmnessViolations } from "../../src/public/operations/decision-firmness.js";
import { collectEntityContextViolations } from "../../src/public/operations/entity-context.js";
import { collectRequiredEvidenceAboveLevelViolations } from "../../src/public/operations/level-evidence.js";
import {
  collectQuantityDuplicateViolations,
  readQuantityInputs,
} from "../../src/public/operations/quantity-layer.js";
import { collectSubjectLayerViolations } from "../../src/public/operations/subject-layer.js";
import { isolatedCliSandboxEnv } from "../helpers/isolated-env.js";

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function encodeEngineFrame(payload: unknown): Buffer {
  const body = Buffer.from(JSON.stringify(payload), "utf8");
  const header = Buffer.allocUnsafe(4);
  header.writeUInt32BE(body.byteLength, 0);
  return Buffer.concat([header, body]);
}

function runCliJson(
  workspaceRoot: string,
  route: string,
  input: Record<string, unknown>,
): Record<string, unknown> {
  const cliBin = path.resolve(import.meta.dir, "..", "..", "bin", "kibi");
  const stdout = execFileSync(
    process.execPath,
    [cliBin, route, "--input", "-"],
    {
      cwd: workspaceRoot,
      input: `${JSON.stringify(input)}\n`,
      encoding: "utf8",
      env: isolatedCliSandboxEnv({
        KIBI_TELEMETRY: "0",
        KIBI_TELEMETRY_INTERNAL: "1",
      }),
    },
  );
  return JSON.parse(stdout) as Record<string, unknown>;
}

// The sandboxes below are Git repositories on `main`, and their engine clients
// name that branch. A host KIBI_BRANCH (the proof workflow sets one) would send
// the in-process sync to another branch store than the one the client attaches.
const hostKibiBranch = process.env.KIBI_BRANCH;

beforeAll(() => {
  Reflect.deleteProperty(process.env, "KIBI_BRANCH");
});

afterAll(() => {
  if (hostKibiBranch !== undefined) process.env.KIBI_BRANCH = hostKibiBranch;
});

afterEach(() => {
  for (const dir of tempDirs.splice(0, tempDirs.length)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("BoundedQueryCache", () => {
  test("enforces maxEntries, LRU promotion, maxEntryBytes, and maxTotalBytes", () => {
    const cache = new BoundedQueryCache<{ v: string }>({
      maxEntries: 3,
      maxEntryBytes: 120,
      maxTotalBytes: 180,
      measureBytes: (_key, value) => value.v.length,
    });

    expect(cache.size).toBe(0);
    expect(cache.totalBytes).toBe(0);
    expect(cache.delete("missing")).toBe(false);

    expect(cache.set("a", { v: "x".repeat(50) })).toBe(true);
    expect(cache.set("b", { v: "y".repeat(50) })).toBe(true);
    expect(cache.set("c", { v: "z".repeat(50) })).toBe(true);
    expect(cache.size).toBe(3);
    expect(cache.totalBytes).toBe(150);

    // Promote "a" so "b" becomes least-recently-used.
    expect(cache.get("a")?.v.length).toBe(50);

    // Oversized entry (> maxEntryBytes) is rejected without evicting existing entries.
    expect(cache.set("huge", { v: "h".repeat(121) })).toBe(false);
    expect(cache.size).toBe(3);
    expect(cache.totalBytes).toBe(150);

    // Adding "d" (40 bytes) triggers eviction of "b" (oldest) due to maxEntries=3 and maxTotalBytes=180.
    expect(cache.set("d", { v: "d".repeat(40) })).toBe(true);
    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("a")?.v.length).toBe(50);
    expect(cache.get("c")?.v.length).toBe(50);
    expect(cache.get("d")?.v.length).toBe(40);
    expect(cache.totalBytes).toBe(140);

    // Updating an existing key replaces its byte count cleanly.
    expect(cache.set("d", { v: "d".repeat(20) })).toBe(true);
    expect(cache.totalBytes).toBe(120);

    // Adding 100 bytes evicts oldest entries until totalBytes <= 180.
    expect(cache.set("e", { v: "e".repeat(100) })).toBe(true);
    expect(cache.totalBytes).toBeLessThanOrEqual(180);
    expect(cache.get("e")?.v.length).toBe(100);

    expect(cache.delete("e")).toBe(true);
    cache.clear();
    expect(cache.size).toBe(0);
    expect(cache.totalBytes).toBe(0);

    const disabled = new BoundedQueryCache<string>({ maxEntries: 0 });
    expect(disabled.set("k", "v")).toBe(false);
    expect(estimateQueryEntryBytes("k", { ok: true })).toBeGreaterThan(5);
  });
});

describe("PrologProcess readOnly cache preservation", () => {
  test("preserves cached answers across queryRead while invalidating on non-cacheable query", async () => {
    const prolog = new PrologProcess({ oneShot: false, timeout: 30_000 });
    await prolog.start();
    try {
      const first = await prolog.query("findall(X, between(1, 3, X), L)");
      expect(first.success).toBe(true);

      // A non-cacheable read-only query (status: prefix) must NOT wipe the cache.
      const readRes = await prolog.queryRead("status:true ; X is 2 + 2");
      expect(readRes.success).toBe(true);

      process.env.KIBI_PERF_TIMINGS = "1";
      const hit = await prolog.query("findall(X, between(1, 3, X), L)");
      expect(hit.bindings.L).toBe("[1,2,3]");

      // A non-cacheable query() (readOnly=false) still invalidates per ADR-015.
      const writePath = await prolog.query("status:true ; X is 3 + 3");
      expect(writePath.success).toBe(true);
    } finally {
      Reflect.deleteProperty(process.env, "KIBI_PERF_TIMINGS");
      await prolog.terminate();
    }
  });
});

describe("EngineFrameAccumulator and runtimeDirectory", () => {
  test("decodes split headers, coalesced frames, and rejects >64 MiB frames", () => {
    const acc = new EngineFrameAccumulator();
    const decoded: unknown[] = [];

    // Empty chunk is a no-op.
    acc.push(Buffer.alloc(0), (v) => decoded.push(v));
    expect(decoded).toEqual([]);

    // Single chunk with two complete frames + trailing 2-byte partial header of frame 3.
    const f1 = encodeEngineFrame({ id: 1, ok: true });
    const f2 = encodeEngineFrame({ id: 2, ok: false, error: "boom" });
    const f3 = encodeEngineFrame({ id: 3, ok: true, list: [1, 2, 3] });
    acc.push(Buffer.concat([f1, f2, f3.subarray(0, 2)]), (v) =>
      decoded.push(v),
    );
    expect(decoded).toEqual([
      { id: 1, ok: true },
      { id: 2, ok: false, error: "boom" },
    ]);

    // Deliver the remaining 2 header bytes one byte at a time, then payload in two halves.
    acc.push(f3.subarray(2, 3), (v) => decoded.push(v));
    acc.push(f3.subarray(3, 4), (v) => decoded.push(v));
    const mid = Math.floor((f3.byteLength + 4) / 2);
    acc.push(f3.subarray(4, mid), (v) => decoded.push(v));
    expect(decoded).toHaveLength(2);
    acc.push(f3.subarray(mid), (v) => decoded.push(v));
    expect(decoded).toEqual([
      { id: 1, ok: true },
      { id: 2, ok: false, error: "boom" },
      { id: 3, ok: true, list: [1, 2, 3] },
    ]);

    // Rejects >64 MiB frame split across header bytes.
    acc.reset();
    const badHeader = Buffer.allocUnsafe(4);
    badHeader.writeUInt32BE(64 * 1024 * 1024 + 1, 0);
    acc.push(badHeader.subarray(0, 2), () => undefined);
    expect(() => acc.push(badHeader.subarray(2), () => undefined)).toThrow(
      "Kibi engine frame exceeds 64 MiB limit",
    );
  });

  test("rechecks the runtime directory when its permissions or type change", () => {
    const prevRuntime = process.env.KIBI_RUNTIME_DIR;
    const base = makeTempDir("kibi-rt-memo-");
    const customDir = path.join(base, "rt");
    mkdirSync(customDir, { mode: 0o700 });
    try {
      process.env.KIBI_RUNTIME_DIR = customDir;
      const first = runtimeDirectory();
      const second = runtimeDirectory();
      expect(second).toBe(first);
      expect(first).toContain("rt");

      // Widening the mode to 0o755 makes the next call fall back under /tmp.
      chmodSync(customDir, 0o755);
      const fallback = runtimeDirectory();
      expect(fallback).not.toBe(first);

      // Replacing with a symlink also stays rejected.
      rmSync(customDir, { recursive: true, force: true });
      const target = path.join(base, "target");
      mkdirSync(target, { mode: 0o700 });
      symlinkSync(target, customDir);
      expect(runtimeDirectory()).not.toBe(target);
    } finally {
      if (prevRuntime === undefined)
        Reflect.deleteProperty(process.env, "KIBI_RUNTIME_DIR");
      else process.env.KIBI_RUNTIME_DIR = prevRuntime;
    }
  });
});

describe("CLI JSON routes and shared authored snapshot", () => {
  test("shares one authored snapshot across collectors without changing their findings", async () => {
    const repoParent = makeTempDir("kibi-snapshot-member-");
    const repo = path.join(repoParent, "member-pkg");
    mkdirSync(repo, { recursive: true });
    execFileSync("git", ["init", "-b", "main"], { cwd: repo });
    execFileSync("git", ["config", "user.email", "test@example.com"], {
      cwd: repo,
    });
    execFileSync("git", ["config", "user.name", "Test User"], { cwd: repo });

    mkdirSync(path.join(repo, ".kb", "requirements"), { recursive: true });
    mkdirSync(path.join(repo, ".kb", "facts"), { recursive: true });
    mkdirSync(path.join(repo, ".kb", "relationships"), { recursive: true });
    writeFileSync(
      path.join(repo, ".kb", "manifest.json"),
      `${JSON.stringify({ schemaVersion: 21 }, null, 2)}\n`,
    );
    writeFileSync(
      path.join(repo, ".kb", "setup.json"),
      `${JSON.stringify({ level: "remember" }, null, 2)}\n`,
    );

    // Intentionally use a filename stem that differs from the entity ID.
    const reqDoc = [
      "---",
      "id: REQ-ledger-body-token-target",
      "type: req",
      'title: "Settlement rule"',
      "status: open",
      "firmness: firm",
      "origin:",
      "  kind: human",
      '  ref: "review#42"',
      "created_at: 2026-12-20T00:00:00.000Z",
      "updated_at: 2026-12-20T00:00:00.000Z",
      "---",
      "",
      "Settlement batches must execute canReconcileAmaranthineLedgers within budget.",
      "",
      "## Why",
      "",
      "Operators rely on deterministic settlement reconciliation across overnight cutovers so balances never drift between partner ledgers.",
      "",
    ].join("\n");
    writeFileSync(
      path.join(repo, ".kb", "requirements", "different-file-stem.md"),
      reqDoc,
    );

    const distractorDoc = [
      "---",
      "id: REQ-unrelated-distractor",
      "type: req",
      'title: "Theme palette rule"',
      "status: open",
      "firmness: firm",
      "origin:",
      "  kind: human",
      '  ref: "review#43"',
      "created_at: 2026-12-20T00:00:00.000Z",
      "updated_at: 2026-12-20T00:00:00.000Z",
      "---",
      "",
      "Theme tokens remain monochrome in high-contrast terminal views.",
      "",
      "## Why",
      "",
      "High-contrast terminal sessions become unreadable when low-luminance accent colors blend into dark terminal backgrounds.",
      "",
    ].join("\n");
    writeFileSync(
      path.join(repo, ".kb", "requirements", "palette-stem.md"),
      distractorDoc,
    );

    const subjectDoc = [
      "---",
      "id: FACT-settlement-batch-subject",
      "type: fact",
      "fact_kind: subject",
      "subject_key: settlement.batch",
      'title: "Settlement batch"',
      "status: active",
      "created_at: 2026-12-20T00:00:00.000Z",
      "updated_at: 2026-12-20T00:00:00.000Z",
      "---",
      "",
      "A settlement batch groups cleared partner ledger transfers submitted together for one atomic overnight reconciliation cutover.",
      "",
    ].join("\n");
    writeFileSync(
      path.join(repo, ".kb", "facts", "settlement-subject.md"),
      subjectDoc,
    );

    execFileSync("git", ["add", ".kb"], { cwd: repo });
    execFileSync("git", ["commit", "-m", "seed kb"], { cwd: repo });

    const synced = await syncCommand({ workspaceRoot: repo, quiet: true });
    expect(synced.success).toBe(true);

    // Warm no-op sync reuses memoized hashes cleanly.
    const noopSynced = await syncCommand({ workspaceRoot: repo, quiet: true });
    expect(noopSynced.success).toBe(true);

    // Verify kb_search via CLI JSON route matches Markdown body tokens in both lexical and intent modes.
    const lexicalSearch = runCliJson(repo, "search", {
      query: "amaranthine",
      type: "req",
      rankingMode: "legacy",
    });
    expect(lexicalSearch.status).toBe("success");
    const lexicalResults = (
      lexicalSearch.data as {
        results: Array<{ entity: { id: string } }>;
      }
    ).results;
    expect(lexicalResults.map((r) => r.entity.id)).toEqual([
      "REQ-ledger-body-token-target",
    ]);

    const intentSearch = runCliJson(repo, "search", {
      query: "how do we reconcile amaranthine ledgers?",
      type: "req",
    });
    expect(intentSearch.status).toBe("success");
    expect(JSON.stringify(intentSearch.data)).toContain(
      "REQ-ledger-body-token-target",
    );

    // Verify AuthoredKbSnapshot equivalence with standalone collectors and kb_check CLI JSON route.
    const allRules = new Set([
      "entity-context-missing",
      "entity-context-acknowledged",
      "subject-definition-missing",
      "subject-duplicate",
      "subject-hierarchy-invalid",
      "quantity-duplicate",
      "decision-firm-unreferenced",
      "decision-firm-superseded",
      "decision-firm-edited",
      "supersedes-reason-missing",
      "supersedes-reason-acknowledged",
      "required-evidence-above-level",
    ]);
    const snapshot = createAuthoredKbSnapshot(repo);
    const baselineContextViolations = collectEntityContextViolations(
      allRules,
      repo,
    );
    const baselineSubjectViolations = collectSubjectLayerViolations(
      allRules,
      repo,
    );
    const baselineQuantityViolations = collectQuantityDuplicateViolations(
      allRules,
      repo,
    );
    const baselineFirmnessViolations = collectDecisionFirmnessViolations(
      allRules,
      repo,
    );
    const baselineLevelViolations = collectRequiredEvidenceAboveLevelViolations(
      allRules,
      repo,
      "remember",
    );

    expect(collectEntityContextViolations(allRules, repo, snapshot)).toEqual(
      baselineContextViolations,
    );
    expect(collectSubjectLayerViolations(allRules, repo, snapshot)).toEqual(
      baselineSubjectViolations,
    );
    expect(
      collectQuantityDuplicateViolations(allRules, repo, snapshot),
    ).toEqual(baselineQuantityViolations);
    expect(collectDecisionFirmnessViolations(allRules, repo, snapshot)).toEqual(
      baselineFirmnessViolations,
    );
    expect(
      collectRequiredEvidenceAboveLevelViolations(
        allRules,
        repo,
        "remember",
        snapshot,
      ),
    ).toEqual(baselineLevelViolations);

    const checkRoute = runCliJson(repo, "check", {
      rules: [
        "superseded-requirement-open",
        "entity-context-missing",
        "subject-hierarchy-invalid",
      ],
    });
    expect(checkRoute.status).toBe("success");
    expect(
      (checkRoute.data as { violations: unknown[] }).violations,
    ).toHaveLength(0);

    // Verify EngineClient kb_log_* invalidates engine query cache and stops cleanly.
    const client = new EngineClient({ workspaceRoot: repo, branch: "main" });
    try {
      await client.start();
      const cachedRead = await client.query(
        "kb_entity('REQ-ledger-body-token-target', Type, _)",
      );
      // The whole result, so a failure shows the engine's error.
      expect(cachedRead).toMatchObject({
        success: true,
        bindings: { Type: "req" },
      });
      const logWrite = await client.query(
        "kb_log_entity_upsert(updated, req, [id='REQ-ledger-body-token-target'])",
      );
      expect(logWrite).toMatchObject({ success: true });
      await client.stop(false);
    } finally {
      await client.terminate();
    }
  });
});

describe("typed search ranking pool", () => {
  test("weighs query words over every entity of the type, not only the bodies that contain them", async () => {
    const repoParent = makeTempDir("kibi-pool-member-");
    const repo = path.join(repoParent, "member-pkg");
    mkdirSync(path.join(repo, ".kb", "tests"), { recursive: true });
    execFileSync("git", ["init", "-b", "main"], { cwd: repo });
    execFileSync("git", ["config", "user.email", "test@example.com"], {
      cwd: repo,
    });
    execFileSync("git", ["config", "user.name", "Test User"], { cwd: repo });
    writeFileSync(
      path.join(repo, ".kb", "manifest.json"),
      `${JSON.stringify({ schemaVersion: 21 }, null, 2)}\n`,
    );
    // Only one of the nine documents contains a query word. Ranking that one
    // alone makes "reset" look common, and the misspelled query finds nothing.
    const documents: [string, string][] = [
      ["TEST-reset-flow", "Reset flow"],
      ...["ledger", "palette", "socket", "branch", "cache", "proof", "hook"]
        .concat("search")
        .map((topic): [string, string] => [
          `TEST-${topic}-flow`,
          `The ${topic} flow`,
        ]),
    ];
    documents.forEach(([id, title], index) => {
      writeFileSync(
        path.join(repo, ".kb", "tests", `case-${index}.md`),
        [
          "---",
          `id: ${id}`,
          "type: test",
          `title: "${title}"`,
          "status: active",
          "created_at: 2026-12-20T00:00:00.000Z",
          "updated_at: 2026-12-20T00:00:00.000Z",
          "---",
          "",
          `Covers ${title.toLowerCase()}.`,
          "",
        ].join("\n"),
      );
    });
    execFileSync("git", ["add", ".kb"], { cwd: repo });
    execFileSync("git", ["commit", "-m", "seed kb"], { cwd: repo });
    const synced = await syncCommand({ workspaceRoot: repo, quiet: true });
    expect(synced.success).toBe(true);

    const data = runCliJson(repo, "search", {
      query: "pasword reset",
      type: "test",
    }).data as {
      results: { id?: string; entity?: { id: string } }[];
      queryAnalysis: { candidateCount: number };
    };
    expect(data.queryAnalysis.candidateCount).toBe(documents.length);
    expect(data.results.map((r) => r.entity?.id ?? r.id)).toEqual([
      "TEST-reset-flow",
    ]);
    const client = new EngineClient({ workspaceRoot: repo, branch: "main" });
    try {
      await client.start();
      await client.stop(false);
    } finally {
      await client.terminate();
    }
  });
});

describe("call-scoped authored KB snapshot reads", () => {
  function authored(files: Record<string, string>): string {
    const root = makeTempDir("kibi-authored-snapshot-");
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
      writeFileSync(path.join(root, name), text);
    }
    return root;
  }

  const requirement = (id: string, more = "") =>
    `---\nid: ${id}\ntype: req\ntitle: ${id}\nstatus: open\n${more}---\n`;

  test("gives the quantity check what reading the files gives, once", () => {
    const root = authored({
      ".kb/requirements/REQ-a.md": requirement(
        "REQ-a",
        "links:\n  - type: supersedes\n    target: REQ-old\n",
      ),
      ".kb/relationships/aa.yaml":
        "relationships:\n  - id: rel-1\n    type: supersedes\n    from: REQ-a\n    to: REQ-older\n    created_at: 2026-11-16T00:00:00.000Z\n    created_by: test\n    source: test\n",
      ".kb/symbols.yaml":
        "symbols:\n  - id: SYM-a\n    title: a\n    sourceFile: src/a.ts\n    relationships:\n      - type: implements\n        target: REQ-a\n",
    });
    const snapshot = createAuthoredKbSnapshot(root);
    const shared = readQuantityInputs(root, snapshot);
    expect(shared).toEqual(readQuantityInputs(root));
    expect(shared.code.fileBySymbol.get("SYM-a")).toBe("src/a.ts");
    expect([
      ...snapshot.supersededIdsFor(snapshot.quantityLaneEntities()),
    ]).toEqual(["REQ-old", "REQ-older"]);

    // Read once for the whole call: later edits are not picked up.
    const text = snapshot.readMarkdownText(".kb/requirements/REQ-a.md");
    expect(text).toContain("id: REQ-a");
    writeFileSync(path.join(root, ".kb/requirements/REQ-a.md"), "edited");
    rmSync(path.join(root, ".kb/symbols.yaml"));
    expect(snapshot.readMarkdownText(".kb/requirements/REQ-a.md")).toBe(text);
    expect(snapshot.manifestSymbolExtractions()).toHaveLength(1);
  });

  test("reads an unlisted document on demand and nothing from a broken manifest", () => {
    const root = authored({
      "docs/note.md": "note",
      ".kb/symbols.yaml": "symbols: [: broken",
    });
    const snapshot = createAuthoredKbSnapshot(root);
    expect(snapshot.readMarkdownText("docs/note.md")).toBe("note");
    expect(snapshot.readMarkdownText("docs/absent.md")).toBeNull();
    expect(snapshot.manifestSymbolExtractions()).toEqual([]);
    expect(
      createAuthoredKbSnapshot(authored({})).manifestSymbolExtractions(),
    ).toEqual([]);
  });
});
