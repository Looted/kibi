import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { isolatedCliSandboxEnv } from "../helpers/isolated-env.js";
import {
  type ParityWorkspace,
  createParityWorkspace,
} from "../parity/helpers.js";

const kibiBin = fileURLToPath(new URL("../../bin/kibi", import.meta.url));

describe("kb_upsert against a source lock another writer holds", () => {
  let workspace: ParityWorkspace;

  beforeAll(async () => {
    workspace = await createParityWorkspace();
  }, 60_000);

  afterAll(async () => {
    await workspace?.cleanup();
  });

  test("a holder owned by another user is waited for, not recovered", async () => {
    const lock = path.join(
      workspace.root,
      ".kb",
      "recovery",
      "source-authoring.lock",
    );
    mkdirSync(lock, { recursive: true });
    writeFileSync(
      path.join(lock, "owner.json"),
      JSON.stringify({ pid: process.pid, token: "other", acquiredAt: 1 }),
    );
    // Signalling another user's process answers EPERM; raise it for the
    // holder so the test does not depend on the user running it.
    const preload = path.join(workspace.root, "eperm-preload.js");
    writeFileSync(
      preload,
      `const kill = process.kill.bind(process);
process.kill = (pid, signal) => {
  if (pid !== ${process.pid}) return kill(pid, signal);
  throw Object.assign(new Error("kill EPERM"), { code: "EPERM" });
};
`,
    );

    const child = Bun.spawn(
      ["bun", "--preload", preload, kibiBin, "upsert", "--input", "-"],
      {
        cwd: workspace.root,
        env: isolatedCliSandboxEnv({ KIBI_WORKSPACE: workspace.root }),
        stdin: new Blob([
          JSON.stringify({
            type: "req",
            id: "REQ-WAITS",
            properties: { title: "Waits for the lock", status: "open" },
          }),
        ]),
        stdout: "pipe",
        stderr: "pipe",
      },
    );
    const [exitCode, stdout, stderr] = await Promise.all([
      child.exited,
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
    ]);
    const output = `${stdout}\n${stderr}`;
    expect(exitCode, output).not.toBe(0);
    expect(output).toContain("SOURCE_MUTATION_LOCK_TIMEOUT");
    expect(output).not.toContain("SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED");
  }, 90_000);

  /**
   * Run a real upsert against a lock another writer holds. `script` runs inside
   * the CLI process and plays the other writer at exact points of its lock
   * reads, so no case depends on timing. It sees the real `read` and `kill`,
   * may replace `onRead` and `onKill`, and calls `release()` to end the hold.
   */
  async function upsertWhileHeld(
    id: string,
    owner: string,
    script: string,
    prepare: (lock: string) => void = () => {},
  ): Promise<{
    exitCode: number;
    output: string;
    events: string[];
    left: string[];
  }> {
    const recovery = path.join(workspace.root, ".kb", "recovery");
    const lock = path.join(recovery, "source-authoring.lock");
    rmSync(lock, { recursive: true, force: true });
    rmSync(`${lock}.reclaim`, { recursive: true, force: true });
    mkdirSync(lock, { recursive: true });
    writeFileSync(path.join(lock, "owner.json"), owner);
    prepare(lock);
    const events = path.join(workspace.root, `${id}.events`);
    const preload = path.join(workspace.root, `${id}.mjs`);
    writeFileSync(
      preload,
      `import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";

const read = fs.readFileSync.bind(fs);
const rename = fs.renameSync.bind(fs);
const kill = process.kill.bind(process);
const note = (event) => fs.appendFileSync(${JSON.stringify(events)}, event + "\\n");
let lock;
let held = true;
function release() {
  held = false;
  fs.rmSync(lock, { recursive: true, force: true });
  note("released");
}
let onRead = (target) => read(target);
let onKill = (pid, signal) => kill(pid, signal);
${script}
fs.readFileSync = (target, ...rest) => {
  if (!held || !String(target).endsWith("source-authoring.lock/owner.json"))
    return read(target, ...rest);
  lock = String(target).slice(0, -"/owner.json".length);
  return onRead(target);
};
fs.renameSync = (from, to) => {
  if (held && String(from).endsWith("source-authoring.lock")) note("moved");
  return rename(from, to);
};
process.kill = (pid, signal) => onKill(pid, signal);
syncBuiltinESMExports();
`,
    );

    const child = Bun.spawn(
      ["node", "--import", preload, kibiBin, "upsert", "--input", "-"],
      {
        cwd: workspace.root,
        env: isolatedCliSandboxEnv({ KIBI_WORKSPACE: workspace.root }),
        stdin: new Blob([
          JSON.stringify({
            type: "req",
            id,
            properties: { title: "Waits for the lock", status: "open" },
          }),
        ]),
        stdout: "pipe",
        stderr: "pipe",
      },
    );
    const [exitCode, stdout, stderr] = await Promise.all([
      child.exited,
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
    ]);
    return {
      left: readdirSync(recovery)
        .filter((entry) => entry.startsWith("source-"))
        .sort(),
      exitCode,
      output: `${stdout}\n${stderr}`,
      events: existsSync(events)
        ? readFileSync(events, "utf8").trim().split("\n")
        : [],
    };
  }

  const live = () =>
    JSON.stringify({ pid: process.pid, token: "other", acquiredAt: 1 });

  test("a half-written owner record is waited for", async () => {
    const result = await upsertWhileHeld(
      "REQ-HALF",
      "",
      `let reads = 0;
onRead = (target) => {
  if (++reads === 40) release();
  return read(target);
};`,
    );
    expect(result.exitCode, result.output).toBe(0);
    expect(result.events).toEqual(["released"]);
    expect(result.left).toEqual([]);
  }, 90_000);

  test("separate brief missing-owner windows are waited for", async () => {
    const result = await upsertWhileHeld(
      "REQ-GAPS",
      live(),
      `let reads = 0;
onRead = (target) => {
  if (++reads === 20) release();
  if (reads % 2 === 1)
    throw Object.assign(new Error("between holders"), { code: "ENOENT" });
  return read(target);
};`,
    );
    expect(result.exitCode, result.output).toBe(0);
    expect(result.events).toEqual(["released"]);
    expect(result.left).toEqual([]);
  }, 90_000);

  test("a holder that released during the pid probe is not reclaimed", async () => {
    const dead = spawnSync("true").pid as number;
    const result = await upsertWhileHeld(
      "REQ-PROBE",
      JSON.stringify({ pid: dead, token: "first", acquiredAt: 1 }),
      `let nextReads = 0;
let probed = false;
onKill = (pid, signal) => {
  if (pid === ${dead} && !probed) {
    probed = true;
    // The first holder is gone and the next writer holds the lock now.
    fs.writeFileSync(lock + "/owner.json", ${JSON.stringify(live())});
  }
  return kill(pid, signal);
};
onRead = (target) => {
  if (probed && ++nextReads === 5) release();
  return read(target);
};`,
    );
    expect(result.exitCode, result.output).toBe(0);
    expect(result.events).toEqual(["released"]);
    expect(result.left).toEqual([]);
  }, 90_000);

  const dead = () =>
    JSON.stringify({
      pid: spawnSync("true").pid as number,
      token: "first",
      acquiredAt: 1,
    });

  test("an owner record published seconds late is waited for", async () => {
    // 250 rereads are more than six seconds of waiting.
    const result = await upsertWhileHeld(
      "REQ-LATE",
      live(),
      `let reads = 0;
onRead = () => {
  if (++reads === 250) release();
  throw Object.assign(new Error("not published"), { code: "ENOENT" });
};`,
    );
    expect(result.exitCode, result.output).toBe(0);
    expect(result.events).toEqual(["released"]);
    expect(result.left).toEqual([]);
  }, 90_000);

  test("a lock that stays ownerless is refused at the deadline", async () => {
    const result = await upsertWhileHeld("REQ-OWNERLESS", "", "");
    expect(result.exitCode, result.output).not.toBe(0);
    expect(result.output).toContain("SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED");
    expect(result.output).toContain("for the whole acquisition window");
    expect(result.left).toEqual(["source-authoring.lock"]);
  }, 90_000);

  test("a dead lock under another writer's claim is not moved", async () => {
    const result = await upsertWhileHeld("REQ-CLAIMED", dead(), "", (lock) =>
      mkdirSync(`${lock}.reclaim`),
    );
    expect(result.exitCode, result.output).not.toBe(0);
    expect(result.output).toContain("SOURCE_MUTATION_LOCK_TIMEOUT");
    expect(result.output).toContain("not yet reclaimed");
    expect(result.events).toEqual([]);
    expect(result.left).toEqual([
      "source-authoring.lock",
      "source-authoring.lock.reclaim",
    ]);
  }, 90_000);

  test("an abandoned claim does not block the reclaim", async () => {
    const result = await upsertWhileHeld(
      "REQ-ABANDONED",
      dead(),
      "",
      (lock) => {
        mkdirSync(`${lock}.reclaim`);
        utimesSync(`${lock}.reclaim`, 1, 1);
      },
    );
    expect(result.exitCode, result.output).toBe(0);
    expect(result.events).toEqual(["moved"]);
    expect(result.left).toEqual([]);
  }, 90_000);

  /** A dead lock under a claim, then `kibi engine janitor --apply`. */
  async function janitorOnClaimedLock(claimedAt: Date): Promise<string[]> {
    const recovery = path.join(workspace.root, ".kb", "recovery");
    const lock = path.join(recovery, "source-authoring.lock");
    const claim = `${lock}.reclaim`;
    rmSync(lock, { recursive: true, force: true });
    rmSync(claim, { recursive: true, force: true });
    mkdirSync(lock, { recursive: true });
    writeFileSync(path.join(lock, "owner.json"), dead());
    mkdirSync(claim);
    utimesSync(claim, claimedAt, claimedAt);
    const child = Bun.spawn(["node", kibiBin, "engine", "janitor", "--apply"], {
      cwd: workspace.root,
      env: isolatedCliSandboxEnv({ KIBI_WORKSPACE: workspace.root }),
      stdout: "pipe",
      stderr: "pipe",
    });
    expect(await child.exited).toBe(0);
    return readdirSync(recovery)
      .filter((entry) => entry.startsWith("source-"))
      .sort();
  }

  test("the janitor keeps a lock whose reclaim is in progress", async () => {
    expect(await janitorOnClaimedLock(new Date())).toEqual([
      "source-authoring.lock",
      "source-authoring.lock.reclaim",
    ]);
  }, 90_000);

  test("the janitor removes an abandoned claim and its dead lock", async () => {
    expect(await janitorOnClaimedLock(new Date(1000))).toEqual([]);
  }, 90_000);
});
