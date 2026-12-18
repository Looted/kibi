import { afterAll, describe, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { KIBI_CLI } from "./workspace.js";

/**
 * Where Kibi is installed relative to the Git root, and which package manager
 * left its lockfile there, decides how Git reaches it: the managed hooks
 * resolve the CLI themselves, and `merge.kibi.driver` holds a command Git runs
 * from the repository root. Each layout runs both for real: a commit through
 * the installed pre-commit hook, and a two-branch `.kb/symbols.yaml` merge
 * through the configured merge driver. A recording `kibi` shim stands for the
 * installed binary so the run proves which command Git started.
 */

type Layout = Readonly<{
  name: string;
  /** Folder (relative to the repository root) that holds node_modules/.bin. */
  installAt: string;
  /** Lockfile at the repository root, if any. */
  lockfile?: string;
  /** Put the shim on PATH (a global install) instead of node_modules. */
  onPath?: boolean;
  /** The package.json at the repository root, when it has one. */
  rootPackage?: boolean;
  /**
   * The merge driver cannot be set: no command run from the repository root
   * reaches Kibi, so `hooks install` says so and leaves it unset.
   */
  noDriver?: boolean;
  /** A known gap: the layout's merge does not resolve yet. */
  knownGap?: string;
}>;

const LAYOUTS: readonly Layout[] = [
  { name: "root install, npm", installAt: ".", rootPackage: true },
  {
    name: "root install, bun lockfile",
    installAt: ".",
    rootPackage: true,
    lockfile: "bun.lock",
  },
  { name: "member install, no lockfile", installAt: "packages/app" },
  {
    name: "member install, pnpm workspace lockfile",
    installAt: "packages/app",
    lockfile: "pnpm-lock.yaml",
  },
  {
    name: "member install, bun lockfile",
    installAt: "packages/app",
    lockfile: "bun.lock",
  },
  {
    name: "member install, yarn lockfile",
    installAt: "packages/app",
    lockfile: "yarn.lock",
    // `yarn exec kibi --version` prints yarn's own version and exits 0 even
    // when no kibi is installed at the root, so the probe accepts a driver
    // command that cannot run.
    knownGap: "yarn exec swallows --version, so the driver probe passes",
  },
  {
    name: "member install, root package.json without kibi",
    installAt: "packages/app",
    rootPackage: true,
    lockfile: "package-lock.json",
  },
  {
    name: "deep member install, folder with a space",
    installAt: "tools/kibi host/app",
  },
  {
    name: "global install on PATH",
    installAt: ".",
    onPath: true,
    noDriver: true,
  },
];

const roots: string[] = [];
afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

/** PATH without any directory that already provides a `kibi`. */
function pathWithoutKibi(extra: readonly string[] = []): string {
  const kept = (process.env.PATH ?? "")
    .split(path.delimiter)
    .filter((dir) => dir !== "" && !existsSync(path.join(dir, "kibi")));
  return [...extra, ...kept].join(path.delimiter);
}

type Fixture = Readonly<{
  root: string;
  env: NodeJS.ProcessEnv;
  /** Lines of arguments the shim was started with, in order. */
  invocations(): string[];
  git(...args: string[]): string;
  gitHooked(...args: string[]): ReturnType<typeof spawnSync>;
  shim: string;
}>;

function buildFixture(layout: Layout): Fixture {
  const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), "kibi-lay-")));
  roots.push(root);
  const log = path.join(root, "..", `${path.basename(root)}.log`);
  writeFileSync(log, "");
  roots.push(log);
  const shim = path.join(
    root,
    ...(layout.onPath
      ? ["..", `${path.basename(root)}-bin`, "kibi"]
      : [layout.installAt, "node_modules", ".bin", "kibi"]),
  );
  mkdirSync(path.dirname(shim), { recursive: true });
  if (layout.onPath) roots.push(path.dirname(shim));
  writeFileSync(
    shim,
    `#!/bin/sh\nprintf '%s\\n' "$*" >> '${log}'\nexec node '${KIBI_CLI}' "$@"\n`,
  );
  chmodSync(shim, 0o755);
  const declares = JSON.stringify({
    name: "installed-kibi",
    private: true,
    dependencies: { "@getkibi/cli": "*" },
  });
  if (!layout.onPath)
    writeFileSync(path.join(root, layout.installAt, "package.json"), declares);
  if (layout.rootPackage && layout.installAt !== ".")
    writeFileSync(
      path.join(root, "package.json"),
      JSON.stringify({ name: "mono", private: true }),
    );
  if (layout.lockfile) writeFileSync(path.join(root, layout.lockfile), "");
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PATH: pathWithoutKibi(layout.onPath ? [path.dirname(shim)] : []),
    KIBI_RUNTIME_DIR: realpathSync(mkdtempSync(path.join(os.tmpdir(), "kr-"))),
  };
  Reflect.deleteProperty(env, "CI");
  for (const key of ["KIBI_BRANCH", "KIBI_WORKSPACE", "KIBI_PROJECT_ROOT"])
    Reflect.deleteProperty(env, key);
  roots.push(env.KIBI_RUNTIME_DIR as string);
  const identity = [
    "-c",
    "user.email=consumer@example.com",
    "-c",
    "user.name=Kibi Consumer",
    "-c",
    "commit.gpgsign=false",
  ];
  const git = (...args: string[]) =>
    execFileSync(
      "git",
      [...identity, "-c", "core.hooksPath=/dev/null", ...args],
      {
        cwd: root,
        env,
        encoding: "utf8",
      },
    ).trim();
  return {
    root,
    env,
    shim,
    git,
    gitHooked: (...args) =>
      spawnSync("git", [...identity, ...args], {
        cwd: root,
        env,
        encoding: "utf8",
        timeout: 120_000,
      }),
    invocations: () =>
      readFileSync(log, "utf8")
        .split("\n")
        .filter((line) => line !== ""),
  };
}

