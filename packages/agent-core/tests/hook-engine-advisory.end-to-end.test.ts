import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  type HookDecision,
  type HookEngine,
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

const sandbox = createSandbox();
afterEach(() => sandbox.cleanup());

function engineFor(root: string, stateBaseDir: string): HookEngine {
  return createHookEngine({
    cwd: root,
    sessionId: "advisory",
    stateBaseDir,
    env: {},
  });
}

const kbEdits = [
  { toolName: "Write", filePath: ".kb/requirements/REQ-new.md" },
  { toolName: "Edit", filePath: ".kb/manifest.json" },
  {
    toolName: "apply_patch",
    patchText: "*** Begin Patch\n*** Delete File: .kb/manifest.json\n",
  },
  {
    toolName: "Bash",
    toolInput: { command: "sed -i 's/{/[/' .kb/manifest.json" },
  },
  {
    toolName: "Bash",
    toolInput: { command: "echo x > .kb/requirements/NEW.md" },
  },
];

/** Every event a host can send, `.kb/` edits included. */
function everyEvent(engine: HookEngine): HookDecision[] {
  return [
    engine.onSessionStart(),
    engine.onRead({ filePath: "src/a.ts" }),
    engine.onRead({ filePath: ".kb/manifest.json" }),
    ...kbEdits.map((event) => engine.onPreToolUse(event)),
    ...kbEdits.map((event) => engine.onPostToolUse(event)),
    engine.onPostToolUse({ toolName: "Edit", filePath: "src/a.ts" }),
    engine.onPostToolUse({
      toolName: "mcp__kibi__kb_check",
      toolInput: { changed: true },
    }),
    engine.onStop(),
    engine.onStop({ stopHookActive: true }),
  ];
}

function expectAdvisoryAllows(decisions: HookDecision[]): void {
  for (const decision of decisions) {
    expect(decision.action).toBe("allow");
    expect(
      Object.keys(decision).filter(
        (key) => key !== "action" && key !== "advisory",
      ),
    ).toEqual([]);
  }
}

describe("the shared hook engine only advises", () => {
  test("allows every event of a session, a direct .kb/ edit included", () => {
    const root = sandbox.workspace();
    const engine = engineFor(root, sandbox.directory());
    expectAdvisoryAllows(everyEvent(engine));
    for (const event of kbEdits) {
      const decision = engine.onPreToolUse(event);
      expect(decision.action).toBe("allow");
      expect(decision.advisory).toContain("Kibi-managed knowledge");
    }
    // The engine advised; it changed nothing the call was about.
    git(root, "diff", "--exit-code");
  });

  test.each([
    [
      "its state directory is a file",
      (base: string) => write(base, "state", "not a directory"),
    ],
    [
      "its state directory is a symlink",
      (base: string) => {
        const link = path.join(base, "state");
        fs.symlinkSync(sandbox.directory(), link);
        return link;
      },
    ],
  ])("allows every event when %s", (_name, broken) => {
    const root = sandbox.workspace();
    const engine = engineFor(root, broken(sandbox.directory()));
    expectAdvisoryAllows(everyEvent(engine));
    const failed = engine.onPostToolUse({
      toolName: "Edit",
      filePath: "src/a.ts",
    });
    expect(failed.advisory).toContain("this hook could not run");
  });

  test("allows the call when its state stays locked or is corrupted", () => {
    const root = sandbox.workspace();
    const engine = engineFor(root, sandbox.directory());
    engine.onPostToolUse({ toolName: "Edit", filePath: "src/a.ts" });
    write(
      path.dirname(engine.stateStore.lockPath),
      path.basename(engine.stateStore.lockPath),
    );
    const locked = engine.onStop();
    expect(locked.action).toBe("allow");
    expect(locked.advisory).toContain("Timed out");

    fs.rmSync(engine.stateStore.lockPath);
    fs.writeFileSync(engine.stateStore.statePath, "{not json");
    expectAdvisoryAllows(everyEvent(engine));
  }, 30_000);
});
