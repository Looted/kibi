// executable_for TEST-search-rerank-download
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  setSystemTime,
  spyOn,
  test,
} from "bun:test";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import {
  existsSync,
  mkdirSync,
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
  breakStale,
  downloadModel,
  isLocked,
  isModelPresent,
  modelDirectory,
  recentFailure,
  refreshLock,
} from "../src/store.js";
import { isolateHome } from "./isolate-home.js";

isolateHome();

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
    // Nor under a name the file system refuses.
    expect(acquireLock(path.join(directory, "x".repeat(300)))).toBe(false);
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

describe("the lock under contention", () => {
  const stale = () => new Date(Date.now() - LOCK_STALE_MS - 1000);
  const age = (file: string) => utimesSync(file, stale(), stale());
  const race = async (lock: string) => {
    const at = String(Date.now() + 1000);
    const racers = Array.from({ length: 12 }, () =>
      Bun.spawn(
        [
          process.execPath,
          path.join(import.meta.dir, "lock-racer.ts"),
          lock,
          at,
        ],
        { stdout: "pipe" },
      ),
    );
    const said = await Promise.all(
      racers.map((racer) => new Response(racer.stdout).text()),
    );
    return said.filter((word) => word === "held").length;
  };

  test("has one holder when many processes find it stale or free", async () => {
    const lock = path.join(directory, DOWNLOAD_LOCK);
    for (let round = 0; round < 6; round += 1) {
      writeFileSync(lock, "1");
      age(lock);
      expect(await race(lock)).toBe(1);
    }
    rmSync(lock);
    expect(await race(lock)).toBe(1);
  }, 120_000);

  test("waits for a breaker at work and clears one that died", () => {
    const lock = path.join(directory, DOWNLOAD_LOCK);
    writeFileSync(lock, "1");
    age(lock);
    mkdirSync(`${lock}.break`);
    expect(acquireLock(lock)).toBe(false);
    expect(existsSync(`${lock}.break`)).toBe(true);
    age(`${lock}.break`);
    expect(acquireLock(lock)).toBe(false);
    expect(existsSync(`${lock}.break`)).toBe(false);
    expect(acquireLock(lock)).toBe(true);
    expect(existsSync(`${lock}.break`)).toBe(false);
  });

  test("takes a free lock at once, whatever a breaker left", () => {
    const lock = path.join(directory, DOWNLOAD_LOCK);
    mkdirSync(`${lock}.break`);
    expect(acquireLock(lock)).toBe(true);
    expect(existsSync(`${lock}.break`)).toBe(true);
  });

  test("takes a lock its holder released just before the break", () => {
    const lock = path.join(directory, DOWNLOAD_LOCK);
    expect(breakStale(lock, Date.now())).toBe(true);
    expect(readFileSync(lock, "utf8")).toBe(String(process.pid));
  });

  test("reports a lock it cannot write, and keeps its breaker private", () => {
    const lock = path.join(directory, DOWNLOAD_LOCK);
    let mode = 0;
    const write = spyOn(fs, "writeFileSync").mockImplementation(() => {
      mode = statSync(`${lock}.break`).mode & 0o777;
      throw Object.assign(new Error("disk full"), { code: "ENOSPC" });
    });
    try {
      expect(() => breakStale(lock, Date.now())).toThrow("disk full");
    } finally {
      write.mockRestore();
    }
    expect(mode).toBe(0o700);
    expect(existsSync(`${lock}.break`)).toBe(false);
  });

  test("removes a part that is exactly as old as a lock may live", async () => {
    const now = 5_000_000_000;
    const part = path.join(directory, "model.onnx.9.part");
    writeFileSync(part, "x");
    utimesSync(
      part,
      new Date(now - LOCK_STALE_MS),
      new Date(now - LOCK_STALE_MS),
    );
    setSystemTime(new Date(now));
    try {
      await downloadModel(directory, { fetch: serve().fetcher, files: FILES });
    } finally {
      setSystemTime();
    }
    expect(existsSync(part)).toBe(false);
  });

  test("goes on when another cleanup removed a part first", async () => {
    const parts = ["a.part", "b.part"].map((name) =>
      path.join(directory, name),
    );
    for (const part of parts) {
      writeFileSync(part, "x");
      age(part);
    }
    const remove = fs.rmSync;
    const raced = spyOn(fs, "rmSync").mockImplementation((target, options) => {
      if (parts.includes(String(target))) remove(target, { force: true });
      remove(target, options);
    });
    try {
      await downloadModel(directory, { fetch: serve().fetcher, files: FILES });
    } finally {
      raced.mockRestore();
    }
    expect(parts.filter((part) => existsSync(part))).toEqual([]);
  });

  test("looks at the lock again once it may break it", () => {
    const lock = path.join(directory, DOWNLOAD_LOCK);
    writeFileSync(lock, "1");
    // Another process replaced the stale lock just before this one broke it.
    expect(breakStale(lock, Date.now())).toBe(false);
    expect(readFileSync(lock, "utf8")).toBe("1");
    expect(existsSync(`${lock}.break`)).toBe(false);
  });

  test("is kept fresh by a download that is still receiving", async () => {
    const lock = path.join(directory, DOWNLOAD_LOCK);
    const seen: boolean[] = [];
    const chunks = ["wei", "ghts"];
    const body = new ReadableStream(
      {
        pull(controller) {
          seen.push(isLocked(lock));
          const next = chunks.shift();
          age(lock);
          if (next === undefined) controller.close();
          else controller.enqueue(new TextEncoder().encode(next));
        },
      },
      { highWaterMark: 0 },
    );
    const { fetcher } = serve({ "onnx/model.onnx": new Response(body) });
    expect(
      await downloadModel(directory, {
        fetch: fetcher,
        files: FILES,
        prepare: async (_, alive) => {
          age(lock);
          alive();
          seen.push(isLocked(lock));
        },
      }),
    ).toBe(true);
    expect(seen.length).toBeGreaterThanOrEqual(3);
    expect(seen).not.toContain(false);
    refreshLock(lock);
    expect(existsSync(lock)).toBe(false);
  });

  test("leaves no part file when a body breaks off", async () => {
    let sent = false;
    const body = new ReadableStream({
      pull(controller) {
        if (sent) controller.error(new Error("connection reset"));
        else controller.enqueue(new TextEncoder().encode("wei"));
        sent = true;
      },
    });
    const { fetcher } = serve({ "onnx/model.onnx": new Response(body) });
    expect(
      await downloadModel(directory, { fetch: fetcher, files: FILES }),
    ).toBe(false);
    expect(recentFailure(directory)).toContain("connection reset");
    expect(readdirSync(path.join(directory, "onnx"))).toEqual([]);
  });

  test("removes the parts a killed download left, and no live one", async () => {
    const onnx = path.join(directory, "onnx");
    const tree = path.join(directory, "runtime.9.part");
    const busy = path.join(directory, "runtime.8.part");
    for (const folder of [onnx, tree, busy]) mkdirSync(folder);
    const old = path.join(onnx, "model.onnx.9.part");
    const live = path.join(onnx, "model.onnx.8.part");
    for (const file of [old, live, path.join(tree, "a"), path.join(busy, "a")])
      writeFileSync(file, "x");
    for (const file of [old, path.join(tree, "a"), tree, busy]) age(file);
    const { fetcher } = serve();
    const elsewhere = path.join(
      directory,
      "..",
      `${path.basename(directory)}-rt`,
    );
    mkdirSync(path.join(elsewhere, "r.1.part"), { recursive: true });
    age(path.join(elsewhere, "r.1.part"));
    await downloadModel(directory, {
      fetch: fetcher,
      files: FILES,
      leftovers: [elsewhere, path.join(directory, "none")],
    });
    expect(readdirSync(elsewhere)).toEqual([]);
    rmSync(elsewhere, { recursive: true });
    expect(existsSync(old)).toBe(false);
    expect(existsSync(live)).toBe(true);
    expect(existsSync(tree)).toBe(false);
    // Something in it was written not long ago.
    expect(existsSync(busy)).toBe(true);
  });
});
