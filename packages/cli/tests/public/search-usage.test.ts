import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  appendCliDiagnosticUsage,
  currentUsageLogPath,
} from "../../src/public/diagnostic-usage.js";
import { executeOperation } from "../../src/public/operations/runtime-types.js";
import {
  kbGitState,
  searchUsageFields,
} from "../../src/public/search-usage.js";

const roots: string[] = [];
const savedEnv = { ...process.env };

afterEach(() => {
  for (const key of ["KIBI_DIAGNOSTIC_DIR", "KIBI_DIAGNOSTIC_RUN_KIND"]) {
    const saved = savedEnv[key];
    if (saved === undefined) Reflect.deleteProperty(process.env, key);
    else process.env[key] = saved;
  }
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

function temporary(): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "kibi-search-usage-"));
  roots.push(root);
  return root;
}

function git(root: string, ...args: string[]): string {
  return execFileSync(
    "git",
    [
      "-C",
      root,
      "-c",
      "user.name=t",
      "-c",
      "user.email=t@example.test",
      ...args,
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  ).trim();
}

const envelope = (data: unknown) => ({
  kibiProtocol: 1,
  operation: "kb_search",
  status: "success",
  data,
});

describe("searchUsageFields", () => {
  test("keeps what the search returned in rank order", () => {
    const fields = searchUsageFields({
      workspaceRoot: temporary(),
      args: { query: "q", sourceLocations: [{ path: "src/a.ts" }] },
      result: envelope({
        results: [
          { entity: { id: "REQ-b", type: "req" }, score: 0.4 },
          { id: "REQ-a", type: "req" },
        ],
        queryAnalysis: { coverage: 0.8 },
        answer: {
          governing: [
            {
              id: "REQ-b",
              facts: [
                { factKind: "subject", claim: "tags.limit" },
                { factKind: "property_value", claim: "tags.limit max eq 1" },
              ],
            },
          ],
          ungoverned: [{ factKind: "subject", claim: "tags.limit" }],
        },
      }),
    });
    expect(fields.search_results).toStrictEqual([
      { id: "REQ-b", type: "req", score: 0.4 },
      { id: "REQ-a", type: "req" },
    ]);
    expect(fields.search_answer).toStrictEqual({
      kind: "governing",
      governing_ids: ["REQ-b"],
      subject_keys: ["tags.limit"],
      coverage: 0.8,
    });
    expect(fields.search_inputs).toStrictEqual({
      source_locations: [{ path: "src/a.ts" }],
    });
    expect(fields).not.toHaveProperty("search_ranking");
    expect(fields).not.toHaveProperty("search_versions");
  });

  test("labels the answer as the result does", () => {
    const kind = (queryAnalysis: object, governing: object[]) =>
      (
        searchUsageFields({
          workspaceRoot: "/nonexistent",
          args: {},
          result: envelope({
            results: [],
            queryAnalysis,
            answer: { governing },
          }),
        }).search_answer as { kind: string }
      ).kind;
    const one = [{ id: "REQ-a" }];
    expect(kind({ abstained: true, weak: true }, [])).toBe("abstained");
    expect(kind({ weak: true }, [])).toBe("weak");
    expect(kind({ ambiguous: true }, one)).toBe("candidates");
    expect(kind({}, one)).toBe("governing");
    expect(kind({ ambiguous: true }, [])).toBe("none");
  });

  test("keeps the ranking trace, bounded", () => {
    const ids = Array.from({ length: 40 }, (_, at) => `REQ-${at}`);
    const fields = searchUsageFields({
      workspaceRoot: "/nonexistent",
      args: {},
      result: envelope({
        results: ids.map((id) => ({ id, type: "req" })),
        queryAnalysis: { topScore: 0.7 },
        answer: { governing: ids.map((id) => ({ id })) },
      }),
      trace: {
        normalizedQuery: "tags",
        anchorFiles: ids,
        hintsProvider: {
          pluginId: "hints",
          pluginVersion: "1.0.0",
          model: "m@1",
        },
        candidates: ids.map((id, at) =>
          at === 0
            ? {
                id,
                bm25Rank: 2,
                meaningRank: 1,
                meaningScore: 0.123456,
                fusedRank: 1,
                finalRank: 1,
                anchored: true,
              }
            : { id, fusedRank: at + 1, finalRank: at + 1, anchored: false },
        ),
      },
    });
    expect(fields.search_results).toHaveLength(30);
    expect(
      (fields.search_answer as { governing_ids: string[] }).governing_ids,
    ).toHaveLength(30);
    expect((fields.search_answer as { top_score: number }).top_score).toBe(0.7);
    expect(
      (fields.search_inputs as { anchor_files: string[] }).anchor_files,
    ).toHaveLength(30);
    expect(fields.search_versions).toStrictEqual({
      hints_plugin: "hints@1.0.0",
      hints_model: "m@1",
    });
    const ranking = fields.search_ranking as object[];
    expect(ranking).toHaveLength(30);
    expect(ranking[0]).toStrictEqual({
      id: "REQ-0",
      bm25_rank: 2,
      meaning_score: 0.1235,
      meaning_rank: 1,
      fused_rank: 1,
      final_rank: 1,
      anchored: true,
    });
    expect(ranking[1]).toStrictEqual({
      id: "REQ-1",
      fused_rank: 2,
      final_rank: 2,
      anchored: false,
    });
  });

  test("keeps only the inputs of a failed search", () => {
    const fields = searchUsageFields({
      workspaceRoot: "/nonexistent",
      args: {},
      trace: { hintsProvider: { pluginId: "h", pluginVersion: "1" } },
    });
    expect(fields).toStrictEqual({
      search_inputs: { source_locations: [] },
      search_versions: { hints_plugin: "h@1" },
      kb_commit: null,
      kb_dirty: null,
    });
  });
});

describe("kbGitState", () => {
  test("names the commit and says whether .kb differs from it", () => {
    const root = temporary();
    git(root, "init", "-q");
    mkdirSync(path.join(root, ".kb"));
    writeFileSync(path.join(root, ".kb", "manifest.json"), "{}\n");
    git(root, "add", ".kb");
    git(root, "commit", "-qm", "kb");
    const commit = git(root, "rev-parse", "HEAD");
    // The log and files outside .kb are not knowledge.
    writeFileSync(path.join(root, ".kb", "usage.log"), "{}\n");
    writeFileSync(path.join(root, "code.ts"), "");
    expect(kbGitState(root)).toStrictEqual({
      kb_commit: commit,
      kb_dirty: false,
    });
    writeFileSync(path.join(root, ".kb", "manifest.json"), "{ }\n");
    expect(kbGitState(root).kb_dirty).toBe(true);
  });
});

describe("diagnostic rows and the log commands read", () => {
  test("a kb_search row carries the search and run fields, redacted", () => {
    const root = temporary();
    const folder = temporary();
    process.env.KIBI_DIAGNOSTIC_DIR = folder;
    process.env.KIBI_DIAGNOSTIC_RUN_KIND = "benchmark";
    appendCliDiagnosticUsage({
      workspaceRoot: root,
      tool: "kb_search",
      businessArgs: { query: "q" },
      telemetry: null,
      startedAt: new Date(),
      status: "success",
      result: envelope({ results: [{ id: "REQ-a", type: "req" }] }),
      searchTrace: {
        normalizedQuery: "password=hunter2secretvalue",
      },
    });
    const file = currentUsageLogPath(root, {
      ...process.env,
      KIBI_DIAGNOSTIC_MODE: "1",
    });
    const text = readFileSync(file, "utf8");
    expect(text).not.toContain("hunter2secretvalue");
    const row = JSON.parse(text);
    expect(row).toMatchObject({
      run_kind: "benchmark",
      run_id: path.basename(file, ".log"),
      search_results: [{ id: "REQ-a", type: "req" }],
    });
  });

  test("reads the run's file only in diagnostic mode with a folder", () => {
    const root = temporary();
    const plain = path.join(root, ".kb", "usage.log");
    const folder = temporary();
    const env = { KIBI_DIAGNOSTIC_DIR: folder };
    expect(currentUsageLogPath(root, env, [])).toBe(plain);
    expect(currentUsageLogPath(root, { KIBI_DIAGNOSTIC_MODE: "1" }, [])).toBe(
      plain,
    );
    for (const [extra, argv] of [
      [{ KIBI_DIAGNOSTIC_MODE: "1" }, []],
      [{ KIBI_MCP_DIAGNOSTIC_MODE: "1" }, []],
      [{}, ["--diagnostic-mode"]],
    ] as const) {
      expect(
        path.dirname(
          currentUsageLogPath(root, { ...env, ...extra }, [...argv]),
        ),
      ).toBe(folder);
    }
  });
});

describe("executeOperation search trace", () => {
  test("adds the trace to the context the runtime opened", async () => {
    const opened = { workspaceRoot: "/w" };
    const closed: unknown[] = [];
    const runtime = {
      open: async () => opened,
      afterSuccess: async () => {},
      close: async (context: unknown) => {
        closed.push(context);
      },
    };
    const spec = {
      name: "kb_search",
      effects: [],
      requiresProlog: false,
      execute: async (_input: unknown, context: unknown) => context,
    };
    const trace = {};
    const seen = await executeOperation(
      runtime as never,
      spec as never,
      {},
      {
        searchTrace: trace,
      },
    );
    // The runtime finds its session by the object it opened.
    expect(seen).toBe(opened as never);
    expect(closed[0]).toBe(opened);
    expect((opened as { searchTrace?: unknown }).searchTrace).toBe(trace);
  });
});
