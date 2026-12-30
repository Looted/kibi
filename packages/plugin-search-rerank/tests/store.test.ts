// executable_for TEST-search-rerank-download
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import { MODEL_FILES, type ModelFile, modelFileUrl } from "../src/config.js";
import {
  DOWNLOAD_LOCK,
  FAILURE_RETRY_MS,
  LOCK_STALE_MS,
  acquireLock,
  downloadModel,
  isLocked,
  isModelPresent,
  modelDirectory,
  recentFailure,
} from "../src/store.js";

const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const file = (name: string, body: string): ModelFile => ({
  path: name,
  size: body.length,
  sha256: sha(body),
});
const FILES = [
  file("onnx/model.onnx", "weights"),
  file("tokenizer.json", "{}"),
];
const bodies: Record<string, string> = {
  "onnx/model.onnx": "weights",
  "tokenizer.json": "{}",
};
const serve = (override: Record<string, Response> = {}) => {
  const asked: string[] = [];
  const fetcher = (async (url: string) => {
    asked.push(url);
    const name = Object.keys(bodies).find((key) => url.endsWith(key)) as string;
    return override[name] ?? new Response(bodies[name]);
  }) as unknown as typeof fetch;
  return { asked, fetcher };
};

let directory: string;
beforeEach(() => {
  directory = mkdtempSync(path.join(os.tmpdir(), "rerank-store-"));
});
afterEach(() => rmSync(directory, { recursive: true, force: true }));

