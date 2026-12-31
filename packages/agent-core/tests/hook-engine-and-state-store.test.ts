import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { shellKibiChecks } from "../src/bash-command.js";
import { type HookDecision, createHookEngine } from "../src/hook-engine.js";
import {
  MAX_SESSION_PATHS,
  createSessionStateStore,
  defaultStateBaseDir,
  ensureSecureStateDirectory,
} from "../src/session-state-store.js";
import {
  hasNestedBoundary,
  isOwnedByWorkspace,
  ownedRelativePath,
  realPathOf,
} from "../src/workspace-optin.js";

const tempDirs: string[] = [];
const spies: { mockRestore(): void }[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
  tempDirs.push(dir);
  return dir;
}

function write(root: string, relative: string, text = ""): string {
  const file = path.join(root, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
}

function workspace(): string {
  const root = makeTempDir("kibi-hook-ws-");
  write(root, ".kb/manifest.json", "{}");
  write(root, "src/a.ts", "a\n");
  write(root, "src/b.ts", "b\n");
  return root;
}

function engineFor(root: string, cwd = root) {
  return createHookEngine({
    cwd,
    sessionId: "session-42",
    stateBaseDir: path.join(makeTempDir("kibi-hook-state-"), "base"),
    env: {},
  });
}

const advisoryOf = (decision: HookDecision): string => decision.advisory ?? "";

afterEach(() => {
  for (const spy of spies.splice(0)) spy.mockRestore();
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("workspace ownership", () => {
  test("excludes nested checkouts, other trees and the root itself", () => {
    const outer = workspace();
    const worktree = path.join(outer, ".worktrees", "feature-a");
    write(worktree, ".git", "gitdir: ../../.git/worktrees/feature-a\n");
    write(outer, "packages/inner/.kb/manifest.json", "{}");

    expect(isOwnedByWorkspace(outer, "src/a.ts")).toBe(true);
    expect(isOwnedByWorkspace(outer, path.join(worktree, "src/x.ts"))).toBe(
      false,
    );
    expect(isOwnedByWorkspace(outer, "packages/inner/src/x.ts")).toBe(false);
    expect(isOwnedByWorkspace(outer, "../unrelated.ts")).toBe(false);
    expect(isOwnedByWorkspace(outer, "..")).toBe(false);
    expect(isOwnedByWorkspace(outer, outer)).toBe(false);
    expect(ownedRelativePath(outer, "a.ts", path.join(outer, "src"))).toBe(
      "src/a.ts",
    );
  });

  test("follows a symlink to a file that does not exist yet", () => {
    const root = workspace();
    const nested = path.join(root, "nested");
    write(nested, ".git/HEAD");
    fs.symlinkSync("nested/new.ts", path.join(root, "into-nested.ts"));
    fs.symlinkSync(
      path.join(makeTempDir("kibi-away-"), "new.ts"),
      path.join(root, "away.ts"),
    );
    fs.symlinkSync("src/new.ts", path.join(root, "inside.ts"));
    fs.symlinkSync("loop.ts", path.join(root, "loop.ts"));
    fs.symlinkSync("there.ts", path.join(root, "back.ts"));
    fs.symlinkSync("back.ts", path.join(root, "there.ts"));

    expect(ownedRelativePath(root, "into-nested.ts")).toBeUndefined();
    expect(ownedRelativePath(root, "away.ts")).toBeUndefined();
    expect(ownedRelativePath(root, "inside.ts")).toBe("src/new.ts");
    expect(ownedRelativePath(root, "loop.ts")).toBe("loop.ts");
    expect(ownedRelativePath(root, "back.ts")).toBe("back.ts");
  });

  test("keeps a path whose drive or root does not resolve", () => {
    spies.push(
      spyOn(fs, "realpathSync").mockImplementation((() => {
        throw new Error("ENOENT");
      }) as unknown as typeof fs.realpathSync),
    );
    expect(realPathOf("/no/such/file.ts")).toBe(
      path.resolve("/no/such/file.ts"),
    );
  });

  test("resolves symlinks on the root and on the file, new files included", () => {
    const root = workspace();
    const link = path.join(makeTempDir("kibi-link-"), "ws");
    fs.symlinkSync(root, link);

    expect(ownedRelativePath(link, path.join(root, "src/a.ts"))).toBe(
      "src/a.ts",
    );
    expect(ownedRelativePath(root, path.join(link, "src/new/c.ts"))).toBe(
      "src/new/c.ts",
    );
  });
});

describe("nested boundaries on Windows", () => {
  const visited = (root: string, filePath: string, boundary?: string) => {
    const seen: string[] = [];
    const found = hasNestedBoundary(root, filePath, path.win32, (directory) => {
      // A walk that misses the root would never leave the drive.
      if (seen.length > 5) throw new Error("walked past the root");
      seen.push(directory);
      return directory === boundary;
    });
    return { found, seen };
  };

  test("a win32 drive letter in another case still ends the walk at the root", () => {
    expect(visited("C:\\proj", "c:\\proj\\src\\a.ts")).toEqual({
      found: false,
      seen: ["c:\\proj\\src"],
    });
  });

  test("a win32 nested checkout is found under a drive letter in another case", () => {
    expect(
      visited("C:\\proj", "c:\\proj\\wt\\src\\a.ts", "c:\\proj\\wt").found,
    ).toBe(true);
  });
});

describe("session state store", () => {
  function store(base = makeTempDir("kibi-state-base-")) {
    return createSessionStateStore({
      baseDir: path.join(base, "state"),
      workspaceRoot: makeTempDir("kibi-ws-"),
      sessionId: " sess-1 ",
    });
  }

  test("names the default directory after the user id, or `user`", () => {
    const getuid = process.getuid;
    try {
      process.getuid = () => 42;
      expect(path.basename(defaultStateBaseDir())).toBe("kibi-agent-state-42");
      process.getuid = undefined;
      expect(path.basename(defaultStateBaseDir())).toBe(
        "kibi-agent-state-user",
      );
    } finally {
      process.getuid = getuid;
    }
  });

  test("tightens every level of an existing state tree", () => {
    if (process.platform === "win32") return;
    const state = store();
    state.recordEdit("src/a.ts");
    const workspaceDir = path.dirname(state.sessionsDir);
    const levels = [path.dirname(workspaceDir), workspaceDir];
    for (const dir of levels) fs.chmodSync(dir, 0o755);
    state.recordEdit("src/b.ts");
    for (const dir of levels) {
      expect(fs.lstatSync(dir).mode & 0o777).toBe(0o700);
    }
    expect(path.basename(state.sessionsDir)).toBe("sessions");
  });

  test("starts empty and writes nothing to remind about", () => {
    const state = store();
    expect(state.sessionId).toBe("sess-1");
    expect(state.read()).toEqual({
      version: 1,
      workspaceRoot: state.workspaceRoot,
      sessionId: "sess-1",
      updatedAt: "1970-01-01T00:00:00.000Z",
      readFiles: [],
      editedFiles: [],
      impactCheckedPaths: [],
      remindedPaths: [],
    });
    expect(state.claimUncheckedReminders(8)).toEqual({ files: [], total: 0 });
    expect(fs.existsSync(state.statePath)).toBe(false);
    state.recordEdit("src/a.ts");
    fs.writeFileSync(state.statePath, "{}");
    expect(state.read().editedFiles).toEqual([]);
    state.recordEdit("src/a.ts");
    state.claimUncheckedReminders(8);
    expect(state.read().editedFiles).toEqual(["src/a.ts"]);
  });

  test("keeps one private directory tree per user", () => {
    expect(path.basename(defaultStateBaseDir())).toBe(
      `kibi-agent-state-${process.getuid?.() ?? "user"}`,
    );
    const state = store();
    state.recordEdit("src/a.ts");
    expect(path.basename(path.dirname(state.sessionsDir))).toHaveLength(24);
    expect(path.basename(state.statePath, ".json")).toHaveLength(24);
    if (process.platform === "win32") return;
    expect(fs.lstatSync(state.statePath).mode & 0o777).toBe(0o600);
    let dir = state.sessionsDir;
    for (let level = 0; level < 3; level += 1) {
      expect(fs.lstatSync(dir).mode & 0o777).toBe(0o700);
      dir = path.dirname(dir);
    }
  });

  test("clears the check and the reminder of a re-edited file", () => {
    const state = store();
    expect(state.claimUncheckedReminders(8)).toEqual({ files: [], total: 0 });
    state.recordEdit("src/a.ts");
    state.recordEdit("src/b.ts");
    state.recordImpactCheck(["src/a.ts", "src/b.ts"]);
    expect(state.getUncheckedEdits()).toEqual([]);
    state.recordEdit("src/a.ts");
    // Only the re-edited file needs its check again.
    expect(state.getUncheckedEdits()).toEqual(["src/a.ts"]);
    state.recordImpactCheck(["src/a.ts"]);
    state.recordEdit("src/a.ts");
    state.recordEdit("src/b.ts");
    expect(state.claimUncheckedReminders(8).files).toEqual([
      "src/a.ts",
      "src/b.ts",
    ]);
    expect(state.claimUncheckedReminders(8)).toEqual({ files: [], total: 0 });
    state.recordEdit("src/a.ts");
    expect(state.claimUncheckedReminders(8).files).toEqual(["src/a.ts"]);
  });

  test("keeps only the latest paths", () => {
    const state = store();
    state.update((current) => ({
      ...current,
      readFiles: Array.from({ length: MAX_SESSION_PATHS }, (_, i) => `f${i}`),
    }));
    const next = state.recordRead("last.ts");
    expect(next.readFiles).toHaveLength(MAX_SESSION_PATHS);
    expect(next.readFiles[0]).toBe("f1");
  });

  test("keeps a stored update time and replaces one that is no string", () => {
    const state = store();
    state.recordEdit("src/a.ts");
    const stored = "2000-01-01T00:00:00.000Z";
    fs.writeFileSync(state.statePath, JSON.stringify({ updatedAt: stored }));
    expect(state.read().updatedAt).toBe(stored);
    fs.writeFileSync(state.statePath, '{"updatedAt":false}');
    expect(Date.parse(state.read().updatedAt)).toBeGreaterThan(
      Date.parse(stored),
    );
  });

  test("uses a directory where the platform has no user ids", () => {
    const dir = makeTempDir("kibi-nouid-");
    const getuid = process.getuid;
    try {
      process.getuid = undefined;
      expect(() => ensureSecureStateDirectory(dir)).not.toThrow();
    } finally {
      process.getuid = getuid;
    }
  });

  test("a lock exactly as old as the limit is kept, and the wait ends on time", () => {
    const state = store();
    state.recordEdit("src/a.ts");
    fs.writeFileSync(state.lockPath, "");
    const writtenAt = 1_000_000_000;
    fs.utimesSync(state.lockPath, writtenAt / 1000, writtenAt / 1000);
    // Deadline, the lock's age, then the deadline to the millisecond.
    const times = [10_000, 10_000, 12_000].map((ms) => writtenAt + ms);
    spies.push(
      spyOn(Date, "now").mockImplementation(
        () => times.shift() ?? writtenAt + 60_000,
      ),
    );
    expect(() => state.recordEdit("src/b.ts")).toThrow(/Timed out/);
    expect(fs.existsSync(state.lockPath)).toBe(true);
  });

  test("refuses a symlinked, non-directory or foreign-owned state path", () => {
    const base = makeTempDir("kibi-state-base-");
    const link = path.join(base, "link");
    fs.symlinkSync(makeTempDir("kibi-real-"), link);
    expect(() => ensureSecureStateDirectory(link)).toThrow(
      /not a real directory/,
    );

    const state = store(base);
    state.recordEdit("src/a.ts");
    if (process.platform === "win32" || !process.getuid) return;
    spies.push(spyOn(process, "getuid").mockReturnValue(process.getuid() + 1));
    expect(() => state.read()).toThrow(/owned by another UID/);
  });

  test("tolerates a failed permission tightening", () => {
    spies.push(
      spyOn(fs, "chmodSync").mockImplementation(() => {
        throw new Error("EPERM");
      }),
    );
    expect(() =>
      ensureSecureStateDirectory(makeTempDir("kibi-chmod-")),
    ).not.toThrow();
  });

  test("starts over from corrupt or foreign-shaped state", () => {
    const state = store();
    state.recordEdit("src/a.ts");
    fs.writeFileSync(state.statePath, "{not json");
    expect(state.read().editedFiles).toEqual([]);
    fs.writeFileSync(state.statePath, '{"editedFiles":[1,"src/b.ts"]}');
    expect(state.read().editedFiles).toEqual(["src/b.ts"]);
  });

  test("refuses a state file that is not a regular file", () => {
    const state = store();
    state.recordEdit("src/a.ts");
    fs.rmSync(state.statePath);
    fs.mkdirSync(state.statePath);
    expect(() => state.read()).toThrow(/non-regular session state file/);
  });

  test("breaks a stale lock and times out on a live one", () => {
    const state = store();
    state.recordEdit("src/a.ts");
    fs.writeFileSync(state.lockPath, "{}");
    const old = new Date(Date.now() - 60_000);
    fs.utimesSync(state.lockPath, old, old);
    expect(state.recordEdit("src/b.ts").editedFiles).toContain("src/b.ts");

    fs.writeFileSync(state.lockPath, "{}");
    expect(() => state.recordEdit("src/c.ts")).toThrow(/Timed out/);
  }, 10_000);

  /** A lock nobody has refreshed for a minute. */
  function staleLock() {
    const state = store();
    state.recordEdit("src/a.ts");
    fs.writeFileSync(state.lockPath, "");
    const old = new Date(Date.now() - 60_000);
    fs.utimesSync(state.lockPath, old, old);
    return { state, old };
  }

  test("leaves a lock another process took after it saw the stale one", () => {
    const { state } = staleLock();
    const lstatSync = fs.lstatSync;
    let seen = false;
    spies.push(
      spyOn(fs, "lstatSync").mockImplementation(((target: string) => {
        const stat = lstatSync(target);
        if (target === state.lockPath && !seen) {
          seen = true;
          // The other process breaks the stale lock and takes its own.
          fs.unlinkSync(target);
          fs.writeFileSync(target, "theirs");
        }
        return stat;
      }) as typeof fs.lstatSync),
    );
    expect(() => state.recordEdit("src/b.ts")).toThrow(/Timed out/);
    expect(fs.readFileSync(state.lockPath, "utf8")).toBe("theirs");
  }, 10_000);

  test.each([
    [
      "another lock of the same age",
      (lock: string, old: Date) => {
        fs.writeFileSync(`${lock}.new`, "theirs");
        fs.utimesSync(`${lock}.new`, old, old);
        fs.renameSync(`${lock}.new`, lock);
      },
    ],
    [
      "the same lock refreshed",
      (lock: string) => {
        fs.writeFileSync(lock, "theirs");
      },
    ],
  ])(
    "does not remove %s seen in place of the stale one",
    (_name, take) => {
      const { state, old } = staleLock();
      const lstatSync = fs.lstatSync;
      let looks = 0;
      spies.push(
        spyOn(fs, "lstatSync").mockImplementation(((target: string) => {
          const stat = lstatSync(target);
          if (target === state.lockPath) {
            looks += 1;
            if (looks === 1) take(target, old);
            // From the next attempt on its owner keeps it fresh.
            if (looks === 3) fs.utimesSync(target, new Date(), new Date());
          }
          return stat;
        }) as typeof fs.lstatSync),
      );
      expect(() => state.recordEdit("src/b.ts")).toThrow(/Timed out/);
      expect(fs.readFileSync(state.lockPath, "utf8")).toBe("theirs");
    },
    10_000,
  );

  test("leaves a stale lock to whoever claimed it, until the claim is stale", () => {
    const { state, old } = staleLock();
    const stat = fs.lstatSync(state.lockPath);
    const claim = `${state.lockPath}.${stat.ino}-${stat.mtimeMs}.break`;
    fs.writeFileSync(claim, "");
    expect(() => state.recordEdit("src/b.ts")).toThrow(/Timed out/);
    expect(fs.existsSync(state.lockPath)).toBe(true);
    // Its owner died: the claim ages out and the lock is broken.
    fs.utimesSync(claim, old, old);
    expect(state.recordEdit("src/b.ts").editedFiles).toContain("src/b.ts");
    expect(fs.existsSync(claim)).toBe(false);
  }, 10_000);

  test("retries when the lock vanishes and ignores release failures", () => {
    const state = store();
    state.recordEdit("src/a.ts");
    const openSync = fs.openSync;
    let attempts = 0;
    spies.push(
      spyOn(fs, "openSync").mockImplementation(((...args) => {
        if (args[0] === state.lockPath && attempts++ === 0) {
          throw Object.assign(new Error("busy"), { code: "EEXIST" });
        }
        return openSync(...args);
      }) as typeof fs.openSync),
    );
    const closeSync = fs.closeSync;
    const closed = spyOn(fs, "closeSync").mockImplementation((fd) => {
      closeSync(fd);
      throw new Error("close");
    });
    spies.push(closed);
    const unlinkSync = fs.unlinkSync;
    spies.push(
      spyOn(fs, "unlinkSync").mockImplementation((target) => {
        unlinkSync(target);
        throw new Error("gone");
      }),
    );
    expect(state.recordEdit("src/b.ts").editedFiles).toContain("src/b.ts");
    expect(closed).toHaveBeenCalledTimes(1);
  });

  test("propagates a lock that cannot be created", () => {
    const state = store();
    spies.push(
      spyOn(fs, "openSync").mockImplementation(() => {
        throw Object.assign(new Error("denied"), { code: "EACCES" });
      }),
    );
    expect(() => state.recordEdit("src/a.ts")).toThrow("denied");
  });
});

describe("hook engine", () => {
  test("is silent in a workspace without a Kibi manifest", () => {
    const root = makeTempDir("kibi-plain-");
    write(root, ".git/HEAD");
    const engine = engineFor(root);
    const event = { toolName: "Write", filePath: "src/a.ts" };
    expect(engine.optedIn).toBe(false);
    for (const decision of [
      engine.onSessionStart(),
      engine.onRead({ filePath: "src/a.ts" }),
      engine.onPreToolUse({ toolName: "Write", filePath: ".kb/x.md" }),
      engine.onPostToolUse(event),
      engine.onStop(),
    ]) {
      expect(decision).toEqual({ action: "allow" });
    }
    expect(fs.existsSync(engine.stateStore.statePath)).toBe(false);
  });

  test("briefs the session and records reads outside .kb", () => {
    const engine = engineFor(workspace());
    expect(advisoryOf(engine.onSessionStart())).toContain("Kibi");
    engine.onRead({ filePath: "src/a.ts" });
    engine.onRead({ filePath: ".kb/manifest.json" });
    engine.onRead({ filePath: "/elsewhere/x.ts" });
    expect(engine.stateStore.read().readFiles).toEqual(["src/a.ts"]);
  });

  test("warns about a direct .kb write and never blocks it", () => {
    const root = workspace();
    const engine = engineFor(root);
    for (const event of [
      { toolName: "write_file", filePath: ".kb/requirements/REQ-1.md" },
      {
        toolName: "apply_patch",
        commandText: "*** Update File: .kb/requirements/REQ-1.md",
      },
      { toolName: "bash", commandText: "sed -i s/a/b/ .kb/manifest.json" },
    ]) {
      const decision = engine.onPreToolUse(event);
      expect(decision.action).toBe("allow");
      expect(advisoryOf(decision)).toContain("kb_upsert");
    }
    expect(
      engine.onPreToolUse({ toolName: "Edit", filePath: "src/a.ts" }),
    ).toEqual({ action: "allow" });
    expect(
      engine.onPreToolUse({ toolName: "Read", filePath: ".kb/x.md" }),
    ).toEqual({ action: "allow" });
  });

  test.each([
    "Edit",
    "MultiEdit",
    "Write",
    "StrReplace",
    "EditNotebook",
    "NotebookEdit",
    "apply_patch",
    "patch",
    "edit",
    "write_file",
    "edit_file",
    "replace_file_content",
    "multi_replace_file_content",
    "write_to_file",
    "search_replace",
    "file_system.search_replace",
    "file_system.write_file",
  ])("counts an edit through %s", (toolName) => {
    const engine = engineFor(workspace());
    engine.onPostToolUse({ toolName, filePath: "src/a.ts" });
    expect(engine.stateStore.getUncheckedEdits()).toEqual(["src/a.ts"]);
  });

  test("counts patched files, resolving names against the call's cwd", () => {
    const root = workspace();
    const engine = engineFor(root);
    engine.onPostToolUse({
      toolName: "patch",
      cwd: path.join(root, "src"),
      patchText: "*** Begin Patch\n*** Update File: a.ts\n*** End Patch",
    });
    const session = engineFor(root, path.join(root, "src"));
    session.onPostToolUse({ toolName: "Edit", filePath: "b.ts" });
    expect(engine.stateStore.getUncheckedEdits()).toEqual(["src/a.ts"]);
    expect(session.stateStore.getUncheckedEdits()).toEqual(["src/b.ts"]);
  });

  test("counts in-place shell edits of source files only", () => {
    const root = workspace();
    write(root, "docs/readme.md", "x\n");
    const engine = engineFor(root);
    engine.onPostToolUse({
      toolName: "Bash",
      toolInput: { command: "sed -i 's/a/b/' src/a.ts docs/readme.md" },
    });
    engine.onPostToolUse({
      toolName: "file_system.bash",
      toolInput: { command: "echo c > src/b.ts" },
      exitCode: 1,
    });
    engine.onPostToolUse({ toolName: "run_command", commandText: "ls src" });
    engine.onPostToolUse({ toolName: "Read", filePath: "src/a.ts" });
    expect(engine.stateStore.getUncheckedEdits()).toEqual([
      "src/a.ts",
      "src/b.ts",
    ]);
  });

  function edited() {
    const root = workspace();
    const engine = engineFor(root);
    for (const filePath of ["src/a.ts", "src/b.ts"]) {
      engine.onPostToolUse({ toolName: "Edit", filePath });
    }
    return { root, engine };
  }

  test.each([
    ["mcp__kibi__kb_check", { changed: true, sourceFiles: ["src/a.ts"] }],
    ["kibi_kb_check", { arguments: { sourceFile: "src/a.ts" } }],
    ["mcp_kibi.kb_review_firm_edit", { reviews: [{ sourceFile: "src/a.ts" }] }],
  ])("an impact check through %s covers its files", (toolName, toolInput) => {
    const { engine } = edited();
    engine.onPostToolUse({ toolName, toolInput });
    expect(engine.stateStore.getUncheckedEdits()).toEqual(["src/b.ts"]);
  });

  test("a changed check without files covers every edit", () => {
    const { engine } = edited();
    engine.onPostToolUse({
      toolName: "mcp__kibi__kb_check",
      toolInput: { changed: true },
    });
    expect(engine.onStop()).toEqual({ action: "allow" });
  });

  test("a failed, scoped-probe or unrelated Kibi call covers nothing", () => {
    const { engine } = edited();
    for (const event of [
      {
        toolName: "mcp__kibi__kb_check",
        toolInput: { changed: true },
        exitCode: 1,
      },
      { toolName: "mcp__kibi__kb_check", toolInput: { rules: ["x"] } },
      {
        toolName: "mcp__kibi__kb_check",
        toolInput: { changed: true, base: "main" },
      },
      {
        toolName: "mcp__kibi__kb_check",
        toolInput: { staged: true, sourceFiles: ["src/a.ts"] },
      },
      { toolName: "mcp__kibi__kb_check" },
      { toolName: "mcp__kibi__kb_search", toolInput: { query: "x" } },
      { toolName: "bash", commandText: "kibi check", exitCode: 1 },
      { toolName: "bash", commandText: "echo 'run kibi check later'" },
    ]) {
      engine.onPostToolUse(event);
    }
    expect(engine.stateStore.getUncheckedEdits()).toHaveLength(2);
  });

  test("a successful shell check covers the files it names", () => {
    const { root, engine } = edited();
    engine.onPostToolUse({
      toolName: "bash",
      cwd: path.join(root, "src"),
      commandText: "npx --no-install kibi check --changed a.ts",
      exitCode: 0,
    });
    expect(engine.stateStore.getUncheckedEdits()).toEqual(["src/b.ts"]);
    engine.onPostToolUse({
      toolName: "bash",
      cwd: path.join(root, "src"),
      commandText: "kibi check --changed src/b.ts /outside.ts",
    });
    expect(engine.stateStore.getUncheckedEdits()).toEqual([]);
  });

  const bash = (
    engine: ReturnType<typeof engineFor>,
    command: string,
    event: { cwd?: string; exitCode?: number } = {},
  ) =>
    engine.onPostToolUse({
      toolName: "Bash",
      toolInput: { command },
      ...event,
    });

  test.each([
    "kibi check || true",
    "kibi check | head",
    "kibi check; true",
    "kibi check --staged",
    "kibi check; sed -i s/a/b/ src/a.ts",
  ])("a check by %s covers nothing", (command) => {
    const { engine } = edited();
    bash(engine, command);
    expect([...engine.stateStore.getUncheckedEdits()].sort()).toEqual([
      "src/a.ts",
      "src/b.ts",
    ]);
  });

  test.each([
    "kibi check && sed -i s/a/b/ src/a.ts",
    "kibi check && echo c > src/a.ts",
    "bash -c 'kibi check && sed -i s/a/b/ src/a.ts'",
    "bash -c 'kibi check' && sed -i s/a/b/ src/a.ts",
    "cd src && kibi check && echo c > a.ts",
    "kibi check && apply_patch <<'EOF'\n*** Begin Patch\n*** Update File: src/a.ts\n*** End Patch\nEOF",
  ])("leaves what %s edits after the check unchecked", (command) => {
    const { engine } = edited();
    bash(engine, command);
    expect(engine.stateStore.getUncheckedEdits()).toEqual(["src/a.ts"]);
  });

  function repository() {
    const root = workspace();
    write(root, "src/dir/c.ts", "c\n");
    for (const args of [
      ["init", "--quiet"],
      ["add", "-A"],
      ["commit", "--quiet", "-m", "start"],
    ]) {
      const done = spawnSync(
        "git",
        [
          "-c",
          "user.name=test",
          "-c",
          "user.email=test@example.invalid",
          "-c",
          "commit.gpgsign=false",
          ...args,
        ],
        { cwd: root },
      );
      expect(done.status).toBe(0);
    }
    return { root, engine: engineFor(root) };
  }

  test.each([
    ["rm src/a.ts", "rm src/a.ts", ["src/a.ts"]],
    ["git rm -q src/a.ts", "git rm -q src/a.ts", ["src/a.ts"]],
    ["rm -r src/dir", "rm -r src/dir", ["src/dir/c.ts"]],
    ["rm src/*.ts", "rm src/a.ts src/b.ts", ["src/a.ts", "src/b.ts"]],
    ["bash -c 'rm src/a.ts'", "rm src/a.ts", ["src/a.ts"]],
    [
      "apply_patch <<'EOF'\n*** Begin Patch\n*** Delete File: src/a.ts\n*** End Patch\nEOF",
      "rm src/a.ts",
      ["src/a.ts"],
    ],
  ])("counts the removal by %s", (command, effect, expected) => {
    const { root, engine } = repository();
    expect(spawnSync("bash", ["-c", effect], { cwd: root }).status).toBe(0);
    bash(engine, command);
    expect([...engine.stateStore.getUncheckedEdits()].sort()).toEqual(expected);
  });

  test("counts no removal of an untracked, outside or surviving file", () => {
    const { engine } = repository();
    bash(engine, "rm src/never.ts /outside.ts");
    bash(engine, "rm -f /outside.ts");
    expect(engine.stateStore.getUncheckedEdits()).toEqual([]);
  });

  test.each([
    ["mv src/a.ts src/moved.ts", ["src/a.ts", "src/moved.ts"]],
    ["bash <<'EOF'\nrm src/a.ts\nEOF", ["src/a.ts"]],
    ["rm src/a.ts /outside/x.ts", ["src/a.ts"]],
    ["rm src/a.ts && cp /outside/x .", ["src/a.ts"]],
    ["git rm -q --cached src/a.ts", []],
  ])("after really running %s counts the right files", (command, expected) => {
    const { root, engine } = repository();
    spawnSync("bash", ["-c", command], { cwd: root });
    bash(engine, command);
    expect([...engine.stateStore.getUncheckedEdits()].sort()).toEqual(expected);
  });

  test.each([
    "sed -i s/a/b/ src/a.ts && kibi check",
    "echo c > src/a.ts; kibi check",
  ])("a check by %s covers the edit made before it", (command) => {
    const engine = engineFor(workspace());
    bash(engine, command);
    expect(engine.stateStore.read().editedFiles).toEqual(["src/a.ts"]);
    expect(engine.stateStore.getUncheckedEdits()).toEqual([]);
  });

  test.each([
    "sudo apply_patch <<'EOF'\n*** Update File: src/a.ts\nEOF",
    "apply_patch *** Begin Patch\n*** Update File: src/a.ts\n*** End Patch",
    "echo '*** Begin Patch\n*** Update File: src/a.ts' | apply_patch",
    "cat > src/b.ts <<'E'\n*** Update File: src/c.ts\nE\napply_patch '*** Begin Patch\n*** Update File: src/a.ts'",
    "apply_patch <<'EOF'\n*** Update File: src/a.ts\nEOF\ncat <<'E'\n*** Update File: src/c.ts\nE",
  ])("counts only what the patch in %s names", (command) => {
    const root = workspace();
    write(root, "src/c.ts", "c\n");
    const engine = engineFor(root);
    bash(engine, command);
    expect(engine.stateStore.getUncheckedEdits()).toContain("src/a.ts");
    expect(engine.stateStore.getUncheckedEdits()).not.toContain("src/c.ts");
  });

  test.each([
    "cat > /tmp/notes <<'EOF'\n*** Update File: src/a.ts\nEOF",
    "cat > /tmp/notes <<'EOF'\napply_patch <<P\n*** Update File: src/a.ts\nP\nEOF",
  ])("counts no patch that %s only writes down", (command) => {
    const engine = engineFor(workspace());
    bash(engine, command);
    expect(engine.stateStore.getUncheckedEdits()).toEqual([]);
  });

  test("counts a change made before a script that undid only its own", () => {
    const engine = engineFor(workspace());
    bash(
      engine,
      "echo x >> src/a.ts; bash -c 'cp src/a.ts /tmp/a.orig; echo y >> src/a.ts; cp /tmp/a.orig src/a.ts'",
    );
    expect(engine.stateStore.getUncheckedEdits()).toEqual(["src/a.ts"]);
  });

  test.each([
    "cp src/a.ts .kb/requirements/NEW.md",
    "dd if=src/a.ts of=.kb/requirements/NEW.md",
  ])("warns before %s makes a new .kb file by copy", (command) => {
    const decision = engineFor(workspace()).onPreToolUse({
      toolName: "Bash",
      toolInput: { command },
    });
    expect(advisoryOf(decision)).toContain("NEW.md is Kibi-managed");
  });

  test("does not warn about a .kb write a here-document only mentions", () => {
    const decision = engineFor(workspace()).onPreToolUse({
      toolName: "Bash",
      toolInput: {
        command:
          "cat > /tmp/notes <<'EOF'\necho > .kb/requirements/NEW.md\nEOF",
      },
    });
    expect(decision).toEqual({ action: "allow" });
  });

  test("leaves a file removed after the check unchecked", () => {
    const { root, engine } = repository();
    engine.onPostToolUse({ toolName: "Edit", filePath: "src/b.ts" });
    fs.rmSync(path.join(root, "src/a.ts"));
    bash(engine, "kibi check && rm src/a.ts");
    expect(engine.stateStore.getUncheckedEdits()).toEqual(["src/a.ts"]);
  });

  test.each([
    "apply_patch <<'EOF'\n*** Begin Patch\n*** Update File: src/a.ts\n*** End Patch\nEOF",
    "cat <<'EOF' | apply_patch\n*** Begin Patch\n*** Update File: src/a.ts\n*** End Patch\nEOF",
    "apply_patch '*** Begin Patch\n*** Update File: src/a.ts\n*** End Patch'",
    'bash -lc "apply_patch <<EOF\n*** Update File: src/a.ts\nEOF"',
    "cd src && apply_patch <<'EOF'\n*** Update File: a.ts\nEOF",
  ])("counts the shell patch %s", (command) => {
    const engine = engineFor(workspace());
    bash(engine, command);
    expect(engine.stateStore.getUncheckedEdits()).toEqual(["src/a.ts"]);
  });

  test.each([
    "apply_patch <<'EOF'\n*** Update File: src/a.ts\nEOF\ngit checkout -- src/a.ts",
    "cp src/a.ts /tmp/a.bak; apply_patch <<'EOF'\n*** Update File: src/a.ts\nEOF\nmv /tmp/a.bak src/a.ts",
    "bash -c 'sed -i s/a/b/ src/a.ts; git checkout -- src/a.ts'",
    'bash -c "apply_patch <<EOF\n*** Update File: src/a.ts\nEOF\ngit restore src/a.ts"',
  ])("counts no shell edit put back by %s", (command) => {
    const engine = engineFor(workspace());
    bash(engine, command);
    expect(engine.stateStore.getUncheckedEdits()).toEqual([]);
  });

  test.each([
    "echo x > .kb/requirements/NEW.md",
    "echo x | tee -a .kb/requirements/NEW.md",
    "mkdir -p .kb/new && cd .kb/new && cat > NEW.md <<'EOF'\nx\nEOF",
    "bash -c 'echo x > .kb/requirements/NEW.md'",
    "apply_patch <<'EOF'\n*** Add File: .kb/requirements/NEW.md\nEOF",
  ])("warns before %s makes a new .kb file", (command) => {
    const decision = engineFor(workspace()).onPreToolUse({
      toolName: "Bash",
      toolInput: { command },
    });
    expect(decision.action).toBe("allow");
    expect(advisoryOf(decision)).toContain("NEW.md is Kibi-managed");
  });

  test("reminds once per edited file, and not while a stop hook continues", () => {
    const { engine } = edited();
    expect(engine.onStop({ stopHookActive: true })).toEqual({
      action: "allow",
    });
    const reminder = engine.onStop();
    expect(reminder.action).toBe("allow");
    expect(advisoryOf(reminder)).toContain("2 source files");
    expect(advisoryOf(reminder)).toContain("src/a.ts, src/b.ts. Run");
    expect(engine.onStop()).toEqual({ action: "allow" });
    engine.onPostToolUse({ toolName: "Edit", filePath: "src/a.ts" });
    expect(advisoryOf(engine.onStop())).toContain("1 source file changed");
  });

  test("leaves files outside the workspace alone", () => {
    const engine = engineFor(workspace());
    for (const event of [
      { toolName: "Edit", filePath: "/elsewhere/x.ts" },
      {
        toolName: "mcp__kibi__kb_check",
        toolInput: { sourceFiles: ["/elsewhere/x.ts"] },
      },
      { toolName: "mcp__kibi__kb_check", toolInput: { changed: true } },
    ]) {
      expect(engine.onPostToolUse(event)).toEqual({ action: "allow" });
    }
    expect(fs.existsSync(engine.stateStore.statePath)).toBe(false);
    expect(
      engine.onPostToolUse({ toolName: " Edit ", filePath: "src/a.ts" }),
    ).toEqual({ action: "allow" });
    expect(engine.stateStore.getUncheckedEdits()).toEqual(["src/a.ts"]);
  });

  test("a working-tree diff check covers every edit", () => {
    const { engine } = edited();
    engine.onPostToolUse({
      toolName: "mcp__kibi__kb_check",
      toolInput: { includeWorkingTreeDiff: true },
    });
    expect(engine.stateStore.getUncheckedEdits()).toEqual([]);
  });

  test("resolves a read against the call's cwd, else the session's", () => {
    const root = workspace();
    const engine = engineFor(root, path.join(root, "src"));
    engine.onRead({ filePath: "a.ts" });
    engine.onRead({ filePath: "src/b.ts", cwd: root });
    expect(engine.stateStore.read().readFiles).toEqual([
      "src/a.ts",
      "src/b.ts",
    ]);
  });

  test("works from the workspace root without a session cwd or id", () => {
    const root = workspace();
    for (const cwd of [undefined, "  "]) {
      const engine = createHookEngine({
        ...(cwd === undefined ? {} : { cwd }),
        stateBaseDir: path.join(makeTempDir("kibi-hook-state-"), "base"),
        env: { KIBI_WORKSPACE: root },
      });
      engine.onRead({ filePath: "src/a.ts" });
      expect(engine.stateStore.sessionId).toBe("default");
      expect(engine.stateStore.read().readFiles).toEqual(["src/a.ts"]);
    }
  });

  test("names every .kb file one call writes", () => {
    const engine = engineFor(workspace());
    const decision = engine.onPreToolUse({
      toolName: "apply_patch",
      patchText: "*** Add File: .kb/a.md\n*** Add File: .kb/b.md",
    });
    expect(advisoryOf(decision)).toContain("Kibi: .kb/a.md, .kb/b.md is");
  });

  test("shortens a long reminder", () => {
    const engine = engineFor(workspace());
    for (let index = 0; index < 10; index += 1) {
      engine.onPostToolUse({ toolName: "Write", filePath: `src/f${index}.ts` });
    }
    const reminder = advisoryOf(engine.onStop());
    expect(reminder).toContain("src/f7.ts and 2 more. Run");
    expect(reminder).not.toContain("src/f8.ts");
    // The two it had no room for are named by the next one, then nothing is.
    expect(advisoryOf(engine.onStop())).toContain(
      "2 source files changed this session without a Kibi impact check: src/f8.ts, src/f9.ts. Run",
    );
    expect(engine.onStop()).toEqual({ action: "allow" });
  });

  test("warns and lets the call go on when its state cannot be stored", () => {
    const root = workspace();
    const blocked = write(root, "not-a-directory");
    const engine = createHookEngine({
      cwd: root,
      stateBaseDir: blocked,
      env: {},
    });
    const decision = engine.onPostToolUse({
      toolName: "Edit",
      filePath: "src/a.ts",
    });
    expect(decision.action).toBe("allow");
    expect(advisoryOf(decision)).toContain("could not run");

    spies.push(
      spyOn(engine.stateStore, "claimUncheckedReminders").mockImplementation(
        () => {
          throw "locked";
        },
      ),
    );
    expect(advisoryOf(engine.onStop())).toContain("(locked)");
  });
});

describe("shellKibiChecks", () => {
  test.each([
    ["kibi check", [[]]],
    ["KIBI_TELEMETRY_INTERNAL=1 bun run --silent kibi check", [[]]],
    ["./node_modules/.bin/kibi check", [[]]],
    ["pnpm exec kibi check --changed 'a.ts' b.ts 2>&1", [["a.ts", "b.ts"]]],
    ["kibi check --changed a.ts --format json", [["a.ts"]]],
    ['bash -lc "kibi check --changed a.ts"', [["a.ts"]]],
    [
      `printf '%s\\n' '{"changed":true,"sourceFiles":["a.ts",1],"x":{}}' | npx --no-install kibi check --input -`,
      [["a.ts"]],
    ],
    [
      `kibi check --input - <<'EOF'\n{\n  "sourceFiles": ["a.ts"]\n}\nEOF`,
      [["a.ts"]],
    ],
    [`kibi check --input - <<<'{"sourceFiles":["a.ts"]}'`, [["a.ts"]]],
    [`kibi check --input - <<<'{"changed":true}'`, [[]]],
    ["kibi check --input request.json", [[]]],
    ["bunx --bun kibi check", [[]]],
    ["yarn kibi check", [[]]],
    ["bun x kibi check", [[]]],
    ["npm exec -- kibi check", [[]]],
    ["kibi check notes.txt", [[]]],
    ["kibi check --changed a.ts --rules no-cycles", [["a.ts"]]],
    [`echo '{"rules":["x"],"changed":true}' | kibi check --input -`, [[]]],
    ["kibi check --json --changed a.ts", [["a.ts"]]],
    [`echo '{"sourceFiles":["a.ts"]}' | kibi check`, [[]]],
    ["kibi check && cat <<EOF\nx\nEOF", [[]]],
    ["kibi check\n", [[]]],
    ["kibi check &&\n echo ok", [[]]],
    ["kibi check && echo ok | head", [[]]],
    ["kibi check 2>&1;", [[]]],
    ["(cd src && kibi check) # done", [[]]],
    ["cat <<EOF\nx\nEOF\nkibi check", [[]]],
    [
      `cat <<A\n{"sourceFiles":["x.ts"]}\nA\nkibi check --input - <<B\n{"sourceFiles":["a.ts"]}\nB`,
      [["a.ts"]],
    ],
    ["kibi check\n#done", [[]]],
    ["kibi check !", [[]]],
    ["kibi check x--rules", [[]]],
    ["echo '{}' | kibi check --input -", [[]]],
    [
      `echo '{"rules":["x"],"sourceFiles":["a.ts"]}' | kibi check --input -`,
      [["a.ts"]],
    ],
  ])("reads %s", (command, expected) => {
    expect(shellKibiChecks(command).map((check) => check.sourceFiles)).toEqual(
      expected,
    );
  });

  test("a check with nothing after it edited nothing", () => {
    expect(shellKibiChecks("kibi check")).toEqual([
      { sourceFiles: [], editedAfter: [] },
    ]);
  });

  test.each([
    "echo 'run kibi check later'",
    "echo kibi check",
    "cat > notes <<EOF\nkibi check\nEOF",
    "kibi check --help",
    "kibi check -h",
    "kibi check --certificates bundle.json",
    "npx",
    "npx --yes",
    `${" ".repeat(20_000)}kibi check`,
    "kibi check --schema",
    "kibi check --rules no-cycles",
    "kibi check --rules=no-cycles --json",
    `echo '{"rules":["no-cycles"]}' | kibi check --input -`,
    "kibi search check",
    "npx other check",
    "kibi check --staged",
    "kibi check --changed --base main",
    "kibi check --changed --base=main",
    `echo '{"changed":true,"base":"main"}' | kibi check --input -`,
    `echo '{"staged":true}' | kibi check --input -`,
    "kibi check || true",
    "kibi check | head",
    "kibi check |& head",
    "kibi check; true",
    "kibi check\necho done",
    "kibi check && true || true",
    "kibi check && echo ok; true",
    "kibi check & wait",
    "kibi check && sleep 1 &",
    "! kibi check",
    "true || kibi check",
    "{ kibi check; } || true",
    "if kibi check; then echo ok; fi",
    "bash -c 'kibi check || true'",
    "bash -c 'kibi check' || true",
    "kibi check --input - <<'EOF'\n{}\nEOF\necho done",
    "",
  ])("reads no check in %s", (command) => {
    expect(shellKibiChecks(command)).toEqual([]);
  });
});
