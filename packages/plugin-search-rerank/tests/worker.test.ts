// executable_for TEST-search-confidence-bands
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  truncateSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import { MODEL_FILES } from "../src/config.js";
import { QueryTooLongError } from "../src/runtime.js";
import { DOWNLOAD_LOCK } from "../src/store.js";
import { runWorker, scoreNullJob } from "../src/worker.js";
import { installFake } from "./fake-runtime.js";
import { isolateHome } from "./isolate-home.js";

isolateHome();

let directory: string;
beforeEach(() => {
  directory = mkdtempSync(path.join(os.tmpdir(), "rerank-worker-"));
});
afterEach(() => rmSync(directory, { recursive: true, force: true }));

const job = () => {
  const jobFile = path.join(directory, "n.json.job");
  const lock = path.join(directory, "n.json.lock");
  writeFileSync(lock, "1");
  writeFileSync(
    jobFile,
    JSON.stringify({
      modelDirectory: directory,
      output: path.join(directory, "n.json"),
      lock,
      probes: [
        { query: "one", documents: ["a", "bbb"] },
        { query: "none", documents: [] },
      ],
    }),
  );
  return { jobFile, lock };
};

describe("the worker", () => {
  test("keeps the best score of each probe and removes the job", async () => {
    const { jobFile, lock } = job();
    await scoreNullJob(
      jobFile,
      async () => async (_, documents) =>
        documents.map((document) => document.length),
    );
    expect(
      JSON.parse(readFileSync(path.join(directory, "n.json"), "utf8")),
    ).toEqual({ values: [3] });
    expect(existsSync(jobFile)).toBe(false);
    expect(existsSync(lock)).toBe(false);
    expect(statSync(path.join(directory, "n.json")).mode & 0o777).toBe(0o600);
  });

  test("leaves out a probe whose question is too long", async () => {
    const { jobFile } = job();
    const long = JSON.parse(readFileSync(jobFile, "utf8"));
    long.probes = [
      { query: "long", documents: ["a"] },
      { query: "one", documents: ["bb"] },
    ];
    writeFileSync(jobFile, JSON.stringify(long));
    await scoreNullJob(jobFile, async () => async (query, documents) => {
      if (query === "long") throw new QueryTooLongError();
      return documents.map((document) => document.length);
    });
    expect(
      JSON.parse(readFileSync(path.join(directory, "n.json"), "utf8")),
    ).toEqual({ values: [2] });
  });

  test("fails the job when a probe cannot be scored", async () => {
    const { jobFile } = job();
    await expect(
      scoreNullJob(jobFile, async () => async () => {
        throw new Error("broken model");
      }),
    ).rejects.toThrow("broken model");
    expect(
      JSON.parse(readFileSync(path.join(directory, "n.json"), "utf8")).reason,
    ).toBe("Error: broken model");
  });

  test("does not mind a lock that is already gone", async () => {
    const { jobFile, lock } = job();
    rmSync(lock);
    await scoreNullJob(jobFile, async () => async () => [1]);
    expect(existsSync(path.join(directory, "n.json"))).toBe(true);
  });

  test("releases the lock when scoring fails", async () => {
    const { jobFile, lock } = job();
    await expect(
      scoreNullJob(jobFile, async () => {
        throw new Error("no runtime");
      }),
    ).rejects.toThrow("no runtime");
    expect(existsSync(lock)).toBe(false);
    const record = JSON.parse(
      readFileSync(path.join(directory, "n.json"), "utf8"),
    );
    expect(record.reason).toBe("Error: no runtime");
    expect(record.failedAt).toBeGreaterThan(Date.now() - 60_000);
  });

  test("records that no probe found a candidate", async () => {
    const { jobFile } = job();
    const empty = JSON.parse(readFileSync(jobFile, "utf8"));
    empty.probes = [{ query: "none", documents: [] }];
    writeFileSync(jobFile, JSON.stringify(empty));
    await scoreNullJob(jobFile, async () => async () => [1]);
    expect(
      JSON.parse(readFileSync(path.join(directory, "n.json"), "utf8")),
    ).toEqual({ values: [] });
  });

  test("keeps the job's lock fresh while it scores", async () => {
    const { jobFile, lock } = job();
    utimesSync(lock, new Date(1000), new Date(1000));
    let age = Number.POSITIVE_INFINITY;
    await scoreNullJob(jobFile, async () => async (_, documents) => {
      age = Date.now() - statSync(lock).mtimeMs;
      return documents.map(() => 1);
    });
    expect(age).toBeLessThan(60_000);
  });

  test("runs the named command and ignores another", async () => {
    // With another holder of the lock the download command does nothing.
    writeFileSync(path.join(directory, DOWNLOAD_LOCK), "1");
    await runWorker(["download", directory]);
    expect(
      existsSync(
        path.join(
          directory,
          (MODEL_FILES[0] as (typeof MODEL_FILES)[number]).path,
        ),
      ),
    ).toBe(false);
    await runWorker(["nothing"]);
    await expect(runWorker(["nulls", "/no/such.job"])).rejects.toThrow();
  });

  /** A cache that already holds every model file, with a failure recorded. */
  const completeCache = (models = directory) => {
    for (const file of MODEL_FILES) {
      const target = path.join(models, file.path);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, "");
      truncateSync(target, file.size);
    }
    const failure = path.join(models, "download-failed.json");
    writeFileSync(failure, "{}");
    return failure;
  };

  const installed = () => {
    const runtime = path.join(directory, "runtime");
    installFake(runtime);
    return runtime;
  };

  test("runs the download command", async () => {
    const failure = completeCache();
    const dead = path.join(directory, "runtime.1.part");
    mkdirSync(dead);
    utimesSync(dead, new Date(1), new Date(1));
    await runWorker(["download", directory, installed()]);
    expect(existsSync(failure)).toBe(false);
    expect(existsSync(dead)).toBe(false);
  });

  test("clears what a killed installer left beside the runtime", async () => {
    // As in the user's cache, the runtimes are not under the model directory.
    const models = path.join(directory, "models");
    const runtimes = path.join(directory, "runtimes");
    completeCache(models);
    const runtime = path.join(runtimes, "runtime");
    installFake(runtime);
    const dead = path.join(runtimes, "runtime.1.part");
    mkdirSync(dead);
    utimesSync(dead, new Date(1), new Date(1));
    await runWorker(["download", models, runtime]);
    expect(existsSync(dead)).toBe(false);
  });

  test("fetches the runtime into the directory it is given", async () => {
    const failure = completeCache();
    const asked: string[] = [];
    const before = globalThis.fetch;
    globalThis.fetch = (async (url: string) => {
      asked.push(url);
      return new Response("no", { status: 503 });
    }) as unknown as typeof fetch;
    try {
      await runWorker(["download", directory, path.join(directory, "runtime")]);
    } finally {
      globalThis.fetch = before;
    }
    expect(asked).toEqual([
      "https://registry.npmjs.org/onnxruntime-node/-/onnxruntime-node-1.31.1.tgz",
    ]);
    expect(readFileSync(failure, "utf8")).toContain("onnxruntime-node: HTTP");
  });

  test("runs as a process of its own", () => {
    const failure = completeCache();
    const run = Bun.spawnSync([
      process.execPath,
      path.join(import.meta.dir, "../src/worker.ts"),
      "download",
      directory,
      installed(),
    ]);
    expect(run.exitCode).toBe(0);
    expect(existsSync(failure)).toBe(false);
  });
});
