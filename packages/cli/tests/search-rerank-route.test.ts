// executable_for TEST-search-rerank-order
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import {
  KIBI_PLUGIN_API_VERSION,
  SEARCH_HINTS_CAPABILITY_ID,
  SEARCH_RERANK_CAPABILITY_ID,
} from "@getkibi/plugin-sdk";

const cli = path.resolve(import.meta.dir, "../bin/kibi");
let root: string;

const run = (command: string[], env: Record<string, string>, input = "") => {
  const done = Bun.spawnSync(command, {
    cwd: root,
    stdin: new TextEncoder().encode(input),
    env: { ...process.env, KIBI_TELEMETRY_INTERNAL: "1", ...env },
  });
  if (done.exitCode !== 0)
    throw new Error(`${command.join(" ")}: ${done.stderr}${done.stdout}`);
  return done.stdout.toString();
};

function plugin(name: string, capability: string): void {
  const directory = path.join(root, "node_modules", name);
  mkdirSync(directory, { recursive: true });
  writeFileSync(
    path.join(directory, "package.json"),
    JSON.stringify({ name, version: "1.0.0", type: "module", main: "a.js" }),
  );
  writeFileSync(
    path.join(directory, "a.js"),
    `export const kibiPlugin = {
  apiVersion: ${JSON.stringify(KIBI_PLUGIN_API_VERSION)},
  id: ${JSON.stringify(name)},
  version: "1.0.0",
  permissions: { network: false, metered: false, secrets: [] },
  capabilities: { ${capability} },
};
`,
  );
}

beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), "kibi-rerank-route-"));
  writeFileSync(
    path.join(root, "package.json"),
    JSON.stringify({
      name: "consumer",
      version: "1.0.0",
      dependencies: { "test-hints": "1.0.0", "test-rerank": "1.0.0" },
      kibi: {
        plugins: [
          {
            package: "test-hints",
            capabilities: {
              [SEARCH_HINTS_CAPABILITY_ID]: { mode: "replace" },
            },
          },
          {
            package: "test-rerank",
            capabilities: {
              [SEARCH_RERANK_CAPABILITY_ID]: { mode: "replace" },
            },
          },
        ],
      },
    }),
  );
  plugin(
    "test-hints",
    `searchHints: {
    id: "test.hints",
    model: "test",
    hint: ({ entities }) => ({
      hints: entities.map(({ id }) => ({ id, score: Number(process.env.TEST_MEANING ?? 0.5) })),
    }),
  }`,
  );
  // Reverses the cards and may move only the first: TEST_RERANK picks what it says.
  plugin(
    "test-rerank",
    `searchRerank: {
    id: "test.rerank",
    model: "test",
    limit: 1,
    rerank: async ({ candidates, editedPaths }) => ({
      state: process.env.TEST_RERANK,
      order: candidates.map(({ id }) => id).reverse(),
      confidence: (await editedPaths()).includes("src/a.ts") ? "governing" : "weak",
    }),
    status: async () => ({ state: "ready" }),
  }`,
  );
  run(["git", "init", "-q"], {});
  run([process.execPath, cli, "init"], {});
  for (const [id, body] of [
    ["REQ-alpha", "Export writes a PDF file."],
    ["REQ-beta", "Export keeps a log of each file."],
  ] as const)
    writeFileSync(
      path.join(root, ".kb", "requirements", `${id}.md`),
      `---\nid: ${id}\ntitle: ${body}\nstatus: open\n---\n${body}\n`,
    );
  run(["git", "add", ".kb"], {});
  run([process.execPath, cli, "sync"], {});
}, 120_000);

afterAll(() => rmSync(root, { recursive: true, force: true }));

const envelope = (
  state: string,
  extra: Record<string, unknown> = {},
  env: Record<string, string> = {},
) =>
  JSON.parse(
    run(
      [process.execPath, cli, "search", "--input", "-"],
      { TEST_RERANK: state, ...env },
      JSON.stringify({ query: "export writes a file", ...extra }),
    ),
  );
const search = (...args: Parameters<typeof envelope>) => envelope(...args).data;
const ids = (data: { results: { entity: { id: string } }[] }) =>
  data.results.map((result) => result.entity.id);

