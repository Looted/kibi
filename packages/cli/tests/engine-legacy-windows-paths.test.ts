import { afterEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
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

const platform = process.platform;
const runtimeDir = process.env.KIBI_RUNTIME_DIR;
let root: string | undefined;

afterEach(() => {
  Object.defineProperty(process, "platform", { value: platform });
  if (runtimeDir === undefined)
    Reflect.deleteProperty(process.env, "KIBI_RUNTIME_DIR");
  else process.env.KIBI_RUNTIME_DIR = runtimeDir;
  if (root) rmSync(root, { recursive: true, force: true });
  root = undefined;
});

/** A Windows client whose sidecar files land in a temporary folder. */
function windowsClient() {
  root = mkdtempSync(path.join(tmpdir(), "kibi-legacy-sidecar-"));
  process.env.KIBI_RUNTIME_DIR = path.join(root, "runtime");
  mkdirSync(process.env.KIBI_RUNTIME_DIR, { mode: 0o700 });
  Object.defineProperty(process, "platform", { value: "win32" });
  const client = new EngineClient({ workspaceRoot: root, branch: "main" });
  const waitForDrain = () =>
    (
      client as unknown as {
        waitForDrainOrCleanStalePid(options: object): Promise<boolean>;
      }
    ).waitForDrainOrCleanStalePid({ holdsPublicationLease: false });
  return { workspace: root, waitForDrain };
}

describe("Windows sidecar files of the previous release", () => {
  test("are named by a hash of the workspace and branch, on Windows only", () => {
    const { workspace } = windowsClient();
    const key = createHash("sha256")
      .update(`${path.resolve(workspace)}\0main`)
      .digest("hex");
    expect(
      legacyWindowsSidecarPath(runtimeDirectory, workspace, "main", ".pid"),
    ).toBe(path.join(String(process.env.KIBI_RUNTIME_DIR), `kibi-${key}.pid`));
    expect(
      legacyWindowsSidecarPath(
        runtimeDirectory,
        workspace,
        "main",
        ".start.lock",
        "linux",
      ),
    ).toBe("");
  });

  test("are waited for like the current pid file", async () => {
    const { workspace, waitForDrain } = windowsClient();
    const legacy =
      legacyWindowsSidecarPath(runtimeDirectory, workspace, "main", ".pid") ??
      "";
    expect(legacy).not.toBe(enginePidPath(workspace, "main"));
    // A live "old daemon" that removes its pid file once it has saved.
    writeFileSync(legacy, `${process.pid}\n`);
    let saved = false;
    setTimeout(() => {
      saved = true;
      rmSync(legacy);
    }, 100);
    expect(await waitForDrain()).toBe(true);
    expect(saved).toBe(true);
  });

  test("are removed when their process is gone", async () => {
    const { workspace, waitForDrain } = windowsClient();
    const legacy =
      legacyWindowsSidecarPath(runtimeDirectory, workspace, "main", ".pid") ??
      "";
    writeFileSync(legacy, "999999999\n");
    expect(await waitForDrain()).toBe(false);
    expect(existsSync(legacy)).toBe(false);
  });
});
