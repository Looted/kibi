import { afterEach, describe, expect, spyOn, test } from "bun:test";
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

    expect(ownedRelativePath(root, "into-nested.ts")).toBeUndefined();
    expect(ownedRelativePath(root, "away.ts")).toBeUndefined();
    expect(ownedRelativePath(root, "inside.ts")).toBe("src/new.ts");
    expect(ownedRelativePath(root, "loop.ts")).toBe("loop.ts");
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
    expect(state.claimUncheckedReminders()).toEqual([]);
    expect(fs.existsSync(state.statePath)).toBe(false);
    state.recordEdit("src/a.ts");
    fs.writeFileSync(state.statePath, "{}");
    expect(state.read().editedFiles).toEqual([]);
    state.recordEdit("src/a.ts");
    state.claimUncheckedReminders();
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
    expect(state.claimUncheckedReminders()).toEqual([]);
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
    expect(state.claimUncheckedReminders()).toEqual(["src/a.ts", "src/b.ts"]);
    expect(state.claimUncheckedReminders()).toEqual([]);
    state.recordEdit("src/a.ts");
    expect(state.claimUncheckedReminders()).toEqual(["src/a.ts"]);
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
    expect(advisoryOf(engine.onStop())).toContain("+2");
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
    ["./node_modules/.bin/kibi check --staged", [[]]],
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
    ["kibi check; cat <<EOF\nx\nEOF", [[]]],
    ["cat <<EOF\nx\nEOF\nkibi check", [[]]],
    [
      `cat <<A\n{"sourceFiles":["x.ts"]}\nA\nkibi check --input - <<B\n{"sourceFiles":["a.ts"]}\nB`,
      [["a.ts"]],
    ],
  ])("reads %s", (command, expected) => {
    expect(shellKibiChecks(command).map((check) => check.sourceFiles)).toEqual(
      expected,
    );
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
    "",
  ])("reads no check in %s", (command) => {
    expect(shellKibiChecks(command)).toEqual([]);
  });
});
