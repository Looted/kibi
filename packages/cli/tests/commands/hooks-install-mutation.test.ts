import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { execSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import * as hookManagers from "../../src/commands/hook-managers.js";
import {
  KIBI_PREPARE_COMMAND,
  hasEarlierKibiPrepareStep,
  hasKibiPrepareScript,
  hooksInstallCommand,
  installScriptName,
  syncPrepareScript,
  usesYarnBerry,
} from "../../src/commands/hooks-install.js";
import * as initHelpers from "../../src/commands/init-helpers.js";
import * as telemetry from "../../src/usage-telemetry.js";
import { finishCliTelemetry } from "../../src/usage-telemetry.js";
import * as gitContext from "../../src/utils/git-repository-context.js";
import type { GitRepositoryContext } from "../../src/utils/git-repository-context.js";
import * as mergeDriver from "../../src/utils/merge-driver-setup.js";
import {
  createTempDir,
  removeTempDir,
} from "../helpers/in-process-workspace.js";

// A refusal notes its category for the exit event; drain it as the CLI's
// exit does, so it never reaches the next test file in this process.
afterEach(async () => {
  await finishCliTelemetry({
    commandPath: undefined,
    packageVersion: "0.0.0",
    startedAt: new Date(),
    exitCode: 0,
  });
});

const roots: string[] = [];
const restores: Array<() => void> = [];
let logs: string[] = [];
let errors: string[] = [];

function track<T extends { mockRestore(): void }>(spy: T): T {
  restores.push(() => spy.mockRestore());
  return spy;
}

beforeEach(() => {
  logs = [];
  errors = [];
  track(
    spyOn(console, "log").mockImplementation((...args) => {
      logs.push(args.map(String).join(" "));
    }),
  );
  track(
    spyOn(console, "error").mockImplementation((...args) => {
      errors.push(args.map(String).join(" "));
    }),
  );
});

afterEach(() => {
  for (const restore of restores.splice(0).reverse()) restore();
  for (const root of roots.splice(0)) removeTempDir(root);
});

function tempRoot(): string {
  const root = realpathSync(createTempDir("kibi-hooks-install-"));
  roots.push(root);
  return root;
}

const pkg = (root: string) =>
  JSON.parse(readFileSync(path.join(root, "package.json")).toString());

function withPackage(content: string): string {
  const root = tempRoot();
  writeFileSync(path.join(root, "package.json"), content);
  return root;
}

describe("syncPrepareScript", () => {
  test("never creates a package.json", () => {
    const root = tempRoot();
    expect(syncPrepareScript(root, true)).toBe("no-package-json");
    expect(syncPrepareScript(root, false)).toBe("no-package-json");
    expect(existsSync(path.join(root, "package.json"))).toBe(false);
  });

  test("leaves a package.json it cannot parse", () => {
    for (const content of ["{", "[]", "null", "1"]) {
      const root = withPackage(content);
      expect(syncPrepareScript(root, true)).toBe("unreadable-package-json");
      expect(readFileSync(path.join(root, "package.json")).toString()).toBe(
        content,
      );
    }
  });

  test("adds the step to a missing or blank prepare script", () => {
    for (const scripts of [undefined, null, [], "x", {}, { prepare: " " }]) {
      const root = withPackage(
        `${JSON.stringify({ name: "x", scripts }, null, 2)}\n`,
      );
      expect(syncPrepareScript(root, true)).toBe("added");
      expect(pkg(root)).toStrictEqual({
        name: "x",
        scripts: { prepare: KIBI_PREPARE_COMMAND },
      });
    }
  });

  test("appends after an existing step and keeps the file layout", () => {
    const root = withPackage(
      '{\n\t"scripts": {\n\t\t"prepare": "husky",\n\t\t"test": "t"\n\t}\n}\n',
    );
    expect(syncPrepareScript(root, true)).toBe("appended");
    expect(readFileSync(path.join(root, "package.json")).toString()).toBe(
      `{\n\t"scripts": {\n\t\t"test": "t",\n\t\t"prepare": ${JSON.stringify(`husky && ${KIBI_PREPARE_COMMAND}`)}\n\t}\n}\n`,
    );
    expect(syncPrepareScript(root, true)).toBe("present");
  });

  test("recognizes every form of the step", () => {
    for (const prepare of [
      "kibi hooks install",
      "npx  kibi   hooks install --quiet",
      "kibi hooks  install",
      "node x.js && node -e \"spawn([b,'hooks', 'install'])\"",
    ]) {
      const root = withPackage(JSON.stringify({ scripts: { prepare } }));
      expect(syncPrepareScript(root, true)).toBe("present");
      expect(hasKibiPrepareScript(root)).toBe(true);
    }
    for (const prepare of ["xkibi hooks install", "kibi hooks installer"]) {
      const root = withPackage(JSON.stringify({ scripts: { prepare } }));
      expect(hasKibiPrepareScript(root)).toBe(false);
      expect(syncPrepareScript(root, false)).toBe("absent");
    }
  });

  test("rewrites a step an earlier release wrote, which looked for one package name", () => {
    const loopOverBothNames = `node -e "let b;for(const n of['@getkibi/cli','kibi-cli'])try{b=require.resolve(n+'/bin/kibi');break}catch{}if(!b)process.exit(0);require('child_process').spawnSync(process.execPath,[b,'hooks','install','--quiet'],{stdio:'inherit'})"`;
    const oneName = (name: string) =>
      `node -e "let b;try{b=require.resolve('${name}/bin/kibi')}catch{process.exit(0)}require('child_process').spawnSync(process.execPath,[b,'hooks','install','--quiet'],{stdio:'inherit'})"`;
    for (const earlier of [
      loopOverBothNames,
      oneName("kibi-cli"),
      oneName("@getkibi/cli"),
    ]) {
      const root = withPackage(
        `${JSON.stringify({ scripts: { prepare: `husky && ${earlier}`, test: "t" } }, null, 2)}\n`,
      );
      expect(syncPrepareScript(root, true)).toBe("updated");
      expect(pkg(root)).toStrictEqual({
        scripts: { prepare: `husky && ${KIBI_PREPARE_COMMAND}`, test: "t" },
      });
      expect(syncPrepareScript(root, true)).toBe("present");
    }
  });

  test("keeps the prepare command whole when steps split on &&", () => {
    expect(KIBI_PREPARE_COMMAND.includes("&&")).toBe(false);
  });

  test("the prepare command runs the CLI under either name, also from a workspace member", () => {
    const fakeCli = (dir: string, name: string, log: string) => {
      const pkgDir = path.join(dir, "node_modules", ...name.split("/"));
      mkdirSync(path.join(pkgDir, "bin"), { recursive: true });
      writeFileSync(
        path.join(pkgDir, "package.json"),
        JSON.stringify({ name, version: "1.0.0" }),
      );
      writeFileSync(
        path.join(pkgDir, "bin", "kibi"),
        `require("fs").appendFileSync(${JSON.stringify(log)}, ${JSON.stringify(name)} + " " + process.argv.slice(2).join(" ") + "\\n");\n`,
      );
    };
    const run = (cwd: string) =>
      execSync(KIBI_PREPARE_COMMAND, { cwd, stdio: "pipe" });

    const legacy = withPackage("{}");
    const legacyLog = path.join(legacy, "calls.log");
    fakeCli(legacy, "kibi-cli", legacyLog);
    run(legacy);
    expect(readFileSync(legacyLog, "utf8")).toBe(
      "kibi-cli hooks install --quiet\n",
    );

    const workspace = withPackage("{}");
    execSync("git init -q", { cwd: workspace });
    const member = path.join(workspace, "packages", "app");
    mkdirSync(member, { recursive: true });
    writeFileSync(path.join(member, "package.json"), "{}");
    execSync("git add -A", { cwd: workspace });
    const memberLog = path.join(workspace, "calls.log");
    fakeCli(member, "@getkibi/cli", memberLog);
    run(workspace);
    expect(readFileSync(memberLog, "utf8")).toBe(
      "@getkibi/cli hooks install --quiet\n",
    );

    // Without the CLI (a production install) the step does nothing.
    const bare = withPackage("{}");
    run(bare);
    expect(existsSync(path.join(bare, "calls.log"))).toBe(false);
  });

  test("removes only the Kibi step and drops an empty script", () => {
    const root = withPackage(
      JSON.stringify({
        scripts: {
          prepare: ` husky &&  && ${KIBI_PREPARE_COMMAND} && build `,
          test: "t",
        },
      }),
    );
    expect(syncPrepareScript(root, false)).toBe("removed");
    expect(pkg(root).scripts).toStrictEqual({
      test: "t",
      prepare: "husky && build",
    });
    expect(syncPrepareScript(root, false)).toBe("absent");
    const only = withPackage(
      JSON.stringify({ scripts: { prepare: "kibi hooks install", a: "b" } }),
    );
    expect(syncPrepareScript(only, false)).toBe("removed");
    expect(pkg(only)).toStrictEqual({ scripts: { a: "b" } });
  });

  test("a non-string prepare script counts as missing", () => {
    const root = withPackage(JSON.stringify({ scripts: { prepare: 1 } }));
    expect(syncPrepareScript(root, false)).toBe("absent");
    expect(syncPrepareScript(root, true)).toBe("added");
    expect(pkg(root).scripts).toStrictEqual({ prepare: KIBI_PREPARE_COMMAND });
  });
});

describe("Yarn 2 or newer", () => {
  test("is detected from .yarnrc.yml or the packageManager field", () => {
    const rc = withPackage("{}");
    writeFileSync(path.join(rc, ".yarnrc.yml"), "nodeLinker: pnp\n");
    expect(usesYarnBerry(rc)).toBe(true);
    for (const [packageManager, berry] of [
      ["yarn@4.5.0", true],
      ["yarn@2.0.0", true],
      ["yarn@10.0.0", true],
      ["yarn@1.22.22", false],
      ["pnpm@9.0.0", false],
    ] as const) {
      const root = withPackage(JSON.stringify({ packageManager }));
      expect(usesYarnBerry(root)).toBe(berry);
      expect(installScriptName(root)).toBe(berry ? "postinstall" : "prepare");
    }
    expect(usesYarnBerry(withPackage("{"))).toBe(false);
    expect(usesYarnBerry(tempRoot())).toBe(false);
  });

  test("a manifest the caller passes decides over the file, and only a string field counts", () => {
    const npmRoot = withPackage(
      JSON.stringify({ packageManager: "npm@10.0.0" }),
    );
    expect(usesYarnBerry(npmRoot, { packageManager: "yarn@4.5.0" })).toBe(true);
    expect(installScriptName(npmRoot, { packageManager: "yarn@4.5.0" })).toBe(
      "postinstall",
    );
    const berryRoot = withPackage(
      JSON.stringify({ packageManager: "yarn@4.5.0" }),
    );
    expect(usesYarnBerry(berryRoot, {})).toBe(false);
    expect(usesYarnBerry(berryRoot, { packageManager: "pnpm@9.0.0" })).toBe(
      false,
    );
    // An array reads as its text, which names Yarn 4, but is no string.
    expect(usesYarnBerry(npmRoot, { packageManager: ["yarn@4.5.0"] })).toBe(
      false,
    );
    for (const packageManager of [
      "xyarn@4.5.0",
      " yarn@4.5.0",
      "npm yarn@4.5.0",
    ])
      expect(usesYarnBerry(npmRoot, { packageManager })).toBe(false);
  });

  test("reads the manifest it is given, not the file", () => {
    expect(usesYarnBerry(tempRoot(), { packageManager: "yarn@4.5.0" })).toBe(
      true,
    );
    const root = withPackage(JSON.stringify({ packageManager: "yarn@4.5.0" }));
    expect(usesYarnBerry(root, { packageManager: "pnpm@9.0.0" })).toBe(false);
    expect(usesYarnBerry(root, {})).toBe(false);
  });

  test("takes only a text packageManager that starts with yarn@2 or newer", () => {
    for (const packageManager of [
      ["yarn@4.5.0"],
      { toString: () => "yarn@4.5.0" },
      "corepack-yarn@4.5.0",
      " yarn@4.5.0",
      "yarn@4",
      4,
    ] as const) {
      const root = withPackage(JSON.stringify({ packageManager }));
      expect(usesYarnBerry(root)).toBe(false);
      expect(usesYarnBerry(tempRoot(), { packageManager })).toBe(false);
    }
  });

  test("puts the Kibi step in postinstall, which Yarn 2 runs instead of prepare", () => {
    const root = withPackage(
      JSON.stringify({
        packageManager: "yarn@4.5.0",
        scripts: { prepare: "build" },
      }),
    );
    expect(syncPrepareScript(root, true)).toBe("added");
    expect(pkg(root).scripts).toStrictEqual({
      prepare: "build",
      postinstall: KIBI_PREPARE_COMMAND,
    });
    expect(hasKibiPrepareScript(root)).toBe(true);
    expect(syncPrepareScript(root, false)).toBe("removed");
    expect(pkg(root).scripts).toStrictEqual({ prepare: "build" });
  });
});

describe("hasKibiPrepareScript", () => {
  test("is false without a readable string prepare script", () => {
    expect(hasKibiPrepareScript(tempRoot())).toBe(false);
    for (const content of [
      "{",
      "null",
      "{}",
      '{"scripts":{"prepare":1}}',
      '{"scripts":{"prepare":["kibi hooks install"]}}',
    ]) {
      expect(hasKibiPrepareScript(withPackage(content))).toBe(false);
    }
  });
});

describe("hasEarlierKibiPrepareStep", () => {
  test("recognizes every command earlier releases wrote", () => {
    const writes = [
      "node -e \"let b;for(const n of['@getkibi/cli','kibi-cli'])try{b=require.resolve(n+'/bin/kibi');break}catch{}if(!b)process.exit(0);require('child_process').spawnSync(process.execPath,[b,'hooks','install','--quiet'],{stdio:'inherit'})\"",
      "node -e \"let b;try{b=require.resolve('kibi-cli/bin/kibi')}catch{process.exit(0)}require('child_process').spawnSync(process.execPath,[b,'hooks','install','--quiet'],{stdio:'inherit'})\"",
      "node -e \"let b;try{b=require.resolve('@getkibi/cli/bin/kibi')}catch{process.exit(0)}require('child_process').spawnSync(process.execPath,[b,'hooks','install','--quiet'],{stdio:'inherit'})\"",
    ];
    for (const earlier of writes) {
      const root = withPackage(
        JSON.stringify({ scripts: { prepare: earlier } }),
      );
      expect(hasEarlierKibiPrepareStep(root)).toBe(true);
      expect(syncPrepareScript(root, true)).toBe("updated");
      expect(pkg(root).scripts.prepare).toBe(KIBI_PREPARE_COMMAND);
    }
  });

  test("is true only for a one-name step an earlier release wrote", () => {
    const earlier = `node -e "let b;try{b=require.resolve('kibi-cli/bin/kibi')}catch{process.exit(0)}require('child_process').spawnSync(process.execPath,[b,'hooks','install','--quiet'],{stdio:'inherit'})"`;
    expect(
      hasEarlierKibiPrepareStep(
        withPackage(
          JSON.stringify({ scripts: { prepare: `husky && ${earlier}` } }),
        ),
      ),
    ).toBe(true);
    expect(
      hasEarlierKibiPrepareStep(
        withPackage(
          JSON.stringify({ scripts: { prepare: KIBI_PREPARE_COMMAND } }),
        ),
      ),
    ).toBe(false);
    expect(
      hasEarlierKibiPrepareStep(
        withPackage(
          JSON.stringify({
            scripts: {
              prepare: `node -e "let b;for(const n of['@getkibi/cli','kibi-cli'])try{b=require.resolve(n+'/bin/kibi');break}catch{}if(!b)process.exit(0);require('child_process').spawnSync(process.execPath,[b,'hooks','install','--quiet'],{stdio:'inherit'})"`,
            },
          }),
        ),
      ),
    ).toBe(true);
    expect(hasEarlierKibiPrepareStep(tempRoot())).toBe(false);
    for (const content of ["{", "{}", '{"scripts":{"prepare":1}}']) {
      expect(hasEarlierKibiPrepareStep(withPackage(content))).toBe(false);
    }
  });
});

describe("hooksInstallCommand", () => {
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

  let cwd: string;
  let resolution: unknown;
  let manager: unknown;
  let managed: boolean;
  let installed: Array<{ hook: string; result: string }>;
  let installs: unknown[][];
  let detects: unknown[][];
  let driver: mergeDriver.MergeDriverOutcome;
  let drivers: string[];

  beforeEach(() => {
    cwd = tempRoot();
    driver = { status: "unavailable" };
    drivers = [];
    track(
      spyOn(mergeDriver, "setMergeDriver").mockImplementation((root) => {
        drivers.push(root);
        return driver;
      }),
    );
    resolution = { status: "not-a-repository" };
    manager = null;
    managed = true;
    installed = [];
    installs = [];
    detects = [];
    track(spyOn(process, "cwd").mockReturnValue(cwd));
    track(
      spyOn(gitContext, "resolveGitRepository").mockImplementation(((
        from: string,
      ) => {
        expect(from).toBe(cwd);
        return resolution;
      }) as never),
    );
    track(
      spyOn(hookManagers, "detectHookManager").mockImplementation(((
        ...args: unknown[]
      ) => {
        detects.push(args);
        return manager;
      }) as never),
    );
    track(
      spyOn(initHelpers, "isRepositoryManagedHooksDir").mockImplementation(
        () => managed,
      ),
    );
    track(
      spyOn(initHelpers, "installGitHooks").mockImplementation(((
        ...args: unknown[]
      ) => {
        installs.push(args);
        (args[1] as { log?: (m: string) => void }).log?.("note");
        return installed;
      }) as never),
    );
  });

  function initialized(overrides: Partial<GitRepositoryContext> = {}) {
    const ctx = context(cwd, overrides);
    mkdirSync(path.join(cwd, ".kb"));
    writeFileSync(path.join(cwd, ".kb", "manifest.json"), "{}");
    resolution = { status: "ok", context: ctx };
    return ctx;
  }

  test("does nothing in CI when quiet, whatever the CI value", async () => {
    for (const CI of ["true", "1", "yes"]) {
      expect(await hooksInstallCommand({ quiet: true }, { CI })).toStrictEqual({
        exitCode: 0,
        outcome: "ci",
      });
    }
    for (const CI of [undefined, "", "0", "false"]) {
      expect((await hooksInstallCommand({ quiet: true }, { CI })).outcome).toBe(
        "not-a-repository",
      );
    }
    expect((await hooksInstallCommand({}, { CI: "true" })).outcome).toBe(
      "not-a-repository",
    );
    // A quiet install says nothing; an explicit one is refused on stderr.
    expect(logs).toStrictEqual([]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toStartWith("Error [GIT_REQUIRED]: kibi hooks install");
  });

  test("reads the process environment by default", async () => {
    const previous = process.env.CI;
    try {
      process.env.CI = "true";
      expect((await hooksInstallCommand({ quiet: true })).outcome).toBe("ci");
    } finally {
      if (previous === undefined) Reflect.deleteProperty(process.env, "CI");
      else process.env.CI = previous;
    }
    expect(await hooksInstallCommand()).toStrictEqual({
      exitCode: 1,
      outcome: "not-a-repository",
    });
  });

  test("outside a work tree it fails unless quiet", async () => {
    expect(await hooksInstallCommand({}, {})).toStrictEqual({
      exitCode: 1,
      outcome: "not-a-repository",
    });
    expect(await hooksInstallCommand({ quiet: true }, {})).toStrictEqual({
      exitCode: 0,
      outcome: "not-a-repository",
    });
    expect(logs).toStrictEqual([]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toStartWith("Error [GIT_REQUIRED]: kibi hooks install");
  });

  test("a work tree Git cannot resolve is reported unless quiet", async () => {
    // A `.git` entry: the boundary lets the command report its own cause.
    mkdirSync(path.join(process.cwd(), ".git"));
    const noted = track(spyOn(telemetry, "noteCliErrorCategory"));
    expect(await hooksInstallCommand({}, {})).toStrictEqual({
      exitCode: 1,
      outcome: "not-a-repository",
    });
    expect(logs).toStrictEqual(["No Git work tree here; no hooks to install."]);
    expect(errors).toStrictEqual([]);
    expect(noted.mock.calls).toStrictEqual([["GIT_REQUIRED"]]);
  });

  test("before kibi init it fails unless quiet", async () => {
    resolution = { status: "ok", context: context(cwd) };
    mkdirSync(path.join(cwd, ".kb"));
    const noted = track(spyOn(telemetry, "noteCliErrorCategory"));
    expect(await hooksInstallCommand({}, {})).toStrictEqual({
      exitCode: 1,
      outcome: "not-initialized",
    });
    expect(await hooksInstallCommand({ quiet: true }, {})).toStrictEqual({
      exitCode: 0,
      outcome: "not-initialized",
    });
    expect(logs).toStrictEqual([
      "Kibi is not initialized in this repository; run 'kibi init' first.",
    ]);
    expect(detects).toStrictEqual([]);
    expect(noted.mock.calls).toStrictEqual([
      ["KIBI_NOT_INITIALIZED"],
      ["KIBI_NOT_INITIALIZED"],
    ]);
  });

  test("leaves the hooks to a hook manager", async () => {
    const ctx = initialized({ hooksPathConfig: ".husky" });
    manager = { name: "husky", configPath: ".husky" };
    expect(await hooksInstallCommand({}, {})).toStrictEqual({
      exitCode: 0,
      outcome: "hook-manager",
    });
    expect(detects).toStrictEqual([[cwd, ctx.effectiveHooksDir, ".husky"]]);
    expect(logs).toStrictEqual([
      "Git hooks are managed by husky (.husky); Kibi installs none of its own. 'kibi doctor' checks that husky runs Kibi's commands.",
    ]);
    expect(installs).toStrictEqual([]);
  });

  test("refuses a hooks directory outside the repository", async () => {
    const ctx = initialized();
    managed = false;
    const noted = track(spyOn(telemetry, "noteCliErrorCategory"));
    expect(await hooksInstallCommand({}, {})).toStrictEqual({
      exitCode: 1,
      outcome: "external-hooks-dir",
    });
    expect(noted.mock.calls).toStrictEqual([["EXTERNAL_HOOKS_DIR"]]);
    expect(await hooksInstallCommand({ quiet: true }, {})).toStrictEqual({
      exitCode: 0,
      outcome: "external-hooks-dir",
    });
    expect(logs).toStrictEqual([
      `The Git hooks directory resolves outside this repository (${ctx.effectiveHooksDir}); Kibi installs no hooks there.`,
    ]);
    expect(installs).toStrictEqual([]);
  });

  test("installs with the normal notes when not quiet", async () => {
    const ctx = initialized({ hooksPathOrigin: "local" });
    installed = [{ hook: "pre-commit", result: "installed" }];
    expect(await hooksInstallCommand({}, {})).toStrictEqual({
      exitCode: 0,
      outcome: "installed",
    });
    expect(installs).toStrictEqual([
      [ctx.effectiveHooksDir, { hooksPathOrigin: "local" }],
    ]);
    expect(logs).toStrictEqual([]);
  });

  test("reports the merge driver it set, whether quiet or not, and still installs the hooks", async () => {
    const ctx = initialized();
    driver = {
      status: "set",
      command: "pnpm exec kibi merge-driver %O %A %B",
    };
    const line =
      'Set merge.kibi.driver in this repository\'s Git config to "pnpm exec kibi merge-driver %O %A %B", so .kb/symbols.yaml merges resolve by record id.';
    expect(await hooksInstallCommand({}, {})).toStrictEqual({
      exitCode: 0,
      outcome: "installed",
    });
    expect(await hooksInstallCommand({ quiet: true }, {})).toStrictEqual({
      exitCode: 0,
      outcome: "installed",
    });
    expect(logs).toStrictEqual([line, `kibi: ${line}`]);
    expect(drivers).toStrictEqual([ctx.worktreeRoot, ctx.worktreeRoot]);
    expect(installs).toHaveLength(2);
  });

  test("sets the merge driver where a hook manager owns the hooks", async () => {
    initialized({ hooksPathConfig: ".husky" });
    manager = { name: "husky", configPath: ".husky" };
    driver = { status: "set", command: "npm exec --no -- kibi merge-driver" };
    expect(await hooksInstallCommand({}, {})).toStrictEqual({
      exitCode: 0,
      outcome: "hook-manager",
    });
    expect(logs[0]).toStartWith("Set merge.kibi.driver in this repository");
    expect(drivers).toHaveLength(1);
  });

  test("says nothing of a merge driver that was already set, unrouted or unavailable", async () => {
    initialized();
    for (const status of ["present", "unrouted", "unavailable"] as const) {
      driver = { status };
      await hooksInstallCommand({}, {});
      await hooksInstallCommand({ quiet: true }, {});
    }
    expect(logs).toStrictEqual([]);
  });

  test("tells the person how to set a merge driver Git would not take, unless quiet", async () => {
    initialized();
    driver = { status: "failed" };
    await hooksInstallCommand({}, {});
    await hooksInstallCommand({ quiet: true }, {});
    expect(logs).toStrictEqual([
      `Could not set merge.kibi.driver. Run: git config merge.kibi.driver "npm exec --no -- kibi merge-driver %O %A %B" (see docs/cli-reference.md#kibi-merge-driver-base-current-other).`,
    ]);
  });

  test("says why it left the merge driver unset when no kibi command runs from the root, unless quiet", async () => {
    initialized();
    driver = { status: "unresolved" };
    await hooksInstallCommand({}, {});
    await hooksInstallCommand({ quiet: true }, {});
    expect(logs).toStrictEqual([
      "Left merge.kibi.driver unset: no kibi command runs from the repository root, and a driver that cannot run makes every .kb/symbols.yaml merge conflict. Install Kibi where the repository root can run it, or set merge.kibi.driver to a command that runs 'kibi merge-driver %O %A %B' from there.",
    ]);
  });

  test("never reaches the merge driver before kibi init", async () => {
    resolution = { status: "ok", context: context(cwd) };
    mkdirSync(path.join(cwd, ".kb"));
    await hooksInstallCommand({}, {});
    expect(drivers).toStrictEqual([]);
  });

  test("quiet installs print one line naming only new hooks", async () => {
    initialized();
    installed = [
      { hook: "post-merge", result: "installed" },
      { hook: "pre-commit", result: "updated" },
      { hook: "post-checkout", result: "installed" },
    ];
    expect(await hooksInstallCommand({ quiet: true }, {})).toStrictEqual({
      exitCode: 0,
      outcome: "installed",
    });
    expect(logs).toStrictEqual([
      "kibi: installed git hooks (post-merge, post-checkout)",
    ]);
    const [, options] = installs[0] as [string, { log: () => unknown }];
    expect(options.log()).toBeUndefined();
    logs = [];
    installed = [{ hook: "pre-commit", result: "unchanged" }];
    await hooksInstallCommand({ quiet: true }, {});
    expect(logs).toStrictEqual([]);
  });
});