describe("kibi search with a configured rerank provider", () => {
  test("refuses an order that moves a card past the provider's limit", () => {
    const kept = search("kept");
    const refused = search("reranked");
    expect(ids(kept)).toHaveLength(2);
    expect(ids(refused)).toEqual(ids(kept));
    expect(refused.queryAnalysis.rerank.applied).toBe(false);
    expect(refused.queryAnalysis.rerank.diagnostics[0].code).toBe(
      "INVALID_CAPABILITY_RESULT",
    );
  }, 120_000);

  test("ignores the order of a kept answer", () => {
    const answer = search("kept");
    expect(ids(answer)).toEqual(["REQ-alpha", "REQ-beta"]);
    expect(answer.queryAnalysis.rerank.applied).toBe(false);
  }, 120_000);

  test("hands the provider the files with uncommitted edits", () => {
    const clean = search("kept");
    expect(clean.queryAnalysis.rerank.confidence).toBe("weak");
    mkdirSync(path.join(root, "src"), { recursive: true });
    writeFileSync(path.join(root, "src", "a.ts"), "export const a = 1;\n");
    const edited = search("kept");
    expect(edited.queryAnalysis.rerank.confidence).toBe("governing");
    expect(ids(edited)).toEqual(ids(clean));
  }, 120_000);

  test("keeps a window place for a decision found by meaning alone", () => {
    writeFileSync(
      path.join(root, ".kb", "requirements", "REQ-gamma.md"),
      "---\nid: REQ-gamma\ntitle: Rooms close at night.\nstatus: open\n---\nRooms close at night.\n",
    );
    run(["git", "add", ".kb"], {});
    run([process.execPath, cli, "sync"], {});
    // Under the floor of the fused ranking, so only the window holds it.
    const weak = { TEST_MEANING: "0.1" };
    expect(ids(search("unavailable", {}, weak))).toContain("REQ-gamma");
    expect(ids(search("unavailable", { hints: false }, weak))).not.toContain(
      "REQ-gamma",
    );
  }, 180_000);

  test("answers an abstention as one, with the cards as hints only", () => {
    for (const [id, title] of [
      ["REQ-0-firm", "Badges are printed on card stock."],
      ["REQ-0-peer", "Badges carry the holder's name."],
    ] as const)
      writeFileSync(
        path.join(root, ".kb", "requirements", `${id}.md`),
        `---\nid: ${id}\ntitle: ${title}\nstatus: open\nfirmness: firm\n---\n${title}\n`,
      );
    mkdirSync(path.join(root, "src"), { recursive: true });
    writeFileSync(path.join(root, "src", "badge.ts"), "export const b = 1;\n");
    writeFileSync(
      path.join(root, ".kb", "symbols.yaml"),
      "symbols:\n  - id: SYM-badge\n    title: b\n    sourceFile: src/badge.ts\n    relationships:\n      - type: implements\n        target: REQ-0-firm\n      - type: implements\n        target: REQ-0-peer\n",
    );
    run(["git", "add", ".kb", "src"], {});
    run([process.execPath, cli, "sync"], {});
    const named = envelope("unavailable", {
      query: "badges printed card stock",
    });
    expect(named.data.otherRules).toBeDefined();
    const asked = (output: { nextActions?: { operation: string }[] }) =>
      (output.nextActions ?? []).map((action) => action.operation);
    expect(asked(named)).toContain("ask_person");

    const answered = envelope(
      "unavailable",
      { query: "???" },
      { TEST_MEANING: "0.1" },
    );
    const none = answered.data;
    expect(ids(none)[0]).toBe("REQ-0-firm");
    expect(ids(none)).toHaveLength(3);
    expect(none.queryAnalysis.abstained).toBe(true);
    expect(none.notes.join(" ")).toContain("The search abstained");
    expect(none.otherRules).toBeUndefined();
    expect(asked(answered)).not.toContain("ask_person");
    expect(asked(answered)).toContain("kb_query");
    // The table names no governing requirement either.
    const table = run([process.execPath, cli, "search", "???"], {
      TEST_MEANING: "0.1",
    });
    expect(table).toContain("not confirmed to govern");
    expect(table).not.toContain("Governing:");
  }, 180_000);
});
