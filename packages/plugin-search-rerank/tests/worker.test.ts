import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  truncateSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import { MODEL_FILES } from "../src/config.js";
import { DOWNLOAD_LOCK } from "../src/store.js";
import { runWorker, scoreNullJob } from "../src/worker.js";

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
  const completeCache = () => {
    for (const file of MODEL_FILES) {
      const target = path.join(directory, file.path);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, "");
      truncateSync(target, file.size);
    }
    const failure = path.join(directory, "download-failed.json");
    writeFileSync(failure, "{}");
    return failure;
  };

  test("runs the download command", async () => {
    const failure = completeCache();
    await runWorker(["download", directory]);
    expect(existsSync(failure)).toBe(false);
  });

  test("runs as a process of its own", () => {
    const failure = completeCache();
    const run = Bun.spawnSync([
      process.execPath,
      path.join(import.meta.dir, "../src/worker.ts"),
      "download",
      directory,
    ]);
    expect(run.exitCode).toBe(0);
    expect(existsSync(failure)).toBe(false);
  });
});
