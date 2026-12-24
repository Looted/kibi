import { afterEach, describe, expect, test } from "bun:test";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  type HookDecision,
  type PostToolUseHookEvent,
  createHookEngine,
} from "@getkibi/agent-core/hook-engine";

/** Temporary directories of one suite, real Git checkouts and Node hosts. */
function createSandbox() {
  const directories: string[] = [];
  const directory = (prefix = "kibi-e2e-"): string => {
    const made = fs.realpathSync(
      fs.mkdtempSync(path.join(os.tmpdir(), prefix)),
    );
    directories.push(made);
    return made;
  };
  return {
    directory,
    /** A Git checkout that has adopted Kibi, with two committed sources. */
    workspace(): string {
      const root = directory("kibi-e2e-ws-");
      write(root, ".kb/manifest.json", "{}\n");
      write(root, "src/a.ts", "export const a = 1;\n");
      write(root, "src/b.ts", "export const b = 1;\n");
      initRepository(root);
      return root;
    },
    cleanup(): void {
      for (const made of directories.splice(0)) {
        fs.rmSync(made, { recursive: true, force: true });
      }
    },
  };
}

function write(root: string, relative: string, text = ""): string {
  const file = path.join(root, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
}

function run(cwd: string, command: string, args: string[]): void {
  const result = spawnSync(command, args, { cwd, encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")}: ${result.stderr}`);
  }
}

function git(cwd: string, ...args: string[]): void {
  run(cwd, "git", [
    "-c",
    "user.name=test",
    "-c",
    "user.email=test@example.invalid",
    "-c",
    "commit.gpgsign=false",
    ...args,
  ]);
}

function initRepository(root: string): void {
  git(root, "init", "--quiet");
  git(root, "add", "-A");
  git(root, "commit", "--quiet", "--allow-empty", "-m", "start");
}

interface NodeResult {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/**
 * Run `body` in its own Node process, the way a host runs a hook. `entry` is a
 * public entry point of the package, imported as `api`; `input` arrives as
 * `input`, and what `body` returns is printed as JSON.
 */
function inNode(
  entry: string,
  body: string,
  input: unknown,
  env: NodeJS.ProcessEnv = process.env,
): Promise<NodeResult> {
  const script = `
    const api = await import(${JSON.stringify(import.meta.resolve(entry))});
    const input = ${JSON.stringify(input)};
    const output = await (async () => { ${body} })();
    process.stdout.write(JSON.stringify(output ?? null));
  `;
  const child = spawn("node", ["--input-type=module", "-e", script], { env });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk) => {
    stdout += chunk;
  });
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });
  return new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

/** The value `inNode` printed; a failed process is a failed test. */
async function fromNode<T>(result: Promise<NodeResult>): Promise<T> {
  const { status, stdout, stderr } = await result;
  if (status !== 0) throw new Error(stderr);
  return JSON.parse(stdout) as T;
}

const sandbox = createSandbox();
afterEach(() => sandbox.cleanup());

/** One session whose every event comes to a fresh engine, as hooks do. */
function session() {
  const root = sandbox.workspace();
  const options = {
    cwd: root,
    sessionId: "stop",
    stateBaseDir: sandbox.directory(),
    env: {},
  };
  const post = (event: PostToolUseHookEvent) =>
    createHookEngine(options).onPostToolUse(event);
  return {
    root,
    options,
    post,
    stop: (stopHookActive = false): HookDecision =>
      createHookEngine(options).onStop({ stopHookActive }),
    edit(file: string): void {
      write(root, file, "export const changed = 2;\n");
      post({ toolName: "Edit", filePath: path.join(root, file) });
    },
    /** Run the command for real, then report it as the shell tool does. */
    shell(command: string): void {
      run(root, "bash", ["-c", command]);
      post({ toolName: "Bash", toolInput: { command }, exitCode: 0 });
    },
    check(toolInput: Record<string, unknown>, exitCode = 0): void {
      post({ toolName: "mcp__kibi__kb_check", toolInput, exitCode });
    },
  };
}

/** The source files a reminder names. */
function named(decision: HookDecision): string[] {
  expect(decision.action).toBe("allow");
  const list = /impact check: (.*?)\. Run/.exec(decision.advisory ?? "");
  return list ? (list[1] as string).split(", ") : [];
}

describe("the stop reminder about unchecked edits", () => {
  test("names each file edited by a tool or in place, one time", () => {
    const { edit, shell, stop } = session();
    edit("src/a.ts");
    shell("sed -i 's/1/2/' src/b.ts");
    // A stop that a stop hook itself continued stays quiet.
    expect(stop(true)).toEqual({ action: "allow" });
    expect(named(stop())).toEqual(["src/a.ts", "src/b.ts"]);
    expect(stop()).toEqual({ action: "allow" });

    shell("echo 'export const c = 1;' > src/c.ts");
    expect(named(stop())).toEqual(["src/c.ts"]);
    expect(stop()).toEqual({ action: "allow" });
  });

  test("names tracked files a shell command removed", () => {
    const { shell, stop } = session();
    shell("rm src/a.ts");
    shell("git rm -q src/b.ts");
    expect(named(stop())).toEqual(["src/a.ts", "src/b.ts"]);
  });

  test("leaves out what a later successful impact check covered", () => {
    const { edit, check, post, stop } = session();
    edit("src/a.ts");
    edit("src/b.ts");
    check({ sourceFiles: ["src/a.ts"] });
    expect(named(stop())).toEqual(["src/b.ts"]);

    edit("src/a.ts");
    post({
      toolName: "Bash",
      commandText: "npx --no-install kibi check --changed src/a.ts",
      exitCode: 0,
    });
    expect(stop()).toEqual({ action: "allow" });

    edit("src/a.ts");
    edit("src/b.ts");
    check({ changed: true });
    expect(stop()).toEqual({ action: "allow" });
  });

  test("still reminds after a check that failed, probed rules or came first", () => {
    const { edit, check, post, stop } = session();
    check({ changed: true });
    edit("src/a.ts");
    check({ changed: true }, 1);
    check({ rules: ["no-cycles"] });
    post({
      toolName: "Bash",
      commandText: "kibi check --changed",
      exitCode: 1,
    });
    post({
      toolName: "Bash",
      commandText: "kibi check --rules no-cycles",
      exitCode: 0,
    });
    post({ toolName: "Bash", commandText: "echo kibi check", exitCode: 0 });
    expect(named(stop())).toEqual(["src/a.ts"]);
  });

  test("reminds one time when two stop hooks run at once", async () => {
    const { edit, options } = session();
    edit("src/a.ts");
    const stops = await Promise.all(
      [1, 2].map(() =>
        fromNode<HookDecision>(
          inNode(
            "@getkibi/agent-core/hook-engine",
            "return api.createHookEngine(input).onStop();",
            options,
          ),
        ),
      ),
    );
    expect(stops.map(named).sort()).toEqual([[], ["src/a.ts"]]);
  }, 30_000);
});
