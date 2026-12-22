import { afterEach, describe, expect, test } from "bun:test";
import { type ChildProcess, spawn } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  type ConsumerWorkspace,
  KIBI_CLI,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * `kibi engine stop` against every state the engine process can be in: no
 * engine, a dead one that left its socket behind, a slow one, one that is
 * alive but frozen (the kernel accepts the connection, nothing ever answers)
 * and a peer that accepts a connection and never replies. Each must return
 * within a bound with its documented outcome; none may hang.
 */

/** The documented stop wait is 5 s; a stop may spend it twice plus startup. */
const STOP_BOUND_MS = 30_000;

/** What a read may take on a frozen engine before it counts as hung. */
const READ_BOUND_MS = 25_000;

type Run = {
  status: number | null;
  stdout: string;
  stderr: string;
  ms: number;
  hung: boolean;
};

let workspace: ConsumerWorkspace | undefined;
let runtimeDir = "";
const killers: Array<() => void> = [];

afterEach(() => {
  for (const kill of killers.splice(0)) kill();
  workspace?.kibi(["engine", "stop"], { env: engineEnv() });
  workspace?.cleanup();
  workspace = undefined;
  if (runtimeDir) rmSync(runtimeDir, { recursive: true, force: true });
});

function engineEnv(): NodeJS.ProcessEnv {
  return { ...process.env, KIBI_RUNTIME_DIR: runtimeDir };
}

