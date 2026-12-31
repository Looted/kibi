import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { commandCreatedPaths, commandEditPaths } from "../src/bash-command.js";
import { createHookEngine } from "../src/hook-engine.js";
import { guardedChangeOfShellCommand } from "../src/level-guard.js";

const dirs: string[] = [];
const directory = () => {
  const dir = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "kibi-shell-kb-")),
  );
  dirs.push(dir);
  return dir;
};
afterEach(() => {
  for (const dir of dirs.splice(0))
    fs.rmSync(dir, { recursive: true, force: true });
});

function write(root: string, relative: string, text = "a\n"): void {
  fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
  fs.writeFileSync(path.join(root, relative), text);
}

function git(root: string, ...args: string[]): void {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr);
}

function repository(): string {
  const root = directory();
  write(root, ".kb/manifest.json", "{}");
  write(
    root,
    ".kb/requirements/REQ-a.md",
    "---\nid: REQ-a\nrequired_evidence: tested\n---\n",
  );
  write(root, "src/a.ts");
  write(root, "src/b.ts");
  git(root, "init", "-q");
  git(root, "add", "-A");
  git(
    root,
    "-c",
    "user.name=t",
    "-c",
    "user.email=t@example.com",
    "commit",
    "-qm",
    "base",
  );
  return root;
}

function session(root: string) {
  const engine = createHookEngine({
    cwd: root,
    sessionId: "kb",
    stateBaseDir: directory(),
    env: {},
  });
  const call = (command: string) => ({
    toolName: "Bash",
    toolInput: { command },
  });
  return {
    warning: (command: string) => engine.onPreToolUse(call(command)).advisory,
    /** A shell call as hosts report it: before, run for real, after. */
    run(command: string) {
      engine.onPreToolUse(call(command));
      spawnSync("bash", ["-c", command], { cwd: root });
      engine.onPostToolUse({ ...call(command), exitCode: 0 });
    },
    unchecked: () => engine.stateStore.getUncheckedEdits(),
    engine,
  };
}

describe("shell commands that write no Kibi knowledge", () => {
  test.each([
    "git restore .kb/requirements/REQ-a.md",
    "git restore --staged --worktree .kb",
    "git checkout -- .kb/requirements/REQ-a.md",
    "git checkout -q -- .kb/requirements/REQ-a.md",
    "bash -c 'git restore .kb/requirements/REQ-a.md'",
    "rm -f .kb/nothing",
    "git rm --ignore-unmatch .kb/nothing",
  ])("get no warning: %s", (command) => {
    const root = repository();
    expect(session(root).warning(command)).toBeUndefined();
    expect(guardedChangeOfShellCommand(root, command)).toBeUndefined();
  });

  test.each([
    "rm .kb/requirements/REQ-a.md",
    "rm .kb/requirements/*.md",
    "git restore --source=HEAD~0 .kb/requirements/REQ-a.md",
    "git checkout HEAD -- .kb/requirements/REQ-a.md",
    "git restore .kb/requirements/REQ-a.md; echo x >> .kb/requirements/REQ-a.md",
    "echo x > .kb/new.md",
  ])("unlike one that does: %s", (command) => {
    const root = repository();
    expect(session(root).warning(command)).toContain(".kb/");
  });

  test("names exactly the files a plain checkout restores", () => {
    const root = repository();
    expect(commandEditPaths("git checkout -- src/a.ts", root)).toEqual([
      path.join(root, "src/a.ts"),
    ]);
    expect(commandCreatedPaths("git checkout -- src/a.ts", root)).toEqual([
      path.join(root, "src/a.ts"),
    ]);
    expect(commandCreatedPaths("git checkout -q -- .kb", root)).toEqual([]);
  });

  test("names no branch or tree-ish of a checkout as a file", () => {
    const root = repository();
    expect(commandCreatedPaths("git checkout main", root)).toEqual([]);
    expect(commandCreatedPaths("git checkout HEAD -- src/a.ts", root)).toEqual([
      path.join(root, "src/a.ts"),
    ]);
  });

  test("still reports a patch of a knowledge file", () => {
    const root = repository();
    const patch = [
      "apply_patch <<'EOF'",
      "*** Begin Patch",
      "*** Update File: .kb/requirements/REQ-a.md",
      "@@",
      "-id: REQ-a",
      "+id: REQ-a",
      "*** End Patch",
      "EOF",
    ].join("\n");
    expect(commandEditPaths(patch, root)).toEqual([
      path.join(root, ".kb/requirements/REQ-a.md"),
    ]);
  });

  test("a tracked file removed already is still a deletion after the call", () => {
    const root = repository();
    fs.rmSync(path.join(root, ".kb/requirements/REQ-a.md"));
    expect(
      commandCreatedPaths("rm .kb/requirements/REQ-a.md", root),
    ).toHaveLength(1);
    expect(commandCreatedPaths("rm .kb/untracked.md", root)).toEqual([]);
    expect(commandEditPaths("git restore src/a.ts", root)).toEqual([
      path.join(root, "src/a.ts"),
    ]);
  });
});

describe("a deletion made before the command ran", () => {
  test.each([
    "rm -rf src/*.tmp src/b.ts",
    "rm -f src/b.ts; mv src src2 && mv src2 src",
  ])("is not taken for the command's own: %s", (command) => {
    const root = repository();
    fs.rmSync(path.join(root, "src/a.ts"));
    const { run, unchecked } = session(root);
    run(command);
    expect(unchecked()).toEqual(["src/b.ts"]);
  });

  test("is forgotten once a later command starts", () => {
    const root = repository();
    const { run, unchecked } = session(root);
    fs.rmSync(path.join(root, "src/a.ts"));
    run("rm -rf src/nothing");
    run("git checkout -- src/a.ts");
    run("rm -r src");
    expect(unchecked()).toEqual(["src/a.ts", "src/b.ts"]);
  });

  test("a host that only reports calls after they ran keeps every deletion", () => {
    const root = repository();
    const { engine, unchecked } = session(root);
    fs.rmSync(path.join(root, "src/a.ts"));
    const call = { toolName: "shell", commandText: "rm src/a.ts" };
    engine.onPreToolUse({ ...call, alreadyRan: true });
    engine.onPostToolUse(call);
    expect(unchecked()).toEqual(["src/a.ts"]);
  });
});
