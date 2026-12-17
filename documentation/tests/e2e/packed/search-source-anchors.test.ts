import assert from "node:assert";
import { type ChildProcess, spawn } from "node:child_process";
import fs from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import {
  type Tarballs,
  type TestSandbox,
  checkPrologAvailable,
  createSandbox,
  kibi,
  packAll,
  parseKibiResult,
  stageSourceFile,
} from "./helpers.js";

const RUN_NODE_TEST_SUITE =
  typeof (globalThis as { Bun?: unknown }).Bun === "undefined";

type Anchored = {
  results: Array<{ entity: { id: string }; reasons: string[] }>;
  queryAnalysis?: {
    inferredSourceLocations?: Array<{
      path: string;
      via: string;
      symbol?: string;
    }>;
  };
};

async function mcpSearch(
  sandbox: TestSandbox,
  args: Record<string, unknown>,
): Promise<Anchored> {
  const proc: ChildProcess = spawn("node", [sandbox.kibiMcpBin], {
    cwd: sandbox.repoDir,
    env: sandbox.env,
    stdio: ["pipe", "pipe", "pipe"],
  });
  try {
    const answer = new Promise<Record<string, unknown>>((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error("Timed out waiting for MCP response")),
        60000,
      );
      let buffered = "";
      proc.stdout?.on("data", (chunk: Buffer) => {
        buffered += chunk.toString();
        const lines = buffered.split("\n");
        buffered = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const message = JSON.parse(line) as {
            id?: number;
            result?: Record<string, unknown>;
          };
          if (message.id === 2) {
            clearTimeout(timeout);
            resolve(message.result ?? {});
          }
        }
      });
    });
    const send = (message: Record<string, unknown>) =>
      proc.stdin?.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
    send({
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "anchors-e2e", version: "1.0.0" },
      },
    });
    send({ method: "notifications/initialized" });
    send({
      id: 2,
      method: "tools/call",
      params: { name: "kb_search", arguments: args },
    });
    const result = await answer;
    const envelope = (result.structuredContent ?? {}) as { data?: unknown };
    return (envelope.data ?? envelope) as Anchored;
  } finally {
    proc.kill();
  }
}

if (RUN_NODE_TEST_SUITE) {
  describe("E2E: kb_search anchors on the code a question names", () => {
    let tarballs: Tarballs;
    let sandbox: TestSandbox;
    let hasProlog = false;

    before(
      async () => {
        hasProlog = checkPrologAvailable();
        if (!hasProlog) return;
        tarballs = await packAll();
        sandbox = createSandbox();
        await sandbox.install(tarballs);
        await sandbox.initGitRepo();
        await kibi(sandbox, ["init"]);

        fs.mkdirSync(join(sandbox.repoDir, ".kb", "requirements"), {
          recursive: true,
        });
        fs.mkdirSync(join(sandbox.repoDir, "src"), { recursive: true });
        fs.writeFileSync(
          join(sandbox.repoDir, "src", "anchored.ts"),
          "export function anchoredHandler(): number {\n  return 1;\n}\n",
          "utf8",
        );
        fs.writeFileSync(
          join(sandbox.repoDir, ".kb", "requirements", "REQ-ANCHOR-001.md"),
          `---
id: REQ-ANCHOR-001
title: Handlers keep their stable names across runs
status: open
priority: must
---

Handlers keep their stable names across runs.
`,
          "utf8",
        );
        fs.writeFileSync(
          join(sandbox.repoDir, ".kb", "requirements", "REQ-ANCHOR-002.md"),
          `---
id: REQ-ANCHOR-002
title: Reports are written in the user's locale
status: open
priority: must
---

Reports are written in the user's locale.
`,
          "utf8",
        );
        fs.writeFileSync(
          join(sandbox.repoDir, ".kb", "symbols.yaml"),
          `symbols:
  - id: SYM-anchored-handler
    title: anchoredHandler
    sourceFile: src/anchored.ts
    status: active
    relationships:
      - type: implements
        target: REQ-ANCHOR-001
`,
          "utf8",
        );
        for (const sourcePath of [
          "src/anchored.ts",
          ".kb/requirements/REQ-ANCHOR-001.md",
          ".kb/requirements/REQ-ANCHOR-002.md",
          ".kb/symbols.yaml",
        ])
          stageSourceFile(sandbox, sourcePath);
        await kibi(sandbox, ["sync"]);
      },
      { timeout: 240000 },
    );

    after(
      async () => {
        if (sandbox) await sandbox.cleanup();
      },
      { timeout: 120000 },
    );

    it(
      "names the same anchors and requirements over the CLI and MCP as when sourceLocations are passed",
      { timeout: 240000 },
      async (testContext) => {
        if (!hasProlog) {
          testContext.skip("SWI-Prolog is unavailable");
          return;
        }
        const query = "anchoredHandler name logging";
        const named = parseKibiResult<Anchored>(
          (await kibi(sandbox, ["search", query, "--format", "json"])).stdout,
        );
        assert.deepStrictEqual(named.queryAnalysis?.inferredSourceLocations, [
          { path: "src/anchored.ts", via: "symbol", symbol: "anchoredHandler" },
        ]);
        assert.ok(
          named.results[0]?.reasons.includes("linked to src/anchored.ts"),
        );

        const viaMcp = await mcpSearch(sandbox, { query });
        assert.deepStrictEqual(
          viaMcp.queryAnalysis?.inferredSourceLocations,
          named.queryAnalysis?.inferredSourceLocations,
        );
        assert.deepStrictEqual(
          viaMcp.results.map((row) => row.entity.id),
          named.results.map((row) => row.entity.id),
        );

        const passed = await mcpSearch(sandbox, {
          query,
          sourceLocations: [{ path: "src/anchored.ts" }],
        });
        assert.strictEqual(
          passed.queryAnalysis?.inferredSourceLocations,
          undefined,
        );
        assert.deepStrictEqual(
          passed.results.map((row) => row.entity.id),
          named.results.map((row) => row.entity.id),
        );
      },
    );
  });
}
