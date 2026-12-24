import { afterEach, describe, expect, test } from "bun:test";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  createSessionStateStore,
  defaultStateBaseDir,
} from "@getkibi/agent-core/session-state-store";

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

const ENTRY = "@getkibi/agent-core/session-state-store";
const uid = process.getuid?.() as number;

function store(baseDir: string, workspaceRoot: string) {
  return createSessionStateStore({
    baseDir,
    workspaceRoot,
    sessionId: "private",
  });
}

/**
 * A real directory another user owns: one handed to `nobody` when the suite
 * may do that, else the filesystem root, which is root's.
 */
function directoryOfAnotherUser(): string {
  if (uid !== 0) return "/";
  const foreign = sandbox.directory();
  fs.chownSync(foreign, 65_534, 65_534);
  return foreign;
}

const mode = (target: string): number => fs.lstatSync(target).mode & 0o777;

describe("the shared session state store", () => {
  test("keeps its state in a private temporary directory of the user", async () => {
    const temporary = sandbox.directory();
    const workspace = sandbox.workspace();
    const written = await fromNode<{ base: string; state: string }>(
      inNode(
        ENTRY,
        `const state = api.createSessionStateStore(input);
         state.recordEdit("src/a.ts");
         return { base: api.defaultStateBaseDir(), state: state.statePath };`,
        { workspaceRoot: workspace, sessionId: "private" },
        { ...process.env, TMPDIR: temporary },
      ),
    );
    expect(written.base).toBe(path.join(temporary, `kibi-agent-state-${uid}`));
    expect(written.state.startsWith(`${written.base}${path.sep}`)).toBe(true);
    expect(mode(written.state)).toBe(0o600);
    for (
      let directory = path.dirname(written.state);
      directory !== temporary;
      directory = path.dirname(directory)
    ) {
      expect(mode(directory)).toBe(0o700);
      expect(fs.lstatSync(directory).uid).toBe(uid);
    }
    expect(path.basename(defaultStateBaseDir())).toBe(
      `kibi-agent-state-${uid}`,
    );
  });

  test("keeps every record of hook processes writing at once", async () => {
    const base = sandbox.directory();
    const workspace = sandbox.workspace();
    const writers = [0, 1, 2, 3, 4, 5];
    await Promise.all(
      writers.map((writer) =>
        fromNode(
          inNode(
            ENTRY,
            `const state = api.createSessionStateStore(input.options);
             for (let index = 0; index < 5; index += 1) {
               state.recordEdit("src/" + input.writer + "-" + index + ".ts");
             }`,
            {
              writer,
              options: {
                baseDir: base,
                workspaceRoot: workspace,
                sessionId: "private",
              },
            },
          ),
        ),
      ),
    );
    const edited = store(base, workspace).read().editedFiles;
    expect(new Set(edited).size).toBe(writers.length * 5);
  }, 30_000);

  test.each(["base", "workspace", "sessions"] as const)(
    "refuses a symlinked %s directory",
    (level) => {
      const base = path.join(sandbox.directory(), "state");
      const workspace = sandbox.workspace();
      const state = store(base, workspace);
      state.recordEdit("src/a.ts");
      const target = {
        base,
        workspace: path.dirname(state.sessionsDir),
        sessions: state.sessionsDir,
      }[level];
      const moved = path.join(sandbox.directory(), "moved");
      fs.renameSync(target, moved);
      fs.symlinkSync(moved, target);
      const stored = fs.readdirSync(moved, { recursive: true });

      expect(() => state.read()).toThrow(/not a real directory/);
      expect(() => state.recordEdit("src/b.ts")).toThrow(
        /not a real directory/,
      );
      // Nothing was written through the link.
      expect(fs.readdirSync(moved, { recursive: true })).toEqual(stored);
    },
  );

  test("refuses a state directory another user owns", () => {
    const foreign = directoryOfAnotherUser();
    const state = store(foreign, sandbox.workspace());
    expect(() => state.recordEdit("src/a.ts")).toThrow(/owned by another UID/);
    expect(fs.existsSync(path.dirname(state.sessionsDir))).toBe(false);
  });
});
