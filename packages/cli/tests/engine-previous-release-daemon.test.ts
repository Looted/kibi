import { afterEach, describe, expect, test } from "bun:test";
import { spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { legacyWindowsSidecarPath } from "../src/engine-legacy-sidecar.js";
import {
  EngineClient,
  enginePidPath,
  runtimeDirectory,
} from "../src/engine.js";

// The upgrade only happens on Windows. Only the platform name is stubbed: the
// client, the files it reads and the process the old pid file names are real.
const platform = process.platform;
const runtimeDir = process.env.KIBI_RUNTIME_DIR;
const cleanups: Array<() => void> = [];

afterEach(() => {
  Object.defineProperty(process, "platform", { value: platform });
  if (runtimeDir === undefined)
    Reflect.deleteProperty(process.env, "KIBI_RUNTIME_DIR");
  else process.env.KIBI_RUNTIME_DIR = runtimeDir;
  for (const cleanup of cleanups.splice(0)) cleanup();
});

describe("upgrading while the previous release's daemon still runs", () => {
  test("starting the engine does not put a second writer beside it", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "kibi-previous-daemon-"));
    cleanups.push(() => rmSync(root, { recursive: true, force: true }));
    process.env.KIBI_RUNTIME_DIR = path.join(root, "runtime");
    mkdirSync(process.env.KIBI_RUNTIME_DIR, { mode: 0o700 });
    const oldDaemon = spawn(process.execPath, [
      "-e",
      "setInterval(() => {}, 1000)",
    ]);
    cleanups.push(() => oldDaemon.kill());
    Object.defineProperty(process, "platform", { value: "win32" });
    const pidFile = legacyWindowsSidecarPath(
      runtimeDirectory,
      root,
      "main",
      ".pid",
    );
    writeFileSync(pidFile, `${oldDaemon.pid}\n`);

    const client = new EngineClient({
      workspaceRoot: root,
      branch: "main",
      timeout: 500,
    });
    await expect(client.start()).rejects.toThrow("is still draining");

    expect(existsSync(pidFile)).toBe(true);
    expect(existsSync(enginePidPath(root, "main"))).toBe(false);
    expect(client.isRunning()).toBe(false);
  });
});
