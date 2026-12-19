import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  AGENTS_FILE,
  CLAUDE_FILE,
  GEMINI_FILE,
  KIBI_INSTRUCTIONS_BEGIN,
  KIBI_INSTRUCTIONS_END,
  agentInstructionsFor,
} from "../../src/commands/agent-instructions.js";
import * as agentInstructions from "../../src/commands/agent-instructions.js";
import {
  KIBI_HOOK_BEGIN,
  installGitHooks,
} from "../../src/commands/init-helpers.js";
import { migrateCommand } from "../../src/commands/migrate.js";
import * as gitContext from "../../src/utils/git-repository-context.js";
import {
  defaultKbManifest,
  writeKbManifest,
} from "../../src/utils/kb-manifest.js";
import { LATEST_KB_SCHEMA_VERSION } from "../../src/utils/schema-version.js";
import {
  captureIo,
  createGitWorkspace,
  createTempDir,
  isolateKibiEnv,
  removeTempDir,
  restoreWorkspaceCwd,
} from "../helpers/in-process-workspace.js";

// What kibi migrate says and writes for the kibi-managed sections of the
// Git hooks and of AGENTS.md, CLAUDE.md and GEMINI.md, on every route that
// refreshes them.

const roots: string[] = [];
const restores: Array<() => void> = [];

afterEach(() => {
  for (const restore of restores.splice(0).reverse()) restore();
  restoreWorkspaceCwd();
  for (const root of roots.splice(0)) removeTempDir(root);
});

const OLD_SECTION = `${KIBI_INSTRUCTIONS_BEGIN}\nan older template\n${KIBI_INSTRUCTIONS_END}`;
const USER_TEXT = "# Project notes written by hand";

/** Restores each spy when the test ends. */
function keep(...spies: Array<{ mockRestore(): void }>): void {
  for (const spy of spies) restores.push(() => spy.mockRestore());
}

function io() {
  const captured = captureIo();
  restores.push(captured.restore);
  return captured;
}

function read(cwd: string, name: string): string {
  return readFileSync(path.join(cwd, name), "utf8");
}

function hooksDir(cwd: string): string {
  return path.join(cwd, ".git", "hooks");
}

type Options = {
  schemaVersion?: number;
  hooks?: readonly string[];
  git?: boolean;
  files?: readonly string[];
};

/**
 * A checkout whose managed sections are stale: the named hooks lack a line
 * the template carries, and the named instruction files hold an older
 * managed section after the user's own text.
 */
function stale(options: Options = {}): string {
  restores.push(isolateKibiEnv());
  const cwd = options.git === false ? createTempDir() : createGitWorkspace();
  roots.push(cwd);
  writeKbManifest(cwd, {
    ...defaultKbManifest(),
    schemaVersion: options.schemaVersion ?? LATEST_KB_SCHEMA_VERSION,
  });
  if (options.git !== false) {
    installGitHooks(hooksDir(cwd), { log: () => undefined });
    for (const hook of options.hooks ?? []) {
      const file = path.join(hooksDir(cwd), hook);
      writeFileSync(
        file,
        readFileSync(file, "utf8").replace(
          `${KIBI_HOOK_BEGIN}\n`,
          `${KIBI_HOOK_BEGIN}\n# written by an older build\n`,
        ),
      );
    }
  }
  for (const name of options.files ?? [])
    writeFileSync(path.join(cwd, name), `${USER_TEXT}\n\n${OLD_SECTION}\n`);
  return cwd;
}

const ALL_FILES = [AGENTS_FILE, CLAUDE_FILE, GEMINI_FILE];
const REFRESHED_FILES =
  "Refreshed the Kibi-managed section of AGENTS.md, CLAUDE.md, GEMINI.md to this Kibi CLI's template.";
const WOULD_REFRESH_FILES =
  "Would refresh the Kibi-managed section of AGENTS.md, CLAUDE.md, GEMINI.md: it differs from the template this Kibi CLI installs.";
const REFRESHED_HOOKS =
  "Refreshed the kibi-managed sections of post-merge to this Kibi CLI's template.";
const WOULD_REFRESH_HOOKS =
  "Would refresh the kibi-managed sections of post-merge: they differ from the template this Kibi CLI installs.";

/** Every route that refreshes the sections, each with a checkout that takes it. */
const ROUTES: ReadonlyArray<{
  name: string;
  options: Options;
  prepare?: (cwd: string) => void;
}> = [
  { name: "a KB at the latest schema", options: {} },
  {
    name: "a KB at the latest schema whose sources are rewritten",
    options: {},
    prepare: (cwd) => {
      mkdirSync(path.join(cwd, ".kb", "requirements"), { recursive: true });
      writeFileSync(
        path.join(cwd, ".kb", "requirements", "REQ-delivered.md"),
        "---\nid: REQ-delivered\ntitle: Delivered\nstatus: implemented\n---\n\nThe thing must work.\n",
      );
    },
  },
  {
    name: "a KB at an older schema",
    options: { schemaVersion: LATEST_KB_SCHEMA_VERSION - 1 },
  },
];

