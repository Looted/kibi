// executable_for TEST-cli-doctor-workflows
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import {
  MERGE_ATTRIBUTE_GAP,
  MERGE_DRIVER_BROKEN_GAP,
  MERGE_DRIVER_BROKEN_SETUP,
  MERGE_DRIVER_GAP,
  MERGE_DRIVER_SETUP,
  localKibiCommand,
  manifestMergeDriverGaps,
  mergeDriverSetup,
  resolveKibiDriverCommand,
  setMergeDriver,
} from "../../src/utils/merge-driver-setup.js";

/**
 * A directory whose `name` script answers every call with `status`, printing
 * `output` (Kibi's version line by default).
 */
function runnerDir(
  name: string,
  status: number,
  output = "Kibi 2026.1.1 (@getkibi/cli 1.0.0)",
): string {
  const dir = mkdtempSync(join(tmpdir(), "kibi-fake-runner-"));
  const script = join(dir, name);
  writeFileSync(script, `#!/bin/sh\necho '${output}'\nexit ${status}\n`);
  chmodSync(script, 0o755);
  return dir;
}

function git(root: string, args: string[]): void {
  execFileSync("git", args, { cwd: root, stdio: "ignore" });
}

describe("manifest merge driver setup", () => {
  test("names each missing piece until both are wired", () => {
    const root = mkdtempSync(join(tmpdir(), "kibi-merge-driver-setup-"));
    try {
      expect(manifestMergeDriverGaps(root)).toBeNull();
      git(root, ["init", "-b", "main"]);
      mkdirSync(join(root, ".kb"));
      writeFileSync(join(root, ".kb", "symbols.yaml"), "symbols: []\n");
      // Nothing to merge until the manifest holds a record.
      expect(manifestMergeDriverGaps(root)).toBeNull();
      writeFileSync(
        join(root, ".kb", "symbols.yaml"),
        "symbols:\n  - id: SYM-a\n    title: a\n",
      );
      expect(manifestMergeDriverGaps(root)).toEqual([
        ".kb/symbols.yaml is not routed to merge=kibi",
        "merge.kibi.driver is not set",
      ]);
      writeFileSync(
        join(root, ".gitattributes"),
        ".kb/symbols.yaml merge=kibi\n.kb/relationships/*.yaml merge=kibi\n",
      );
      expect(manifestMergeDriverGaps(root)).toEqual([
        "merge.kibi.driver is not set",
      ]);
      git(root, ["config", "merge.kibi.driver", "my-driver %O %A %B"]);
      expect(manifestMergeDriverGaps(root)).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("names the project's package manager in the driver command", () => {
    const root = mkdtempSync(join(tmpdir(), "kibi-merge-driver-pm-"));
    try {
      expect(localKibiCommand(root)).toBe("npm exec --no -- kibi");
      writeFileSync(join(root, "pnpm-lock.yaml"), "lockfileVersion: 9\n");
      expect(localKibiCommand(root)).toBe("pnpm exec kibi");
      expect(mergeDriverSetup(root)).toContain(
        'git config merge.kibi.driver "pnpm exec kibi merge-driver %O %A %B"',
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("merge driver setup details", () => {
  test("each lockfile picks its package manager, pnpm first", () => {
    const root = mkdtempSync(join(tmpdir(), "kibi-merge-driver-lock-"));
    try {
      for (const [file, command] of [
        ["bun.lockb", "bunx --no-install kibi"],
        ["bun.lock", "bunx --no-install kibi"],
        ["yarn.lock", "yarn exec kibi"],
        ["pnpm-lock.yaml", "pnpm exec kibi"],
      ] as const) {
        writeFileSync(join(root, file), "");
        expect(localKibiCommand(root)).toBe(command);
      }
      rmSync(join(root, "pnpm-lock.yaml"));
      rmSync(join(root, "yarn.lock"));
      rmSync(join(root, "bun.lock"));
      expect(localKibiCommand(root)).toBe("bunx --no-install kibi");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("the default setup text names npm", () => {
    const expected =
      'Add to .gitattributes: ".kb/symbols.yaml merge=kibi" and ".kb/relationships/*.yaml merge=kibi"; then run: git config merge.kibi.driver "npm exec --no -- kibi merge-driver %O %A %B" (see docs/cli-reference.md#kibi-merge-driver-base-current-other).';
    expect(mergeDriverSetup()).toBe(expected);
    expect(MERGE_DRIVER_SETUP).toBe(expected);
  });

  test("the setup text names only the missing steps", () => {
    const docs =
      " (see docs/cli-reference.md#kibi-merge-driver-base-current-other).";
    const attribute =
      'Add to .gitattributes: ".kb/symbols.yaml merge=kibi" and ".kb/relationships/*.yaml merge=kibi"';
    const driver =
      'git config merge.kibi.driver "npm exec --no -- kibi merge-driver %O %A %B"';
    expect(mergeDriverSetup(undefined, [MERGE_DRIVER_GAP])).toBe(
      `Run: ${driver}${docs}`,
    );
    expect(mergeDriverSetup(undefined, [MERGE_ATTRIBUTE_GAP])).toBe(
      `${attribute}${docs}`,
    );
    expect(
      mergeDriverSetup(undefined, [MERGE_ATTRIBUTE_GAP, MERGE_DRIVER_GAP]),
    ).toBe(`${attribute}; then run: ${driver}${docs}`);
  });

  test("a repository whose .gitattributes routes the manifests is told only to set the driver", () => {
    const root = mkdtempSync(join(tmpdir(), "kibi-merge-driver-routed-"));
    try {
      git(root, ["init", "-b", "main"]);
      writeFileSync(join(root, "pnpm-lock.yaml"), "lockfileVersion: 9\n");
      mkdirSync(join(root, ".kb"));
      writeFileSync(
        join(root, ".kb", "symbols.yaml"),
        "symbols:\n  - id: SYM-a\n    title: a\n",
      );
      writeFileSync(
        join(root, ".gitattributes"),
        ".kb/symbols.yaml merge=kibi\n.kb/relationships/*.yaml merge=kibi\n",
      );
      const gaps = manifestMergeDriverGaps(root) ?? [];
      expect(gaps).toEqual([MERGE_DRIVER_GAP]);
      const setup = mergeDriverSetup(root, gaps);
      expect(setup).not.toContain(".gitattributes");
      expect(setup).toStartWith(
        'Run: git config merge.kibi.driver "pnpm exec kibi merge-driver %O %A %B"',
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("outside a Git work tree there is nothing to report", () => {
    const root = mkdtempSync(join(tmpdir(), "kibi-merge-driver-nogit-"));
    try {
      mkdirSync(join(root, ".kb"));
      writeFileSync(join(root, ".kb", "symbols.yaml"), "- id: SYM-a\n");
      expect(manifestMergeDriverGaps(root)).toBeNull();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("only a symbol record line counts as something to merge", () => {
    const root = mkdtempSync(join(tmpdir(), "kibi-merge-driver-records-"));
    try {
      git(root, ["init", "-b", "main"]);
      git(root, ["config", "merge.kibi.driver", "my-driver %O %A %B"]);
      writeFileSync(
        join(root, ".gitattributes"),
        ".kb/symbols.yaml merge=kibi\n",
      );
      expect(manifestMergeDriverGaps(root)).toBeNull();
      mkdirSync(join(root, ".kb"));
      const manifest = join(root, ".kb", "symbols.yaml");
      for (const text of ["a: - id: x\n", "-id: x\n", "- idx: y\n"]) {
        writeFileSync(manifest, text);
        expect(manifestMergeDriverGaps(root)).toBeNull();
      }
      for (const text of ["x: 1\n  -  id : SYM-a\n", "- id: SYM-a\n"]) {
        writeFileSync(manifest, text);
        expect(manifestMergeDriverGaps(root)).toStrictEqual([]);
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("setMergeDriver", () => {
  const ROUTED =
    ".kb/symbols.yaml merge=kibi\n.kb/relationships/*.yaml merge=kibi\n";
  const saved = {
    global: process.env.GIT_CONFIG_GLOBAL,
    system: process.env.GIT_CONFIG_NOSYSTEM,
  };
  const roots: string[] = [];
  let globalConfig: string;
  const savedPath = process.env.PATH;

  // The person's own Git config must neither decide nor receive anything.
  beforeEach(() => {
    const home = mkdtempSync(join(tmpdir(), "kibi-set-driver-home-"));
    roots.push(home);
    // Package-manager runners that answer --version, and ones that do not.
    const working = runnerDir("pnpm", 0);
    roots.push(working);
    const failing = runnerDir("npm", 1);
    roots.push(failing);
    process.env.PATH = [working, failing, savedPath].join(delimiter);
    globalConfig = join(home, "global.cfg");
    process.env.GIT_CONFIG_GLOBAL = globalConfig;
    process.env.GIT_CONFIG_NOSYSTEM = "1";
  });

  afterEach(() => {
    process.env.PATH = savedPath;
    for (const [key, value] of [
      ["GIT_CONFIG_GLOBAL", saved.global],
      ["GIT_CONFIG_NOSYSTEM", saved.system],
    ] as const) {
      if (value === undefined) Reflect.deleteProperty(process.env, key);
      else process.env[key] = value;
    }
    for (const root of roots.splice(0))
      rmSync(root, { recursive: true, force: true });
  });

  function repo(attributes?: string): string {
    const root = mkdtempSync(join(tmpdir(), "kibi-set-driver-"));
    roots.push(root);
    git(root, ["init", "-b", "main"]);
    if (attributes !== undefined)
      writeFileSync(join(root, ".gitattributes"), attributes);
    return root;
  }

  /** The driver in the repository's own config; Git exits 1 when unset. */
  const localDriver = (root: string): string | null => {
    try {
      return execFileSync(
        "git",
        ["config", "--local", "--get", "merge.kibi.driver"],
        { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
      ).trim();
    } catch {
      return null;
    }
  };

  test("sets the project-local command in the repository config when the manifests are routed and the driver is unset", () => {
    const root = repo(ROUTED);
    writeFileSync(join(root, "pnpm-lock.yaml"), "lockfileVersion: 9\n");
    expect(setMergeDriver(root)).toEqual({
      status: "set",
      command: "pnpm exec kibi merge-driver %O %A %B",
    });
    expect(localDriver(root)).toBe("pnpm exec kibi merge-driver %O %A %B");
    expect(existsSync(globalConfig)).toBe(false);
    expect(setMergeDriver(root)).toEqual({ status: "present" });
  });

  test("never overwrites a value already set", () => {
    const root = repo(ROUTED);
    git(root, ["config", "merge.kibi.driver", "my-driver %O %A %B"]);
    expect(setMergeDriver(root)).toEqual({ status: "present" });
    expect(localDriver(root)).toBe("my-driver %O %A %B");
  });

  test("a driver set only in the global config counts as set and is left alone", () => {
    const root = repo(ROUTED);
    const global = '[merge "kibi"]\n\tdriver = global-driver %O %A %B\n';
    writeFileSync(globalConfig, global);
    expect(setMergeDriver(root)).toEqual({ status: "present" });
    expect(localDriver(root)).toBeNull();
    expect(readFileSync(globalConfig, "utf8")).toBe(global);
  });

  test("does nothing while .gitattributes does not route the manifests to merge=kibi", () => {
    for (const attributes of [
      undefined,
      ".kb/relationships/*.yaml merge=kibi\n",
      ".kb/symbols.yaml merge=union\n",
    ]) {
      const root = repo(attributes);
      expect(setMergeDriver(root)).toEqual({ status: "unrouted" });
      expect(localDriver(root)).toBeNull();
    }
  });

  test("does nothing outside a Git work tree", () => {
    const root = mkdtempSync(join(tmpdir(), "kibi-set-driver-none-"));
    roots.push(root);
    expect(setMergeDriver(root)).toEqual({ status: "unavailable" });
  });

  test("reports a repository config Git cannot write", () => {
    const root = repo(ROUTED);
    writeFileSync(join(root, "pnpm-lock.yaml"), "lockfileVersion: 9\n");
    // Git writes its config through config.lock and refuses while one exists.
    writeFileSync(join(root, ".git", "config.lock"), "");
    expect(setMergeDriver(root).status).toBe("failed");
  });

  test("leaves the driver unset when no kibi command runs from the repository root", () => {
    // Kibi lives in a member folder; the root's npm runner cannot find it.
    const root = repo(ROUTED);
    expect(resolveKibiDriverCommand(root)).toBeNull();
    expect(setMergeDriver(root)).toEqual({ status: "unresolved" });
    expect(localDriver(root)).toBeNull();
  });

  test("uses the kibi installed in a member folder when the root's runner cannot find one", () => {
    const root = repo(ROUTED);
    const bin = join(root, "packages", "app", "node_modules", ".bin");
    mkdirSync(bin, { recursive: true });
    writeFileSync(
      join(bin, "kibi"),
      "#!/bin/sh\necho 'Kibi 2026.1.1 (@getkibi/cli 1.0.0)'\n",
    );
    chmodSync(join(bin, "kibi"), 0o755);
    writeFileSync(join(root, "packages", "app", "package.json"), "{}\n");
    git(root, ["add", "packages/app/package.json"]);
    // A tracked member without an installed kibi is skipped.
    mkdirSync(join(root, "tools"));
    writeFileSync(join(root, "tools", "package.json"), "{}\n");
    git(root, ["add", "tools/package.json"]);
    expect(setMergeDriver(root)).toEqual({
      status: "set",
      command: '"packages/app/node_modules/.bin/kibi" merge-driver %O %A %B',
    });
    expect(manifestMergeDriverGaps(root)).toBeNull();
  });

  test("a runner that exits 0 without Kibi's version line is not used", () => {
    // `yarn exec kibi --version` prints Yarn's own version when no kibi is
    // installed, and exits 0.
    const impostor = runnerDir("pnpm", 0, "1.22.22");
    roots.push(impostor);
    process.env.PATH = [impostor, process.env.PATH].join(delimiter);
    const root = repo(ROUTED);
    writeFileSync(join(root, "pnpm-lock.yaml"), "");
    expect(resolveKibiDriverCommand(root)).toBeNull();
  });

  test("only a line that begins with Kibi and a version counts", () => {
    const probe = (output: string) => {
      const dir = runnerDir("kibi", 0, output);
      roots.push(dir);
      const root = repo(ROUTED);
      const bin = join(root, "packages", "app", "node_modules", ".bin");
      mkdirSync(bin, { recursive: true });
      writeFileSync(join(bin, "kibi"), readFileSync(join(dir, "kibi"), "utf8"));
      chmodSync(join(bin, "kibi"), 0o755);
      writeFileSync(join(root, "packages", "app", "package.json"), "{}\n");
      git(root, ["add", "packages/app/package.json"]);
      return resolveKibiDriverCommand(root) !== null;
    };
    expect(probe("Kibi 2026.1.1 (@getkibi/cli 1.0.0)")).toBe(true);
    // The version line need not be the first line.
    expect(probe("warning: update available\nKibi 2026.1.1")).toBe(true);
    expect(probe("not Kibi 2026.1.1")).toBe(false);
    expect(probe("Kibi, a tool")).toBe(false);
    expect(probe("")).toBe(false);
  });

  test("a member folder's kibi that does not run is not used", () => {
    const root = repo(ROUTED);
    const bin = join(root, "packages", "app", "node_modules", ".bin");
    mkdirSync(bin, { recursive: true });
    writeFileSync(join(bin, "kibi"), "#!/bin/sh\nexit 3\n");
    chmodSync(join(bin, "kibi"), 0o755);
    writeFileSync(join(root, "packages", "app", "package.json"), "{}\n");
    git(root, ["add", "packages/app/package.json"]);
    expect(setMergeDriver(root)).toEqual({ status: "unresolved" });
  });

  test("names a configured kibi driver that does not run", () => {
    const root = repo(ROUTED);
    mkdirSync(join(root, ".kb"));
    writeFileSync(join(root, ".kb", "symbols.yaml"), "- id: SYM-a\n");
    git(root, [
      "config",
      "merge.kibi.driver",
      "npm exec --no -- kibi merge-driver %O %A %B",
    ]);
    expect(manifestMergeDriverGaps(root)).toEqual([MERGE_DRIVER_BROKEN_GAP]);
    expect(mergeDriverSetup(root, [MERGE_DRIVER_BROKEN_GAP])).toBe(
      MERGE_DRIVER_BROKEN_SETUP,
    );
    // A driver of the person's own is taken as configured.
    git(root, ["config", "merge.kibi.driver", "my-driver %O %A %B"]);
    expect(manifestMergeDriverGaps(root)).toEqual([]);
  });
});
