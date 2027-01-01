// executable_for TEST-kibi-engine-scoring
import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  truncateSync,
  writeFileSync,
} from "node:fs";
import * as net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

import {
  MODEL_FILES,
  RUNTIME_BINARIES,
  binaryPath,
  modelDirectory,
  runtimeDirectory,
  runtimeEntry,
} from "@getkibi/plugin-search-rerank";
import { PARAMS } from "../../plugin-search-rerank/tests/params.js";
import {
  EngineClient,
  type EngineScoring,
  engineSocketPath,
  runEngineDaemon,
  scoreThroughEngine,
} from "../src/engine.js";
import { CapabilityRegistry } from "../src/plugins/registry.js";
import { ensureBranchStoreManifest } from "../src/utils/branch-store-locator.js";

const BRANCH = "main";
const roots: string[] = [];
const workspace = (): string => {
  const root = mkdtempSync(path.join(tmpdir(), "kibi-engine-score-"));
  execFileSync("git", ["init", "-q", "-b", BRANCH], { cwd: root });
  roots.push(root);
  return root;
};
const appear = async (socketPath: string) => {
  const deadline = Date.now() + 30_000;
  while (!existsSync(socketPath) && Date.now() < deadline)
    await new Promise((resolve) => setTimeout(resolve, 25));
};

// The workspaces here are on their own branch. A KIBI_BRANCH set around the
// run, as the proof job sets one, would send every asker to another engine.
const inheritedBranch = process.env.KIBI_BRANCH;
beforeAll(() => {
  Reflect.deleteProperty(process.env, "KIBI_BRANCH");
});
afterAll(() => {
  if (inheritedBranch !== undefined) process.env.KIBI_BRANCH = inheritedBranch;
});

const signals = {
  term: process.listeners("SIGTERM").slice(),
  int: process.listeners("SIGINT").slice(),
};
const exit = spyOn(process, "exit").mockImplementation((() => {
  return undefined as never;
}) as typeof process.exit);

let root: string;
let daemon: Promise<void>;
let closed = 0;
let held: () => void = () => {};

beforeAll(async () => {
  root = workspace();
  ensureBranchStoreManifest(root, BRANCH);
  const scoring: EngineScoring = Object.assign(
    async (request: unknown) => {
      if (request === "hang")
        await new Promise<void>((resolve) => {
          held = resolve;
        });
      const { documents } = request as { documents?: string[] };
      if (documents)
        return { scores: documents.map((text) => (text === "b" ? 5 : -5)) };
      return { echoed: request };
    },
    {
      close: () => {
        closed += 1;
      },
    },
  );
  daemon = runEngineDaemon({
    workspaceRoot: root,
    branch: BRANCH,
    socketPath: engineSocketPath(root, BRANCH),
    scoring: async () => scoring,
  });
  await appear(engineSocketPath(root, BRANCH));
}, 60_000);

afterAll(async () => {
  const client = new EngineClient({ workspaceRoot: root, branch: BRANCH });
  await client.stop();
  await daemon;
  // The scoring service ends with the daemon.
  expect(closed).toBe(1);
  await new Promise((resolve) => setTimeout(resolve, 150));
  exit.mockRestore();
  process.removeAllListeners("SIGTERM");
  process.removeAllListeners("SIGINT");
  for (const listener of signals.term)
    process.on("SIGTERM", listener as () => void);
  for (const listener of signals.int)
    process.on("SIGINT", listener as () => void);
  for (const directory of roots)
    rmSync(directory, { recursive: true, force: true });
}, 60_000);

describe("scoring through the engine daemon", () => {
  test("answers a batch, and its other requests while one is scored", async () => {
    expect(await scoreThroughEngine(root, "a")).toEqual({ echoed: "a" });
    let scored = false;
    const batch = scoreThroughEngine(root, "hang").then(() => {
      scored = true;
    });
    const client = new EngineClient({ workspaceRoot: root, branch: BRANCH });
    await client.query("true");
    expect(scored).toBe(false);
    held();
    await batch;
  }, 60_000);

  test("refuses a client of other packages, workspaces or protocols", async () => {
    const ask = (request: Record<string, unknown>) =>
      new Promise<{ ok: boolean; error: string }>((resolve) => {
        const socket = net.createConnection(engineSocketPath(root, BRANCH));
        socket.once("data", (chunk: Buffer) => {
          socket.destroy();
          resolve(JSON.parse(chunk.subarray(4).toString()));
        });
        const payload = Buffer.from(
          JSON.stringify({
            id: 1,
            method: "score",
            protocolVersion: 1,
            workspaceRoot: root,
            branch: BRANCH,
            score: "a",
            ...request,
          }),
        );
        const header = Buffer.alloc(4);
        header.writeUInt32BE(payload.length, 0);
        socket.write(Buffer.concat([header, payload]));
      });
    for (const [request, error] of [
      [{ packageVersions: "cli=0.0.0" }, "package-version mismatch"],
      [{ protocolVersion: 99 }, "protocol mismatch"],
      [{ branch: "other" }, "identity mismatch"],
    ] as const) {
      const answer = await ask(request);
      expect(answer.ok).toBe(false);
      expect(answer.error).toContain(error);
    }
  }, 30_000);

  test("is what the bundled reranker of a workspace's registry asks first", async () => {
    const cache = workspace();
    const env = { XDG_CACHE_HOME: cache, KIBI_SEARCH_RERANK: "1" };
    const before = { ...process.env };
    Object.assign(process.env, env);
    // Files of the pinned sizes: the plugin finds them, only the engine reads.
    const sized = (file: string, size: number) => {
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, "");
      truncateSync(file, size);
    };
    for (const file of MODEL_FILES)
      sized(path.join(modelDirectory(env), file.path), file.size);
    const runtime = runtimeDirectory(env);
    for (const [name, size] of Object.entries(
      RUNTIME_BINARIES[`${process.platform}-${process.arch}`] ?? {},
    ))
      sized(
        path.join(
          runtime,
          "node_modules/onnxruntime-node",
          binaryPath(`${process.platform}-${process.arch}`, name),
        ),
        size,
      );
    sized(runtimeEntry(runtime), 1);
    try {
      const resolved = await new CapabilityRegistry({
        workspaceRoot: root,
      }).resolveSearchRerank();
      const answer = await resolved.replace?.capability.rerank({
        query: "q",
        candidates: ["a", "b"].map((id) => ({
          id,
          text: id,
          score: 0.03,
          coverage: 0.1,
          scope: "in" as const,
          nearFile: false,
          superseded: false,
        })),
        corpusFingerprint: "kb",
        workspaceRoot: root,
        requirements: () => [],
      });
      // The engine's scores put the second card first; no process here could.
      expect(answer).toMatchObject({ state: "reranked", order: ["b", "a"] });
    } finally {
      for (const name of Object.keys(env))
        if (before[name] === undefined)
          Reflect.deleteProperty(process.env, name);
        else process.env[name] = before[name];
    }
  }, 30_000);
});

describe("an engine with the bundled scoring service", () => {
  test("answers only a scorer of its own identity", async () => {
    const own = workspace();
    ensureBranchStoreManifest(own, BRANCH);
    const socketPath = engineSocketPath(own, BRANCH);
    const running = runEngineDaemon({
      workspaceRoot: own,
      branch: BRANCH,
      socketPath,
    });
    await appear(socketPath);
    await expect(
      scoreThroughEngine(own, { identity: "0.0.0/old" }, 20_000),
    ).rejects.toThrow("another build");
    await new EngineClient({ workspaceRoot: own, branch: BRANCH }).stop();
    await running;
  }, 90_000);
});