describe("kibi migrate refreshes the managed sections on every route", () => {
  for (const route of ROUTES) {
    test(`--yes rewrites both, keeping the user's text (${route.name})`, async () => {
      const cwd = stale({
        ...route.options,
        hooks: ["post-merge"],
        files: ALL_FILES,
      });
      route.prepare?.(cwd);
      const out = io();
      const result = await migrateCommand({
        yes: true,
        syncStore: false,
        workspaceRoot: cwd,
      });
      expect(result.exitCode).toBe(0);
      const logs = out.logText();
      expect(logs).toContain(REFRESHED_HOOKS);
      expect(logs).toContain(REFRESHED_FILES);
      expect(logs).not.toContain("Would refresh");
      expect(read(cwd, AGENTS_FILE)).toBe(
        `${USER_TEXT}\n\n${KIBI_INSTRUCTIONS_BEGIN}\n${agentInstructionsFor(false)}\n${KIBI_INSTRUCTIONS_END}\n`,
      );
      expect(read(cwd, CLAUDE_FILE)).toContain("@AGENTS.md");
      expect(read(cwd, GEMINI_FILE)).toContain("@./AGENTS.md");
      expect(read(cwd, CLAUDE_FILE)).toStartWith(USER_TEXT);
      expect(read(cwd, "." + "git/hooks/post-merge")).not.toContain(
        "older build",
      );
    });

    test(`--dry-run names both and writes neither (${route.name})`, async () => {
      const cwd = stale({
        ...route.options,
        hooks: ["post-merge"],
        files: ALL_FILES,
      });
      route.prepare?.(cwd);
      const before = ALL_FILES.map((name) => read(cwd, name));
      const hookBefore = read(cwd, ".git/hooks/post-merge");
      const out = io();
      const result = await migrateCommand({
        dryRun: true,
        workspaceRoot: cwd,
      });
      expect(result.exitCode).toBe(0);
      const logs = out.logText();
      expect(logs).toContain(WOULD_REFRESH_HOOKS);
      expect(logs).toContain(WOULD_REFRESH_FILES);
      expect(logs).not.toContain("Refreshed the");
      expect(ALL_FILES.map((name) => read(cwd, name))).toEqual(before);
      expect(read(cwd, ".git/hooks/post-merge")).toBe(hookBefore);
    });
  }
});

describe("the instruction files kibi migrate refreshes", () => {
  test("only an outdated section is rewritten, and a missing or current file stays as it is", async () => {
    const cwd = stale({ files: [CLAUDE_FILE] });
    writeFileSync(
      path.join(cwd, GEMINI_FILE),
      `${KIBI_INSTRUCTIONS_BEGIN}\n## Kibi\n\n@./AGENTS.md\n${KIBI_INSTRUCTIONS_END}\n`,
    );
    const geminiBefore = read(cwd, GEMINI_FILE);
    const out = io();
    await migrateCommand({ yes: true, workspaceRoot: cwd });
    expect(out.logText()).toContain(
      "Refreshed the Kibi-managed section of CLAUDE.md to this Kibi CLI's template.",
    );
    expect(read(cwd, GEMINI_FILE)).toBe(geminiBefore);
    expect(() => read(cwd, AGENTS_FILE)).toThrow();
    const again = io();
    await migrateCommand({ yes: true, workspaceRoot: cwd });
    expect(again.logText()).not.toContain("Kibi-managed section");
  });

  test("a symlinked instruction file is left alone", async () => {
    const cwd = stale({ files: [AGENTS_FILE, GEMINI_FILE] });
    const target = path.join(cwd, "shared.md");
    writeFileSync(target, `${USER_TEXT}\n\n${OLD_SECTION}\n`);
    symlinkSync(target, path.join(cwd, CLAUDE_FILE));
    const out = io();
    await migrateCommand({ yes: true, workspaceRoot: cwd });
    expect(out.logText()).toContain(
      "Refreshed the Kibi-managed section of AGENTS.md, GEMINI.md to this Kibi CLI's template.",
    );
    expect(read(cwd, "shared.md")).toContain("an older template");
  });

  test("a dry run does not name a symlinked instruction file", async () => {
    const cwd = stale({ files: [AGENTS_FILE] });
    const target = path.join(cwd, "shared.md");
    writeFileSync(target, `${USER_TEXT}\n\n${OLD_SECTION}\n`);
    symlinkSync(target, path.join(cwd, CLAUDE_FILE));
    const out = io();
    await migrateCommand({ dryRun: true, workspaceRoot: cwd });
    expect(out.logText()).toContain(
      "Would refresh the Kibi-managed section of AGENTS.md: it differs from the template this Kibi CLI installs.",
    );
  });

  test("outside Git the section says there is no commit gate", async () => {
    const cwd = stale({ git: false, files: [AGENTS_FILE] });
    io();
    await migrateCommand({ yes: true, workspaceRoot: cwd });
    expect(read(cwd, AGENTS_FILE)).toContain(agentInstructionsFor(true));
    expect(read(cwd, AGENTS_FILE)).not.toContain(agentInstructionsFor(false));
  });

  test("a checkout inside Git gets the commit gate lines", async () => {
    const cwd = stale({ files: [AGENTS_FILE] });
    io();
    await migrateCommand({ yes: true, workspaceRoot: cwd });
    expect(read(cwd, AGENTS_FILE)).toContain(agentInstructionsFor(false));
    expect(read(cwd, AGENTS_FILE)).not.toContain(agentInstructionsFor(true));
  });

  test("a Git that cannot run is treated like no Git", async () => {
    const cwd = stale({ files: [AGENTS_FILE] });
    keep(
      spyOn(gitContext, "resolveGitRepository").mockImplementation(
        () => ({ status: "git-unavailable" }) as never,
      ),
    );
    io();
    await migrateCommand({ yes: true, workspaceRoot: cwd });
    expect(read(cwd, AGENTS_FILE)).toContain(agentInstructionsFor(true));
  });

  test("a file that cannot be inspected or written is named, and the others still refresh", async () => {
    const cwd = stale({ files: ALL_FILES });
    const state = agentInstructions.managedSectionState;
    const upsert = agentInstructions.upsertManagedSection;
    keep(
      spyOn(agentInstructions, "managedSectionState").mockImplementation(
        (file, body) => {
          if (file.endsWith(CLAUDE_FILE)) throw new Error("unreadable");
          return state(file, body);
        },
      ),
      spyOn(agentInstructions, "upsertManagedSection").mockImplementation(
        (file, body) => {
          if (file.endsWith(GEMINI_FILE)) throw new Error("unwritable");
          if (file.endsWith("shared.md")) return "unchanged";
          return upsert(file, body);
        },
      ),
    );
    const out = io();
    await migrateCommand({ yes: true, workspaceRoot: cwd });
    const logs = out.logText();
    expect(logs).toContain(
      "Warning: Could not inspect the Kibi-managed section of CLAUDE.md; run kibi init and kibi doctor.",
    );
    expect(logs).toContain(
      "Warning: Could not refresh the Kibi-managed section of GEMINI.md; run kibi init and kibi doctor.",
    );
    expect(logs).toContain(
      "Refreshed the Kibi-managed section of AGENTS.md to this Kibi CLI's template.",
    );
  });

  test("a section the writer leaves as it was is not reported as refreshed", async () => {
    const cwd = stale({ files: [AGENTS_FILE] });
    keep(
      spyOn(agentInstructions, "upsertManagedSection").mockImplementation(
        () => "unchanged",
      ),
    );
    const out = io();
    await migrateCommand({ yes: true, workspaceRoot: cwd });
    expect(out.logText()).not.toContain("Refreshed the Kibi-managed section");
    expect(read(cwd, AGENTS_FILE)).toContain("an older template");
  });
});