describe("the model cache", () => {
  test("lives under the user cache, pinned to the revision", () => {
    expect(modelDirectory({ XDG_CACHE_HOME: "/c" })).toBe(
      "/c/kibi/models/mxbai-rerank-xsmall-v1-b5c6e9da73ab",
    );
    expect(modelDirectory({})).toStartWith(path.join(os.homedir(), ".cache"));
  });

  test("pins every file to one revision and a digest", () => {
    for (const entry of MODEL_FILES) {
      expect(modelFileUrl(entry)).toContain(
        "/resolve/b5c6e9da73abc3711f593f705371cdbe9e0fe422/",
      );
      expect(entry.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
    expect(isModelPresent(directory)).toBe(false);
  });

  test("downloads the missing files and verifies them", async () => {
    const { asked, fetcher } = serve();
    expect(
      await downloadModel(directory, { fetch: fetcher, files: FILES }),
    ).toBe(true);
    expect(isModelPresent(directory, FILES)).toBe(true);
    expect(asked).toHaveLength(2);
    expect(existsSync(path.join(directory, DOWNLOAD_LOCK))).toBe(false);
    await downloadModel(directory, { fetch: fetcher, files: FILES });
    expect(asked).toHaveLength(2);
  });

  for (const [name, response] of [
    ["a wrong digest", new Response("weighty")],
    ["a body past the pinned size", new Response("weights and more")],
    ["a short body", new Response("w")],
    ["an HTTP failure", new Response("no", { status: 503 })],
    ["no body", new Response(null)],
  ] as const) {
    test(`keeps nothing from ${name} and records the failure`, async () => {
      const { fetcher } = serve({ "onnx/model.onnx": response });
      expect(
        await downloadModel(directory, { fetch: fetcher, files: FILES }),
      ).toBe(false);
      expect(isModelPresent(directory, FILES)).toBe(false);
      expect(readdirSync(path.join(directory, "onnx"))).toEqual([]);
      expect(recentFailure(directory)).toContain("model.onnx");
      expect(
        recentFailure(directory, Date.now() + FAILURE_RETRY_MS + 1000),
      ).toBeUndefined();
    });
  }

  test("starts no second download while one holds the lock", async () => {
    const lock = path.join(directory, DOWNLOAD_LOCK);
    expect(acquireLock(lock)).toBe(true);
    expect(isLocked(lock)).toBe(true);
    expect(acquireLock(lock)).toBe(false);
    expect(await downloadModel(directory)).toBe(false);
    const { asked, fetcher } = serve();
    expect(
      await downloadModel(directory, { fetch: fetcher, files: FILES }),
    ).toBe(false);
    expect(asked).toEqual([]);
    const old = new Date(Date.now() - LOCK_STALE_MS - 1000);
    utimesSync(lock, old, old);
    expect(isLocked(lock)).toBe(false);
    expect(acquireLock(lock)).toBe(true);
    expect(readFileSync(lock, "utf8")).toBe(String(process.pid));
  });

  test("prepares first, and records a preparation that fails", async () => {
    const { asked, fetcher } = serve();
    const seen: unknown[] = [];
    expect(
      await downloadModel(directory, {
        fetch: fetcher,
        files: FILES,
        prepare: async (given) => {
          seen.push(given, asked.length);
          throw new Error("no runtime");
        },
      }),
    ).toBe(false);
    expect(seen).toEqual([fetcher, 0]);
    expect(asked).toEqual([]);
    expect(recentFailure(directory)).toBe("Error: no runtime");
  });

  test("takes no lock where the cache cannot be written", () => {
    const blocker = path.join(directory, "file");
    writeFileSync(blocker, "");
    expect(acquireLock(path.join(blocker, "x.lock"))).toBe(false);
  });
});

describe("the model cache's limits", () => {
  test("pins the lengths of a lock and of a failed download", () => {
    expect(LOCK_STALE_MS).toBe(1_800_000);
    expect(FAILURE_RETRY_MS).toBe(21_600_000);
    expect(MODEL_FILES.map((entry) => [entry.path, entry.sha256])).toEqual([
      [
        "onnx/model_quantized.onnx",
        "15ef19a6de90be7d52b627f2c784107bd806e64826450f41fb75fa4f0179ab30",
      ],
      [
        "tokenizer.json",
        "305674b4d785287feecfb5f73f24aa75e9b57c87c579cfe24fbd207987d4b4c4",
      ],
      [
        "tokenizer_config.json",
        "aafc9f36a056307bf0cbfcbd42fe00d9df89083d23db6114466c8bfaedb09ce5",
      ],
    ]);
  });

  test("ignores a blank cache variable and spaces around a set one", () => {
    expect(modelDirectory({ XDG_CACHE_HOME: "  " })).toStartWith(
      path.join(os.homedir(), ".cache"),
    );
    expect(modelDirectory({ XDG_CACHE_HOME: " /c " })).toStartWith("/c/kibi");
  });

  test("is present only with every file", () => {
    writeFileSync(path.join(directory, "tokenizer.json"), "{}");
    expect(isModelPresent(directory, FILES)).toBe(false);
  });

  test("a lock and a failure end exactly at their length", () => {
    const lock = path.join(directory, DOWNLOAD_LOCK);
    expect(isLocked(lock)).toBe(false);
    expect(acquireLock(lock)).toBe(true);
    expect(statSync(lock).mode & 0o777).toBe(0o600);
    utimesSync(lock, new Date(1000), new Date(1000));
    expect(isLocked(lock, 1000 + LOCK_STALE_MS)).toBe(false);
    expect(isLocked(lock, 999 + LOCK_STALE_MS)).toBe(true);
    writeFileSync(
      path.join(directory, "download-failed.json"),
      JSON.stringify({ at: 1000, reason: "r" }),
    );
    expect(recentFailure(directory, 1000 + FAILURE_RETRY_MS)).toBeUndefined();
    expect(recentFailure(directory, 999 + FAILURE_RETRY_MS)).toBe("r");
  });

  test("keeps a failure record private", async () => {
    const { fetcher } = serve({
      "onnx/model.onnx": new Response("no", { status: 503 }),
    });
    await downloadModel(directory, { fetch: fetcher, files: FILES });
    expect(
      statSync(path.join(directory, "download-failed.json")).mode & 0o777,
    ).toBe(0o600);
  });

  test("stops reading a body past the pinned size and refuses it", async () => {
    const chunks = ["weights", "more", "and more", "and more"];
    let cancelled = false;
    const body = new ReadableStream({
      pull(controller) {
        const next = chunks.shift();
        if (next === undefined) controller.close();
        else controller.enqueue(new TextEncoder().encode(next));
      },
      cancel() {
        cancelled = true;
      },
    });
    const { fetcher } = serve({ "onnx/model.onnx": new Response(body) });
    expect(
      await downloadModel(directory, { fetch: fetcher, files: FILES }),
    ).toBe(false);
    expect(cancelled).toBe(true);
    expect(isModelPresent(directory, FILES)).toBe(false);
  });
});