/** Runs the CLI without blocking this process; a run past `limitMs` is killed. */
function runKibi(
  args: readonly string[],
  limitMs = STOP_BOUND_MS * 2,
): Promise<Run> {
  const started = Date.now();
  return new Promise((resolve) => {
    const child = spawn("node", [KIBI_CLI, ...args], {
      cwd: (workspace as ConsumerWorkspace).root,
      env: engineEnv(),
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let hung = false;
    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    const timer = setTimeout(() => {
      hung = true;
      child.kill("SIGKILL");
    }, limitMs);
    child.on("close", (status) => {
      clearTimeout(timer);
      resolve({ status, stdout, stderr, ms: Date.now() - started, hung });
    });
  });
}

function startWorkspace(): void {
  runtimeDir = realpathSync(mkdtempSync(path.join(os.tmpdir(), "kr-")));
  workspace = createConsumerWorkspace("kibi-engine-peer-");
}

/** Starts the engine for the workspace and returns its pid and socket path. */
async function startEngine(): Promise<{ pid: number; socket: string }> {
  const sync = await runKibi(["sync"]);
  expect(sync.status, sync.stdout + sync.stderr).toBe(0);
  const entries = readdirSync(runtimeDir);
  const socket = entries.find((entry) => entry.endsWith(".sock"));
  const pidFile = entries.find((entry) => entry.endsWith(".sock.pid"));
  expect(socket, `no engine socket in ${entries}`).toBeDefined();
  expect(pidFile, `no engine pid file in ${entries}`).toBeDefined();
  const pid = Number.parseInt(
    readFileSync(path.join(runtimeDir, pidFile as string), "utf8"),
    10,
  );
  expect(pid).toBeGreaterThan(1);
  killers.push(() => {
    for (const signal of ["SIGCONT", "SIGKILL"] as const) {
      try {
        process.kill(pid, signal);
      } catch {
        // Already gone.
      }
    }
  });
  return { pid, socket: path.join(runtimeDir, socket as string) };
}

/** Whether the process runs: a zombie nobody has reaped yet is gone. */
const alive = (pid: number) => {
  if (existsSync("/proc/self/stat")) {
    try {
      const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
      return !stat.slice(stat.lastIndexOf(")") + 2).startsWith("Z");
    } catch {
      return false;
    }
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
};

/** Waits briefly for a process the stop released to finish exiting. */
async function exited(pid: number): Promise<boolean> {
  for (let attempt = 0; attempt < 60 && alive(pid); attempt += 1)
    await new Promise((resolve) => setTimeout(resolve, 50));
  return !alive(pid);
}

const socketFiles = () =>
  readdirSync(runtimeDir).filter((entry) => entry.includes(".sock"));

describe("kibi engine stop at every state of the engine", () => {
  test("no engine: nothing to stop, and nothing is started", async () => {
    startWorkspace();
    const stop = await runKibi(["engine", "stop"]);
    expect(stop.hung).toBe(false);
    expect(stop.status).toBe(0);
    expect(stop.stdout).toContain("No Kibi engine answered");
    expect(socketFiles()).toEqual([]);
  }, 120_000);

  test("a responsive engine is stopped", async () => {
    startWorkspace();
    const { pid } = await startEngine();
    const stop = await runKibi(["engine", "stop"]);
    expect(stop.hung).toBe(false);
    expect(stop.status).toBe(0);
    expect(stop.stdout).toContain("Kibi engine stopped");
    expect(stop.ms).toBeLessThan(STOP_BOUND_MS);
    expect(await exited(pid), `pid ${pid} still runs`).toBe(true);
    expect(socketFiles()).toEqual([]);
  }, 120_000);

  test("a dead engine that left its socket behind is cleaned up", async () => {
    startWorkspace();
    const { pid } = await startEngine();
    process.kill(pid, "SIGKILL");
    const stop = await runKibi(["engine", "stop"]);
    expect(stop.hung).toBe(false);
    expect(stop.status, stop.stdout + stop.stderr).toBe(0);
    expect(stop.ms).toBeLessThan(STOP_BOUND_MS);
    expect(socketFiles()).toEqual([]);
  }, 120_000);

  test("a slow engine (stopped for a moment) is stopped once it answers", async () => {
    startWorkspace();
    const { pid } = await startEngine();
    process.kill(pid, "SIGSTOP");
    const resume = setTimeout(() => {
      try {
        process.kill(pid, "SIGCONT");
      } catch {
        // Already gone.
      }
    }, 2_000);
    try {
      const stop = await runKibi(["engine", "stop"]);
      expect(stop.hung).toBe(false);
      expect(stop.status, stop.stdout + stop.stderr).toBe(0);
      expect(stop.stdout).toContain("Kibi engine stopped");
      expect(stop.ms).toBeLessThan(STOP_BOUND_MS);
      expect(await exited(pid), `pid ${pid} still runs`).toBe(true);
    } finally {
      clearTimeout(resume);
    }
  }, 120_000);

  test("a frozen engine ends in the stop timeout error that names its pid", async () => {
    startWorkspace();
    const { pid } = await startEngine();
    process.kill(pid, "SIGSTOP");
    const stop = await runKibi(["engine", "stop"]);
    expect(stop.hung, "kibi engine stop hung on a frozen engine").toBe(false);
    expect(stop.ms).toBeLessThan(STOP_BOUND_MS);
    expect(stop.status).toBe(1);
    // The CLI names the code before the ENGINE_STOP_TIMEOUT error's message,
    // so a caller can tell a stop timeout from another failure of the same
    // exit status.
    expect(stop.stderr).toStartWith("Error [ENGINE_STOP_TIMEOUT]: ");
    const output = stop.stdout + stop.stderr;
    expect(output).toContain("Kibi engine did not stop within");
    expect(output).toContain(`pid ${pid}`);
    // The frozen engine is untouched: the operator ends it.
    expect(alive(pid)).toBe(true);
  }, 120_000);

  test("a frozen engine does not hang a read command either", async () => {
    startWorkspace();
    const { pid } = await startEngine();
    process.kill(pid, "SIGSTOP");
    const read = await runKibi(["check"], READ_BOUND_MS);
    expect(read.hung, "kibi check hung on a frozen engine").toBe(false);
    expect(read.status).not.toBe(0);
    const output = read.stdout + read.stderr;
    expect(output).toContain("Kibi engine is not responding");
    expect(output).toContain(`pid ${pid}`);
    expect(output).toContain("kibi engine stop");
  }, 120_000);

  test("a peer that accepts the connection and never replies", async () => {
    startWorkspace();
    const { pid, socket } = await startEngine();
    // Replace the engine by a peer on its socket: it accepts and stays silent.
    const stopReal = await runKibi(["engine", "stop"]);
    expect(stopReal.status).toBe(0);
    expect(await exited(pid), `pid ${pid} still runs`).toBe(true);
    const script = path.join(runtimeDir, "silent-peer.mjs");
    writeFileSync(
      script,
      `import net from "node:net";
import { rmSync } from "node:fs";
rmSync(${JSON.stringify(socket)}, { force: true });
const sockets = [];
net.createServer((s) => { sockets.push(s); }).listen(${JSON.stringify(socket)}, () => console.log("ready"));
`,
    );
    const peer: ChildProcess = spawn("node", [script], {
      stdio: ["ignore", "pipe", "inherit"],
    });
    killers.push(() => peer.kill("SIGKILL"));
    await new Promise<void>((resolve, reject) => {
      const onData = () => {
        cleanup();
        resolve();
      };
      const onExit = (code: number | null, signal: NodeJS.Signals | null) => {
        cleanup();
        reject(
          new Error(
            `silent peer exited before ready (code=${String(code)}, signal=${String(signal)})`,
          ),
        );
      };
      const onError = (error: Error) => {
        cleanup();
        reject(error);
      };
      const cleanup = () => {
        peer.stdout?.off("data", onData);
        peer.off("exit", onExit);
        peer.off("error", onError);
      };
      peer.stdout?.once("data", onData);
      peer.once("exit", onExit);
      peer.once("error", onError);
    });
    const stop = await runKibi(["engine", "stop"]);
    expect(stop.hung, "kibi engine stop hung on a silent peer").toBe(false);
    expect(stop.ms).toBeLessThan(STOP_BOUND_MS);
    // A peer that accepted the connection but never answered the stop request
    // is a stop timeout like any other: the command ends with its code on
    // stderr and exit status 1, in bounded time.
    expect(stop.status).toBe(1);
    expect(stop.stderr).toStartWith("Error [ENGINE_STOP_TIMEOUT]: ");
    // The peer has no pid file, so there is no process to name: the stop is
    // not confirmed, and the socket it listens on is named.
    const output = stop.stdout + stop.stderr;
    expect(output).toContain("Could not confirm that the Kibi engine stopped");
    expect(output).toContain(socket);
    expect(output).not.toContain("Kibi engine stopped\n");
  }, 120_000);
});