describe("the migration plan", () => {
  test("lists the hooks among the domains it evaluated", async () => {
    const cwd = stale({ hooks: ["post-merge"] });
    const out = io();
    await migrateCommand({ format: "json", workspaceRoot: cwd });
    const plan = JSON.parse(out.logText());
    expect(plan.scope.evaluatedDomains).toContain("hooks");
  });
});

describe("the hook sections kibi migrate cannot refresh", () => {
  test("a symlinked hook is named in a warning and the rest are refreshed", async () => {
    const cwd = stale({ hooks: ["post-merge", "pre-commit"] });
    const target = path.join(cwd, "shared-pre-commit");
    writeFileSync(target, read(cwd, ".git/hooks/pre-commit"));
    removeTempDir(path.join(hooksDir(cwd), "pre-commit"));
    symlinkSync(target, path.join(hooksDir(cwd), "pre-commit"));
    const out = io();
    await migrateCommand({ yes: true, workspaceRoot: cwd });
    const logs = out.logText();
    expect(logs).toContain(REFRESHED_HOOKS);
    expect(logs).toContain(
      "Warning: Could not refresh the kibi-managed section of pre-commit (a symlinked or unreadable hook); run kibi init and kibi doctor.",
    );
  });

  test("when none can be refreshed nothing is said to be refreshed, and every one is named", async () => {
    const cwd = stale({ hooks: ["post-merge", "pre-commit"] });
    for (const hook of ["post-merge", "pre-commit"]) {
      const target = path.join(cwd, `shared-${hook}`);
      writeFileSync(target, read(cwd, `.git/hooks/${hook}`));
      removeTempDir(path.join(hooksDir(cwd), hook));
      symlinkSync(target, path.join(hooksDir(cwd), hook));
    }
    const out = io();
    await migrateCommand({ yes: true, workspaceRoot: cwd });
    expect(out.logText()).not.toContain("Refreshed the kibi-managed sections");
    expect(out.logText()).toContain(
      "Warning: Could not refresh the kibi-managed section of post-merge, pre-commit (a symlinked or unreadable hook); run kibi init and kibi doctor.",
    );
  });

  test("a clean refresh carries no warning", async () => {
    const cwd = stale({ hooks: ["post-merge"] });
    const out = io();
    await migrateCommand({ yes: true, workspaceRoot: cwd });
    expect(out.logText()).toContain(REFRESHED_HOOKS);
    expect(out.logText()).not.toContain("Could not refresh");
  });
});
