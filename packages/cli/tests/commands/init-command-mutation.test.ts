import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import * as fs from "node:fs";
import { mkdirSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { INSTALL_GIT_HINT } from "../../src/cli-errors.js";
import * as agentInstructions from "../../src/commands/agent-instructions.js";
import * as githubInit from "../../src/commands/github-init.js";
import * as hookManagers from "../../src/commands/hook-managers.js";
import * as hooksInstall from "../../src/commands/hooks-install.js";
import * as initHelpers from "../../src/commands/init-helpers.js";
import { MANAGED_HOOK_NAMES } from "../../src/commands/init-helpers.js";
import * as initLevel from "../../src/commands/init-level.js";
import { initCommand } from "../../src/commands/init.js";
import * as setupChoices from "../../src/commands/setup-choices.js";
import * as activation from "../../src/operations/bootstrap/activation.js";
import * as languageNote from "../../src/plugins/reference-language-suggestion.js";
import { nodeFilesystem } from "../../src/public/operations/node-ports.js";
import * as telemetry from "../../src/usage-telemetry.js";
import * as branchResolver from "../../src/utils/branch-resolver.js";
import type { BranchErrorCode } from "../../src/utils/branch-resolver.js";
import * as config from "../../src/utils/config.js";
import * as gitContext from "../../src/utils/git-repository-context.js";
import type { GitRepositoryContext } from "../../src/utils/git-repository-context.js";
import * as noGitAdoption from "../../src/vcs/no-git-adoption.js";
import {
  createTempDir,
  removeTempDir,
} from "../helpers/in-process-workspace.js";

const roots: string[] = [];
const restores: Array<() => void> = [];
let logs: string[] = [];
let errors: unknown[][] = [];
let out: string[] = [];
const calls: unknown[][] = [];

function track<T extends { mockRestore(): void }>(spy: T): T {
  restores.push(() => spy.mockRestore());
  return spy;
}

function record(
  target: object,
  name: string,
  answer: (...args: unknown[]) => unknown = () => undefined,
) {
  track(
    spyOn(target as never, name as never).mockImplementation(((
      ...args: unknown[]
    ) => {
      calls.push([name, ...args]);
      return answer(...args);
    }) as never),
  );
}

const SCHEMA_DIR = path.resolve(import.meta.dir, "..", "..", "schema");

function tempRoot(): string {
  const root = realpathSync(createTempDir("kibi-init-mut-"));
  roots.push(root);
  return root;
}

function context(
  root: string,
  overrides: Partial<GitRepositoryContext> = {},
): GitRepositoryContext {
  return {
    worktreeRoot: root,
    gitDir: path.join(root, ".git"),
    commonGitDir: path.join(root, ".git"),
    effectiveHooksDir: path.join(root, ".git", "hooks"),
    isLinkedWorktree: false,
    primaryWorktreeRoot: root,
    hooksPathConfig: null,
    hooksPathOrigin: null,
    ...overrides,
  };
}

let state = "root_empty";
let plugin: string | null = null;
let legacy = "none";
let failOn = "";
let recordedChoices: setupChoices.ResolvedSetupChoices;
let written: string | null = null;
let prepare = "present";
let levelWritten: string | null = null;
let levelError: string | undefined;
let levelWarning: string | undefined;
const failure = new Error("disk full");

beforeEach(() => {
  logs = [];
  errors = [];
  out = [];
  calls.length = 0;
  state = "root_empty";
  plugin = null;
  legacy = "none";
  failOn = "";
  recordedChoices = {
    autoSync: true,
    prepareHooks: true,
    agentInstructions: false,
    ciGate: false,
    source: "setup.json",
    recorded: {},
  } as setupChoices.ResolvedSetupChoices;
  written = null;
  prepare = "present";
  levelWritten = null;
  levelError = undefined;
  levelWarning = undefined;
  // A mutant that skips an early return must not reach the real checkout.
  track(spyOn(process, "cwd").mockReturnValue(tempRoot()));
  track(
    spyOn(console, "log").mockImplementation((...args) => {
      logs.push(args.map(String).join(" "));
    }),
  );
  track(
    spyOn(console, "error").mockImplementation((...args) => {
      errors.push(args);
    }),
  );
  track(
    spyOn(process.stdout, "write").mockImplementation(((chunk: string) => {
      out.push(chunk);
      return true;
    }) as never),
  );
  for (const name of [
    "createKbDirectoryStructure",
    "createManifestFile",
    "updateGitIgnore",
    "copySchemaFiles",
    "ensureSymbolsManifestFile",
    "installGitHooks",
  ])
    record(initHelpers, name, () => {
      if (failOn === name) throw failure;
    });
  record(githubInit, "scaffoldGitHubIntegration");
  record(githubInit, "scaffoldCheckWorkflow");
  record(setupChoices, "readSetupChoices", () => recordedChoices);
  record(setupChoices, "writeSetupChoices", () => written);
  record(hooksInstall, "syncPrepareScript", () => prepare);
  track(spyOn(initLevel, "initCanAsk").mockReturnValue(false));
  record(initLevel, "settleKibiLevel", async () =>
    levelError === undefined
      ? { level: "test", written: levelWritten, warning: levelWarning }
      : { error: levelError },
  );
  record(agentInstructions, "writeAgentInstructions", () => "instructions");
  record(agentInstructions, "reportAgentInstructions");
  record(nodeFilesystem, "glob", async () => ["a.md"]);
  record(activation, "classifyActivation", async () => ({
    activationState: state,
  }));
  record(languageNote, "workspaceReferenceLanguageNote", () => plugin);
  record(config, "readLegacyKbConfig", () => ({ kind: legacy }));
});

afterEach(() => {
  for (const restore of restores.splice(0).reverse()) restore();
  for (const root of roots.splice(0)) removeTempDir(root);
});

function resolveTo(resolution: unknown, branch: unknown = undefined) {
  record(gitContext, "resolveGitRepository", () => resolution);
  record(
    branchResolver,
    "resolveBranchAttachment",
    () =>
      branch ?? {
        gitBranch: "main",
        kbBranch: "main",
        storePath: "/s",
        kind: "exact",
        migrationRequired: false,
      },
  );
}

const named = (name: string) =>
  calls.filter(([call]) => call === name).map(([, ...args]) => args);
const errorLines = () => errors.map((args) => args.map(String).join(" "));

const DONE = [
  "\n✓ Kibi initialized. Kibi infrastructure is ready for this repository.",
  "  No product knowledge was inferred or changed by kibi init.",
];
const BOOTSTRAP =
  "  Next: ask your coding agent “Bootstrap Kibi for this repository.”";
const DOCTOR =
  "  Optional diagnostic: run 'kibi doctor' if setup appears degraded.";

describe("initCommand option checks", () => {
  test("--level must name a Kibi level", async () => {
    resolveTo({ status: "not-a-repository" });
    expect(await initCommand({ level: "prove" })).toStrictEqual({
      exitCode: 1,
    });
    expect(errorLines()).toStrictEqual([
      "Error: unknown --level 'prove'. Expected one of: remember, test.",
    ]);
    expect(named("resolveGitRepository")).toStrictEqual([]);
  });

  test("--format needs --print-hook", async () => {
    resolveTo({ status: "not-a-repository" });
    expect(await initCommand({ format: "shell" })).toStrictEqual({
      exitCode: 1,
    });
    expect(errorLines()).toStrictEqual([
      "Error: --format applies only to --print-hook.",
    ]);
    expect(named("resolveGitRepository")).toStrictEqual([]);
  });

  test("--print-hook prints a snippet without touching the repository", async () => {
    resolveTo({ status: "not-a-repository" });
    expect(await initCommand({ printHook: "all" })).toStrictEqual({
      exitCode: 0,
    });
    expect(
      await initCommand({ printHook: "pre-commit", format: "husky" }),
    ).toStrictEqual({ exitCode: 0 });
    expect(out).toStrictEqual([
      hookManagers.hookManagerSnippet("shell", MANAGED_HOOK_NAMES),
      hookManagers.hookManagerSnippet("husky", ["pre-commit"]),
    ]);
    expect(named("resolveGitRepository")).toStrictEqual([]);
    expect(errors).toStrictEqual([]);
  });

  test("--print-hook rejects unknown hooks and formats", async () => {
    resolveTo({ status: "not-a-repository" });
    for (const printHook of ["", "pre-push-x"]) {
      expect(await initCommand({ printHook })).toStrictEqual({ exitCode: 1 });
    }
    expect(
      await initCommand({ printHook: "pre-commit", format: "make" }),
    ).toStrictEqual({ exitCode: 1 });
    const hooks = MANAGED_HOOK_NAMES.join(", ");
    expect(errorLines()).toStrictEqual([
      `Error: unknown hook '' for --print-hook. Expected one of: ${hooks}, all.`,
      `Error: unknown hook 'pre-push-x' for --print-hook. Expected one of: ${hooks}, all.`,
      `Error: unknown --format 'make' for --print-hook. Expected one of: ${hookManagers.HOOK_SNIPPET_FORMATS.join(", ")}.`,
    ]);
    expect(out).toStrictEqual([]);
  });

  test("--badge-only needs --github", async () => {
    resolveTo({ status: "git-refused", reason: "no" });
    for (const options of [
      { badgeOnly: true },
      { badgeOnly: true, github: false },
    ]) {
      expect(await initCommand(options)).toStrictEqual({ exitCode: 1 });
    }
    expect(errorLines()).toStrictEqual([
      "Error: --badge-only requires --github. The recommended integration is `kibi init --github` (badge + full report).",
      "Error: --badge-only requires --github. The recommended integration is `kibi init --github` (badge + full report).",
    ]);
    errors = [];
    expect(await initCommand({ badgeOnly: true, github: true })).toStrictEqual({
      exitCode: 1,
    });
    expect(await initCommand({ github: true })).toStrictEqual({ exitCode: 1 });
    expect(errorLines()[0]).toBe("Error: no");
  });
});

describe("initCommand repository checks", () => {
  test("refuses an unverifiable or unsupported repository", async () => {
    resolveTo({ status: "git-refused", reason: "fatal: bad config" });
    expect(await initCommand({})).toStrictEqual({ exitCode: 1 });
    restores.pop()?.();
    restores.pop()?.();
    resolveTo({ status: "unsupported", reason: "bare repository" });
    expect(await initCommand({})).toStrictEqual({ exitCode: 1 });
    expect(errorLines()).toStrictEqual([
      "Error: fatal: bad config",
      "Kibi cannot verify this directory's Git context; refusing to create workspace state.",
      "Error: bare repository",
      "Kibi requires a working-tree checkout; refusing to create workspace state.",
    ]);
    expect(named("createKbDirectoryStructure")).toStrictEqual([]);
  });

  test("explains a branch it cannot resolve", async () => {
    const root = tempRoot();
    const cases: Array<[BranchErrorCode, string, string]> = [
      ["GIT_NOT_AVAILABLE", "GIT_NOT_AVAILABLE", `boom. ${INSTALL_GIT_HINT}`],
      [
        "GIT_REPOSITORY_UNREADABLE",
        "GIT_REPOSITORY_UNREADABLE",
        "boom. Make the repository readable for this user (run 'git status' to see why Git refuses it), then retry.",
      ],
      ["DETACHED_HEAD", "DETACHED_HEAD", "boom."],
      ["UNBORN_BRANCH", "BRANCH_UNRESOLVED", "boom."],
    ];
    // Not called through: a note left behind would reach the next test file.
    const category = spyOn(
      telemetry,
      "noteCliErrorCategory",
    ).mockImplementation(() => {});
    try {
      for (const [code, noted, detail] of cases) {
        errors = [];
        resolveTo(
          { status: "ok", context: context(root) },
          { error: "boom.", code },
        );
        expect(await initCommand({})).toStrictEqual({ exitCode: 1 });
        expect(errorLines()).toStrictEqual([
          `Error: Failed to resolve active branch: ${detail}`,
        ]);
        expect(category.mock.calls.at(-1)).toStrictEqual([noted]);
        expect(named("resolveBranchAttachment").at(-1)).toStrictEqual([root]);
        restores.pop()?.();
        restores.pop()?.();
      }
    } finally {
      category.mockRestore();
    }
  });

  test("asks for a legacy branch migration first", async () => {
    const root = tempRoot();
    resolveTo(
      { status: "ok", context: context(root) },
      {
        gitBranch: "feat",
        kbBranch: "old",
        storePath: "/s",
        kind: "legacy_compat",
        migrationRequired: true,
      },
    );
    expect(await initCommand({})).toStrictEqual({ exitCode: 1 });
    expect(errorLines()).toStrictEqual([
      "Error: KB is attached through legacy branch storage for 'feat'. Run 'kibi branch migrate --from old --to feat' to preview it, then add '--apply --approval-hash <hash>' first.",
    ]);
  });
});

describe("initCommand infrastructure", () => {
  test("creates a fresh workspace at the worktree root", async () => {
    const root = tempRoot();
    resolveTo({ status: "ok", context: context(root) });
    expect(await initCommand({})).toStrictEqual({ exitCode: 0 });
    const kb = path.join(root, ".kb");
    expect(calls.map(([name]) => name)).toStrictEqual([
      "resolveGitRepository",
      "resolveBranchAttachment",
      "readLegacyKbConfig",
      "createKbDirectoryStructure",
      "createManifestFile",
      "updateGitIgnore",
      "copySchemaFiles",
      "ensureSymbolsManifestFile",
      "readSetupChoices",
      "writeSetupChoices",
      "settleKibiLevel",
      "glob",
      "classifyActivation",
      "workspaceReferenceLanguageNote",
    ]);
    expect(named("readLegacyKbConfig")).toStrictEqual([[root]]);
    expect(named("settleKibiLevel")).toStrictEqual([[root, undefined, false]]);
    expect(named("createKbDirectoryStructure")).toStrictEqual([[kb, "main"]]);
    expect(named("createManifestFile")).toStrictEqual([[kb]]);
    expect(named("updateGitIgnore")).toStrictEqual([[root]]);
    expect(named("copySchemaFiles")).toStrictEqual([[kb, SCHEMA_DIR]]);
    expect(named("ensureSymbolsManifestFile")).toStrictEqual([[root]]);
    expect(named("workspaceReferenceLanguageNote")).toStrictEqual([[root]]);
    expect(named("glob")).toStrictEqual([
      [
        [
          ".kb/requirements/**/*.md",
          ".kb/scenarios/**/*.md",
          ".kb/tests/**/*.md",
          ".kb/adrs/**/*.md",
          ".kb/adr/**/*.md",
          ".kb/flags/**/*.md",
          ".kb/events/**/*.md",
          ".kb/facts/**/*.md",
        ],
        { cwd: root },
      ],
    ]);
    const [ctx, files] = named("classifyActivation")[0] as [
      Record<string, unknown>,
      unknown,
    ];
    expect(files).toStrictEqual(["a.md"]);
    expect(ctx.workspaceRoot).toBe(root);
    expect(ctx.fs).toBe(nodeFilesystem);
    expect(ctx.signal).toBeInstanceOf(AbortSignal);
    expect((ctx.clock as () => unknown)()).toBeInstanceOf(Date);
    expect(logs).toStrictEqual([...DONE, BOOTSTRAP, DOCTOR]);
    expect(errors).toStrictEqual([]);
  });

  test("a level it records is reported; --level is passed on", async () => {
    const root = tempRoot();
    resolveTo({ status: "ok", context: context(root) });
    levelWritten = "package.json";
    // Not called through: a note left behind would reach the next test file.
    const detail = spyOn(telemetry, "noteCliDetail").mockImplementation(
      () => {},
    );
    try {
      expect(await initCommand({ level: "Remember" })).toStrictEqual({
        exitCode: 0,
      });
      // The level the init recorded is noted for its telemetry event.
      expect(detail.mock.calls).toStrictEqual([[{ level: "test" }]]);
    } finally {
      detail.mockRestore();
    }
    expect(named("settleKibiLevel")[0]?.slice(0, 2)).toStrictEqual([
      root,
      "Remember",
    ]);
    expect(logs).toContain("✓ Recorded Kibi level test in package.json");
  });

  test("reports knowledge recorded without Git that the new repository adopted", async () => {
    const root = tempRoot();
    track(spyOn(process, "cwd").mockReturnValue(root));
    resolveTo({ status: "ok", context: context(root) });
    record(noGitAdoption, "adoptNoGitStore", () => ({
      branch: "main",
      files: 2,
      retiredStorePath: "/retired",
    }));
    expect(await initCommand({})).toStrictEqual({ exitCode: 0 });
    expect(logs).toContain(
      "✓ Knowledge recorded without Git now belongs to branch 'main' (2 source file(s) sealed for it)",
    );
  });

  test("falls back to the working directory outside a repository", async () => {
    const root = tempRoot();
    track(spyOn(process, "cwd").mockReturnValue(root));
    resolveTo({ status: "not-a-repository" });
    expect(await initCommand({ hooks: true })).toStrictEqual({ exitCode: 0 });
    expect(named("createKbDirectoryStructure")).toStrictEqual([
      [path.join(root, ".kb"), "main"],
    ]);
    expect(named("resolveGitRepository")).toStrictEqual([[root]]);
    expect(errorLines()).toStrictEqual([]);
    expect(logs).toContain(
      "- Git hooks: not installed; this directory has no Git repository",
    );
    expect(named("syncPrepareScript")).toStrictEqual([[root, true]]);
  });

  test("completes an existing workspace and keeps its manifest", async () => {
    const root = tempRoot();
    mkdirSync(path.join(root, ".kb"));
    writeFileSync(path.join(root, ".kb", "manifest.json"), "{}");
    resolveTo({ status: "ok", context: context(root) });
    state = "root_active_seeded";
    plugin = "python (kibi-plugin-python)";
    expect(await initCommand({})).toStrictEqual({ exitCode: 0 });
    expect(named("createManifestFile")).toStrictEqual([]);
    expect(logs).toStrictEqual([
      "✓ .kb/ directory already exists; completing missing infrastructure",
      ...DONE,
      "  Existing Kibi source knowledge was preserved.",
      "  Next: your repository already has seeded Kibi knowledge; continue working with your coding agent.",
      "  Suggested plugin: python (kibi-plugin-python)",
      DOCTOR,
    ]);
  });

  test("an existing workspace without a manifest gets one", async () => {
    const root = tempRoot();
    mkdirSync(path.join(root, ".kb"));
    resolveTo({ status: "ok", context: context(root) });
    state = "root_partial";
    await initCommand({});
    expect(named("createManifestFile")).toStrictEqual([
      [path.join(root, ".kb")],
    ]);
    expect(logs).toContain(
      "  Next: run 'kibi doctor' to repair degraded Kibi infrastructure before bootstrapping.",
    );
  });

  test("leaves a legacy configuration to kibi migrate", async () => {
    for (const kind of ["present", "malformed"]) {
      const root = tempRoot();
      calls.length = 0;
      logs = [];
      legacy = kind;
      resolveTo({ status: "ok", context: context(root) });
      expect(await initCommand({})).toStrictEqual({ exitCode: 0 });
      expect(named("createManifestFile")).toStrictEqual([]);
      expect(named("ensureSymbolsManifestFile")).toStrictEqual([]);
      expect(named("classifyActivation")).toStrictEqual([]);
      expect(named("updateGitIgnore")).toStrictEqual([[root]]);
      expect(logs).toStrictEqual([
        "! Legacy .kb/config.json found; left .kb/manifest.json and .kb/symbols.yaml to 'kibi migrate --yes', which moves the existing knowledge and runs every schema step.",
        ...DONE,
        "  Next: run 'kibi migrate --yes' to move the legacy knowledge into .kb/.",
        DOCTOR,
      ]);
      restores.pop()?.();
      restores.pop()?.();
    }
  });

  test("scaffolds the GitHub integration when asked", async () => {
    const root = tempRoot();
    resolveTo({ status: "ok", context: context(root) });
    await initCommand({ github: false });
    await initCommand({ github: true });
    await initCommand({ github: true, badgeOnly: true });
    expect(named("scaffoldGitHubIntegration")).toStrictEqual([
      [{ cwd: root, badgeOnly: false }],
      [{ cwd: root, badgeOnly: true }],
    ]);
  });

  test("reports a failure during setup", async () => {
    const root = tempRoot();
    resolveTo({ status: "ok", context: context(root) });
    failOn = "updateGitIgnore";
    expect(await initCommand({})).toStrictEqual({ exitCode: 1 });
    expect(errors).toStrictEqual([["Error during initialization:", failure]]);
  });
});

describe("initCommand hooks", () => {
  function noManager() {
    record(hookManagers, "detectHookManager", () => null);
  }

  test("installs nothing unless hooks are requested", async () => {
    const root = tempRoot();
    resolveTo({ status: "ok", context: context(root) });
    noManager();
    await initCommand({});
    await initCommand({ hooks: false });
    expect(named("detectHookManager")).toStrictEqual([]);
    expect(named("installGitHooks")).toStrictEqual([]);
  });

  test("installs into the repository's hooks directory", async () => {
    const root = tempRoot();
    const ctx = context(root, { hooksPathOrigin: "file:.git/config" });
    resolveTo({ status: "ok", context: ctx });
    noManager();
    expect(await initCommand({ hooks: true })).toStrictEqual({ exitCode: 0 });
    expect(named("detectHookManager")).toStrictEqual([
      [root, ctx.effectiveHooksDir, null],
    ]);
    expect(named("installGitHooks")).toStrictEqual([
      [ctx.effectiveHooksDir, { hooksPathOrigin: "file:.git/config" }],
    ]);
    expect(logs).toStrictEqual([...DONE, BOOTSTRAP, DOCTOR]);
  });

  test("names the shared hooks directory of a linked worktree", async () => {
    const root = tempRoot();
    const common = path.join(root, "main", ".git");
    mkdirSync(common, { recursive: true });
    const worktree = path.join(root, "wt");
    mkdirSync(worktree);
    const hooks = path.join(common, "hooks");
    for (const [hooksPathConfig, shared] of [
      [null, true],
      ["hooks", false],
    ] as const) {
      logs = [];
      resolveTo({
        status: "ok",
        context: context(worktree, {
          commonGitDir: common,
          effectiveHooksDir: hooks,
          isLinkedWorktree: true,
          hooksPathConfig,
        }),
      });
      noManager();
      await initCommand({ hooks: true });
      const line = `✓ Repository-common hooks directory shared with all worktrees (${hooks})`;
      expect(logs.includes(line)).toBe(shared);
      restores.pop()?.();
      restores.pop()?.();
      restores.pop()?.();
    }
  });

  test("defers to a hook manager and prints what it misses", async () => {
    const root = tempRoot();
    resolveTo({ status: "ok", context: context(root) });
    record(hookManagers, "detectHookManager", () => ({
      name: "husky",
      configPath: ".husky",
    }));
    const coverage = [
      [
        { hook: "pre-commit", missing: [] },
        { hook: "post-merge", missing: [] },
      ],
      [
        { hook: "pre-commit", missing: ["kibi check"] },
        { hook: "post-merge", missing: [] },
      ],
      [
        { hook: "pre-commit", missing: ["kibi check"] },
        { hook: "post-merge", missing: ["kibi sync"] },
      ],
    ];
    record(hookManagers, "hookManagerCoverage", () => coverage.shift());
    record(
      hookManagers,
      "hookManagerSnippet",
      (_name, hooks) => `SNIPPET ${(hooks as string[]).join("+")}`,
    );
    const owner = "Git hooks are managed by husky (.husky)";
    for (let i = 0; i < 3; i++) {
      logs = [];
      await initCommand({ hooks: true });
      expect(logs.slice(0, -4)).toStrictEqual(
        [
          [
            `✓ ${owner}, which already runs Kibi's hook commands; Kibi installed no hooks of its own.`,
          ],
          [
            `! ${owner}; Kibi installed no hooks of its own. .husky does not visibly run Kibi's commands for: pre-commit. Add this (running the same commands through a task runner or script works too), or Kibi enforcement stays OFF for those hooks:\n`,
            "SNIPPET pre-commit",
            "  Print it again with: kibi init --print-hook pre-commit --format husky",
          ],
          [
            `! ${owner}; Kibi installed no hooks of its own. .husky does not visibly run Kibi's commands for: pre-commit, post-merge. Add this (running the same commands through a task runner or script works too), or Kibi enforcement stays OFF for those hooks:\n`,
            "SNIPPET pre-commit+post-merge",
            "  Print it again with: kibi init --print-hook all --format husky",
          ],
        ][i],
      );
    }
    expect(named("hookManagerCoverage")).toStrictEqual([
      ["husky", root],
      ["husky", root],
      ["husky", root],
    ]);
    expect(named("hookManagerSnippet")).toStrictEqual([
      ["husky", ["pre-commit"]],
      ["husky", ["pre-commit", "post-merge"]],
    ]);
    expect(named("installGitHooks")).toStrictEqual([]);
  });
});

describe("initCommand hooks directory containment", () => {
  async function install(ctx: GitRepositoryContext): Promise<string> {
    calls.length = 0;
    errors = [];
    resolveTo({ status: "ok", context: ctx });
    record(hookManagers, "detectHookManager", () => null);
    await initCommand({ hooks: true });
    restores.pop()?.();
    restores.pop()?.();
    restores.pop()?.();
    if (named("installGitHooks").length === 1) return "installed";
    return errorLines()[0]?.startsWith("Warning: ") ? "refused" : "failed";
  }

  const refusal = (ctx: GitRepositoryContext, cause: string) => [
    `Warning: ${cause} (${ctx.effectiveHooksDir}); refusing to install hooks into unrelated directories. Kibi enforcement stays OFF for this repository until the hooks path is repository-managed.`,
  ];

  test("accepts hooks under the common Git directory or the worktree", async () => {
    const root = tempRoot();
    const other = tempRoot();
    mkdirSync(path.join(root, ".git"));
    const base = context(root, { worktreeRoot: other });
    expect(await install(base)).toBe("installed");
    expect(
      await install({ ...base, effectiveHooksDir: path.join(root, ".git") }),
    ).toBe("installed");
    expect(
      await install({
        ...base,
        effectiveHooksDir: path.join(other, "missing", "deeper", "hooks"),
      }),
    ).toBe("installed");
    expect(
      await install({
        ...base,
        effectiveHooksDir: path.join(root, ".git", "..x"),
      }),
    ).toBe("installed");
  });

  test("refuses hooks outside both roots", async () => {
    const root = tempRoot();
    const other = tempRoot();
    mkdirSync(path.join(root, ".git"));
    const parent = context(root, {
      worktreeRoot: other,
      effectiveHooksDir: root,
    });
    expect(await install(parent)).toBe("refused");
    expect(errorLines()).toStrictEqual(
      refusal(
        parent,
        "The Git hooks directory resolves outside this repository (for example through a symlink)",
      ),
    );
    const configured = { ...parent, hooksPathConfig: "/elsewhere" };
    expect(await install(configured)).toBe("refused");
    expect(errorLines()).toStrictEqual(
      refusal(configured, "core.hooksPath points outside this repository"),
    );
  });

  test("resolves a missing common directory by its real parent", async () => {
    const root = tempRoot();
    const other = tempRoot();
    mkdirSync(path.join(root, "hooks"));
    expect(
      await install(
        context(other, {
          commonGitDir: path.join(root, "missing-git"),
          effectiveHooksDir: path.join(root, "hooks"),
        }),
      ),
    ).toBe("refused");
  });

  test("treats a path through a file as missing", async () => {
    const root = tempRoot();
    writeFileSync(path.join(root, "file"), "x");
    expect(
      await install(
        context(root, { effectiveHooksDir: path.join(root, "file", "hooks") }),
      ),
    ).toBe("installed");
  });

  test("refuses a dangling symlink and any unresolvable root", async () => {
    const root = tempRoot();
    mkdirSync(path.join(root, ".git"));
    symlinkSync(path.join(root, "nowhere"), path.join(root, ".git", "link"));
    const dangling = context(root, {
      effectiveHooksDir: path.join(root, ".git", "link", "hooks"),
    });
    expect(await install(dangling)).toBe("refused");
    const good = path.join(root, ".git", "hooks");
    const bad = path.join(root, ".git", "link", "x");
    expect(
      await install(
        context(root, { commonGitDir: bad, effectiveHooksDir: good }),
      ),
    ).toBe("refused");
    expect(
      await install(
        context(root, { worktreeRoot: bad, effectiveHooksDir: good }),
      ),
    ).toBe("refused");
    expect(errorLines()).toHaveLength(1);
  });

  test("refuses when a path cannot be read", async () => {
    const root = tempRoot();
    mkdirSync(path.join(root, ".git", "hooks"), { recursive: true });
    const hooks = path.join(root, ".git", "hooks");
    const realNative = realpathSync.native;
    const realLstat = fs.lstatSync;
    let denyRealpath = "";
    let denyLstat = "";
    const deny = (code: string) => Object.assign(new Error(code), { code });
    track(
      spyOn(realpathSync, "native").mockImplementation(((p: string) => {
        if (p === denyRealpath) throw deny("EACCES");
        if (denyRealpath === "*") throw deny("ENOENT");
        return realNative(p);
      }) as never),
    );
    track(
      spyOn(fs, "lstatSync").mockImplementation(((p: string) => {
        if (p === denyLstat) throw deny("EACCES");
        if (denyLstat === "*") throw deny("ENOENT");
        if (denyLstat === "ENOTDIR") throw deny("ENOTDIR");
        return realLstat(p);
      }) as never),
    );
    denyRealpath = hooks;
    expect(await install(context(root))).toBe("refused");
    const missing = path.join(hooks, "missing");
    denyRealpath = "";
    denyLstat = missing;
    expect(await install(context(root, { effectiveHooksDir: missing }))).toBe(
      "refused",
    );
    denyLstat = "ENOTDIR";
    expect(await install(context(root, { effectiveHooksDir: missing }))).toBe(
      "installed",
    );
    denyRealpath = "*";
    denyLstat = "*";
    expect(await install(context(root))).toBe("refused");
  });
});

describe("initCommand setup choices", () => {
  const RECORDED =
    "✓ Recorded Kibi setup choices in .kb/setup.json (autoSync: false, prepareHooks: true, agentInstructions: false, ciGate: true)";

  test("explicit flags win over recorded choices and only they are recorded", async () => {
    const root = tempRoot();
    resolveTo({ status: "ok", context: context(root) });
    written = ".kb/setup.json";
    await initCommand({ autoSync: false, ciGate: true });
    expect(named("readSetupChoices")).toStrictEqual([[root]]);
    expect(named("writeSetupChoices")).toStrictEqual([
      [root, { autoSync: false, ciGate: true }],
    ]);
    expect(logs).toContain(RECORDED);
    expect(named("scaffoldCheckWorkflow")).toStrictEqual([[root]]);
    expect(named("writeAgentInstructions")).toStrictEqual([]);
  });

  test("each explicit flag overrides its own recorded choice", async () => {
    const root = tempRoot();
    resolveTo({ status: "ok", context: context(root) });
    recordedChoices = {
      ...recordedChoices,
      autoSync: false,
      prepareHooks: false,
      ciGate: true,
    };
    written = ".kb/setup.json";
    await initCommand({ prepareHooks: true, agentInstructions: true });
    expect(named("writeSetupChoices")).toStrictEqual([
      [root, { prepareHooks: true, agentInstructions: true }],
    ]);
    expect(logs).toContain(
      "✓ Recorded Kibi setup choices in .kb/setup.json (autoSync: false, prepareHooks: true, agentInstructions: true, ciGate: true)",
    );
    expect(named("writeAgentInstructions")).toStrictEqual([[root, false]]);
    expect(named("reportAgentInstructions")).toStrictEqual([["instructions"]]);
    expect(named("scaffoldCheckWorkflow")).toStrictEqual([[root]]);
  });

  test("recorded choices apply when no flag is given", async () => {
    const root = tempRoot();
    resolveTo({ status: "ok", context: context(root) });
    recordedChoices = {
      ...recordedChoices,
      agentInstructions: true,
      ciGate: false,
    };
    await initCommand({});
    expect(named("writeSetupChoices")).toStrictEqual([[root, {}]]);
    expect(logs.some((line) => line.startsWith("✓ Recorded"))).toBe(false);
    expect(named("writeAgentInstructions")).toStrictEqual([[root, false]]);
    expect(named("scaffoldCheckWorkflow")).toStrictEqual([]);
  });

  test("a repository with no recorded choices records every choice", async () => {
    const root = tempRoot();
    resolveTo({ status: "ok", context: context(root) });
    recordedChoices = {
      ...recordedChoices,
      source: "defaults",
    } as setupChoices.ResolvedSetupChoices;
    await initCommand({ ciGate: true });
    expect(named("writeSetupChoices")).toStrictEqual([
      [
        root,
        {
          autoSync: true,
          prepareHooks: true,
          agentInstructions: false,
          ciGate: true,
        },
      ],
    ]);
  });

  test("a failed write is a warning and the run continues", async () => {
    const root = tempRoot();
    resolveTo({ status: "ok", context: context(root) });
    record(setupChoices, "writeSetupChoices", () => {
      throw new Error("read-only");
    });
    expect(await initCommand({ ciGate: true })).toStrictEqual({ exitCode: 0 });
    expect(errorLines()).toStrictEqual([
      "Warning: could not record Kibi setup choices (read-only); this run used them without recording.",
    ]);
    expect(logs.some((line) => line.startsWith("✓ Recorded"))).toBe(false);
    expect(named("scaffoldCheckWorkflow")).toStrictEqual([[root]]);
  });
});

describe("initCommand prepare script", () => {
  const ADDED =
    "✓ Added Kibi's hook install to the package.json prepare script, so every install of this repository's dependencies installs the hooks";
  const UPDATED =
    "✓ Updated Kibi's hook install in the package.json prepare script so it finds @getkibi/cli or kibi-cli, also in a subfolder or workspace member";
  const REMOVED =
    "✓ Removed Kibi's hook install from the package.json prepare script (prepareHooks: false)";
  const NO_PACKAGE =
    "  No package.json at the repository root: each clone installs Kibi's hooks with 'kibi init'.";
  const UNREADABLE =
    "Warning: package.json could not be parsed; Kibi's hook install was not added to its prepare script.";

  test("reports each prepare script outcome", async () => {
    const root = tempRoot();
    resolveTo({ status: "ok", context: context(root) });
    record(hookManagers, "detectHookManager", () => null);
    const cases: Array<[string, boolean, string[], string[]]> = [
      ["added", true, [ADDED], []],
      ["updated", true, [UPDATED], []],
      ["appended", true, [ADDED], []],
      ["removed", false, [REMOVED], []],
      ["no-package-json", true, [NO_PACKAGE], []],
      ["no-package-json", false, [], []],
      ["unreadable-package-json", true, [], [UNREADABLE]],
      ["present", true, [], []],
      ["absent", false, [], []],
    ];
    for (const [outcome, enabled, extraLogs, extraErrors] of cases) {
      logs = [];
      errors = [];
      calls.length = 0;
      prepare = outcome;
      recordedChoices = { ...recordedChoices, prepareHooks: enabled };
      await initCommand({ hooks: true });
      expect(named("syncPrepareScript")).toStrictEqual([[root, enabled]]);
      expect(logs).toStrictEqual([...extraLogs, ...DONE, BOOTSTRAP, DOCTOR]);
      expect(errorLines()).toStrictEqual(extraErrors);
    }
  });

  test("runs after a refused hooks directory", async () => {
    const outside = tempRoot();
    const root = tempRoot();
    resolveTo({
      status: "ok",
      context: context(root, { effectiveHooksDir: path.join(outside, "h") }),
    });
    record(hookManagers, "detectHookManager", () => null);
    await initCommand({ hooks: true });
    expect(named("installGitHooks")).toStrictEqual([]);
    expect(named("syncPrepareScript")).toStrictEqual([[root, true]]);
  });

  test("leaves the prepare script to a hook manager", async () => {
    const root = tempRoot();
    resolveTo({ status: "ok", context: context(root) });
    record(hookManagers, "detectHookManager", () => ({
      name: "husky",
      configPath: ".husky",
    }));
    record(hookManagers, "hookManagerCoverage", () => []);
    await initCommand({ hooks: true });
    expect(named("syncPrepareScript")).toStrictEqual([]);
  });

  test("is untouched unless hooks are requested", async () => {
    const root = tempRoot();
    resolveTo({ status: "ok", context: context(root) });
    await initCommand({});
    expect(named("syncPrepareScript")).toStrictEqual([]);
  });
});

describe("initCommand telemetry categories and level guard", () => {
  let categories: ReturnType<
    typeof spyOn<typeof telemetry, "noteCliErrorCategory">
  >;
  beforeEach(() => {
    // Not called through: a note left behind would reach the next test file.
    categories = track(
      spyOn(telemetry, "noteCliErrorCategory").mockImplementation(() => {}),
    );
  });
  const noted = () => categories.mock.calls.map(([category]) => category);
  const recordLevel = (root: string, level: unknown) =>
    writeFileSync(
      path.join(root, "package.json"),
      JSON.stringify({ name: "app", kibi: { level } }),
    );
  const REFUSAL = (recorded: string, requested: string) =>
    `Error: this project already records Kibi level '${recorded}' in kibi.level in package.json. Changing the Kibi level is the person's decision: run 'kibi init --level ${requested}' at a terminal, or pass --change-level if the person explicitly asked to change it.`;

  test("each refusal names its category", async () => {
    resolveTo({ status: "not-a-repository" });
    await initCommand({ level: "prove" });
    await initCommand({ badgeOnly: true });
    restores.pop()?.();
    restores.pop()?.();
    resolveTo({ status: "git-refused", reason: "x" });
    await initCommand({});
    restores.pop()?.();
    restores.pop()?.();
    resolveTo({ status: "unsupported", reason: "x" });
    await initCommand({});
    expect(noted()).toStrictEqual([
      "INVALID_LEVEL",
      "INVALID_OPTIONS",
      "GIT_REPOSITORY_UNREADABLE",
      "UNSUPPORTED_REPOSITORY",
    ]);
  });

  test("a legacy branch store and a setup failure name their category", async () => {
    const root = tempRoot();
    resolveTo(
      { status: "ok", context: context(root) },
      {
        gitBranch: "feat",
        kbBranch: "old",
        storePath: "/s",
        kind: "legacy_compat",
        migrationRequired: true,
      },
    );
    await initCommand({});
    expect(noted()).toStrictEqual(["LEGACY_BRANCH_STORAGE"]);
    restores.pop()?.();
    restores.pop()?.();
    resolveTo({ status: "ok", context: context(root) });
    failOn = "updateGitIgnore";
    await initCommand({});
    expect(noted()).toStrictEqual(["LEGACY_BRANCH_STORAGE", "INIT_FAILED"]);
  });

  test("a level with surrounding blanks or capitals is a level", async () => {
    resolveTo({ status: "ok", context: context(tempRoot()) });
    expect(await initCommand({ level: "  Remember " })).toStrictEqual({
      exitCode: 0,
    });
    expect(noted()).toStrictEqual([]);
  });

  test("refuses to change a recorded level without a terminal or --change-level", async () => {
    const root = tempRoot();
    recordLevel(root, "test");
    resolveTo({ status: "ok", context: context(root) });
    expect(await initCommand({ level: " REMEMBER " })).toStrictEqual({
      exitCode: 1,
    });
    expect(errorLines()).toStrictEqual([REFUSAL("test", "remember")]);
    expect(noted()).toStrictEqual(["LEVEL_CHANGE_REQUIRES_CONFIRMATION"]);
    expect(named("createKbDirectoryStructure")).toStrictEqual([]);
    expect(named("settleKibiLevel")).toStrictEqual([]);
  });

  test("names the setting file the level is recorded in", async () => {
    const root = tempRoot();
    mkdirSync(path.join(root, ".kb"));
    writeFileSync(
      path.join(root, ".kb", "setup.json"),
      JSON.stringify({ level: "remember" }),
    );
    resolveTo({ status: "ok", context: context(root) });
    expect(await initCommand({ level: "test" })).toStrictEqual({ exitCode: 1 });
    expect(errorLines()).toStrictEqual([
      REFUSAL("remember", "test").replace(
        "kibi.level in package.json",
        "level in .kb/setup.json",
      ),
    ]);
  });

  test("lets the same level, an unrecorded level or an invalid record through", async () => {
    const root = tempRoot();
    resolveTo({ status: "ok", context: context(root) });
    // Nothing recorded: the default level is not a decision to protect.
    expect(await initCommand({ level: "remember" })).toStrictEqual({
      exitCode: 0,
    });
    recordLevel(root, "remember");
    expect(await initCommand({ level: "remember" })).toStrictEqual({
      exitCode: 0,
    });
    recordLevel(root, "bogus");
    expect(await initCommand({ level: "remember" })).toStrictEqual({
      exitCode: 0,
    });
    expect(errors).toStrictEqual([]);
    expect(noted()).toStrictEqual([]);
  });

  test("a terminal can ask, so the recorded level is settled there", async () => {
    const root = tempRoot();
    recordLevel(root, "test");
    resolveTo({ status: "ok", context: context(root) });
    track(spyOn(initLevel, "initCanAsk").mockReturnValue(true));
    expect(await initCommand({ level: "remember" })).toStrictEqual({
      exitCode: 0,
    });
    expect(named("settleKibiLevel")).toStrictEqual([[root, "remember", true]]);
  });

  test("--change-level passes the decision on to the settlement", async () => {
    const root = tempRoot();
    recordLevel(root, "test");
    resolveTo({ status: "ok", context: context(root) });
    expect(
      await initCommand({ level: "remember", changeLevel: true }),
    ).toStrictEqual({ exitCode: 0 });
    expect(named("settleKibiLevel")).toStrictEqual([
      [root, "remember", false, undefined, { changeLevel: true }],
    ]);
    calls.length = 0;
    expect(
      await initCommand({ level: "remember", changeLevel: false }),
    ).toStrictEqual({ exitCode: 1 });
  });

  test("a settlement that refuses ends the run with its reason", async () => {
    const root = tempRoot();
    resolveTo({ status: "ok", context: context(root) });
    levelError = "the level needs the person";
    expect(await initCommand({})).toStrictEqual({ exitCode: 1 });
    expect(errorLines()).toStrictEqual(["Error: the level needs the person"]);
    expect(noted()).toStrictEqual(["LEVEL_CHANGE_REQUIRES_CONFIRMATION"]);
    expect(logs).toStrictEqual([]);
  });

  test("a settlement warning is printed, and only when there is one", async () => {
    const root = tempRoot();
    resolveTo({ status: "ok", context: context(root) });
    const warnings: unknown[][] = [];
    track(
      spyOn(console, "warn").mockImplementation((...args) => {
        warnings.push(args);
      }),
    );
    await initCommand({});
    expect(warnings).toStrictEqual([]);
    levelWarning = "the level is the default";
    await initCommand({});
    expect(warnings).toStrictEqual([["the level is the default"]]);
  });

  test("agent instructions are told when the repository has no Git", async () => {
    const root = tempRoot();
    recordedChoices = { ...recordedChoices, agentInstructions: true };
    resolveTo({ status: "ok", context: context(root) });
    await initCommand({});
    expect(named("writeAgentInstructions")).toStrictEqual([[root, false]]);
    calls.length = 0;
    restores.pop()?.();
    restores.pop()?.();
    resolveTo(
      { status: "ok", context: context(root) },
      {
        gitBranch: "main",
        kbBranch: "main",
        storePath: "/s",
        kind: "exact",
        migrationRequired: false,
        noGit: { notice: "Use Git." },
      },
    );
    await initCommand({});
    expect(named("writeAgentInstructions")).toStrictEqual([[root, true]]);
  });
});