const symbolRecord = (id: string) =>
  [
    `  - id: ${id}`,
    `    title: ${id}`,
    "    sourceFile: src/app.ts",
    "    relationships:",
    "      - type: implements",
    "        target: REQ-layout",
    "",
  ].join("\n");

const requirement =
  "---\nid: REQ-layout\ntitle: Layout\nstatus: open\n---\n\nThe app runs.\n";

function kibiInit(fixture: Fixture) {
  // `kibi init` runs from the real CLI, as a person would from a terminal.
  const result = spawnSync("node", [KIBI_CLI, "init"], {
    cwd: fixture.root,
    env: fixture.env,
    encoding: "utf8",
    timeout: 120_000,
  });
  expect(result.status, result.stdout + result.stderr).toBe(0);
}

describe("Git reaches the project's kibi at every install layout", () => {
  for (const layout of LAYOUTS) {
    const register = layout.knownGap === undefined ? test : test.failing;
    register(
      `${layout.name}: pre-commit hook and merge driver run`,
      () => {
        const fixture = buildFixture(layout);
        const { root, env } = fixture;
        fixture.git("init", "-q", "-b", "main");
        for (const manifest of [
          "package.json",
          `${layout.installAt}/package.json`,
        ])
          if (existsSync(path.join(root, manifest)))
            fixture.git("add", manifest);
        kibiInit(fixture);

        // The manifests are routed to the driver; `hooks install` then wires it.
        writeFileSync(
          path.join(root, ".gitattributes"),
          ".kb/symbols.yaml merge=kibi\n.kb/relationships/*.yaml merge=kibi\n",
        );
        mkdirSync(path.join(root, "src"), { recursive: true });
        writeFileSync(path.join(root, "src/app.ts"), "export const app = 1;\n");
        writeFileSync(
          path.join(root, ".kb/requirements/REQ-layout.md"),
          requirement,
        );
        writeFileSync(
          path.join(root, ".kb/symbols.yaml"),
          `symbols:\n${symbolRecord("SYM-base")}`,
        );
        fixture.git("add", "-A");
        fixture.git("commit", "-q", "-m", "base");

        const install = spawnSync(fixture.shim, ["hooks", "install"], {
          cwd: root,
          env,
          encoding: "utf8",
          timeout: 120_000,
        });
        expect(install.status, install.stdout + install.stderr).toBe(0);
        if (layout.noDriver) {
          expect(install.stdout).toContain("Left merge.kibi.driver unset");
          expect(() =>
            fixture.git("config", "--get", "merge.kibi.driver"),
          ).toThrow();
          return runHook(fixture);
        }
        const driver = fixture.git("config", "--get", "merge.kibi.driver");
        expect(driver, "the merge driver is configured").toContain(
          "merge-driver %O %A %B",
        );

        // Merge driver: two branches each add a record to the same place.
        fixture.git("checkout", "-q", "-b", "other");
        writeFileSync(
          path.join(root, ".kb/symbols.yaml"),
          `symbols:\n${symbolRecord("SYM-base")}${symbolRecord("SYM-other")}`,
        );
        fixture.git("commit", "-q", "-am", "other");
        fixture.git("checkout", "-q", "main");
        writeFileSync(
          path.join(root, ".kb/symbols.yaml"),
          `symbols:\n${symbolRecord("SYM-base")}${symbolRecord("SYM-main")}`,
        );
        fixture.git("commit", "-q", "-am", "main");
        const before = fixture.invocations().length;
        let merge = "";
        try {
          merge = fixture.git("merge", "--no-edit", "other");
        } catch (error) {
          merge = String((error as { stdout?: string }).stdout);
          throw new Error(
            `merge conflicted with "${driver}": ${merge}\n${readFileSync(path.join(root, ".kb/symbols.yaml"), "utf8")}`,
          );
        }
        const merged = readFileSync(
          path.join(root, ".kb/symbols.yaml"),
          "utf8",
        );
        expect(merged).not.toContain("<<<<<<<");
        expect(merged).toContain("SYM-main");
        expect(merged).toContain("SYM-other");
        expect(
          fixture
            .invocations()
            .slice(before)
            .some((line) => line.startsWith("merge-driver")),
          `the merge driver ran kibi: ${merge}`,
        ).toBe(true);

        runHook(fixture);
      },
      240_000,
    );
  }
});

/**
 * Pre-commit hook: an ordinary commit runs the staged check through the
 * hook's own resolution of the CLI.
 */
function runHook(fixture: Fixture) {
  const { root } = fixture;
  writeFileSync(path.join(root, "README.md"), "# app\n");
  fixture.git("add", "README.md");
  const hooksBefore = fixture.invocations().length;
  const commit = fixture.gitHooked("commit", "-q", "-m", "change");
  expect(commit.status, `${commit.stdout}${commit.stderr}`).toBe(0);
  expect(`${commit.stdout}${commit.stderr}`).not.toContain(
    "cannot locate the kibi CLI",
  );
  const ran = fixture.invocations().slice(hooksBefore);
  expect(ran).toContain("check --staged");
  expect(
    statSync(path.join(root, ".git/hooks/pre-commit")).mode & 0o111,
  ).not.toBe(0);
}
