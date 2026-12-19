import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  hookKibiCliRoute,
  installGitHooks,
} from "../../src/commands/init-helpers.js";

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

function tempDir(prefix: string): string {
  const dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), prefix)));
  roots.push(dir);
  return dir;
}

function which(tool: string): string {
  return execFileSync("sh", ["-c", `command -v ${tool}`], {
    encoding: "utf8",
  }).trim();
}

/** A PATH that holds node and git but no kibi or yarn. */
function toolPath(extra: Record<string, string> = {}): string {
  const bin = tempDir("kibi-route-bin-");
  symlinkSync(which("node"), path.join(bin, "node"));
  symlinkSync(which("git"), path.join(bin, "git"));
  for (const [name, body] of Object.entries(extra))
    writeFileSync(path.join(bin, name), body, { mode: 0o755 });
  return [bin, "/usr/bin", "/bin"].join(path.delimiter);
}

function repository(): string {
  const root = tempDir("kibi-route-repo-");
  execFileSync("git", ["init", "-q", "-b", "main"], { cwd: root });
  writeFileSync(
    path.join(root, "package.json"),
    JSON.stringify({ name: "root", private: true }),
  );
  return root;
}

/** A workspace member that declares the CLI, tracked by git. */
function member(root: string, dependency = "@getkibi/cli"): string {
  const dir = path.join(root, "packages", "app");
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify({ name: "app", devDependencies: { [dependency]: "*" } }),
  );
  execFileSync("git", ["add", "-A"], { cwd: root });
  return dir;
}

function fakeKibi(dir: string, log: string): string {
  const bin = path.join(dir, "node_modules", ".bin");
  mkdirSync(bin, { recursive: true });
  const file = path.join(bin, "kibi");
  writeFileSync(file, `#!/bin/sh\necho "kibi $*" >> "${log}"\n`, {
    mode: 0o755,
  });
  return file;
}

function runPreCommit(root: string, PATH: string) {
  const hooks = path.join(root, ".git", "hooks");
  installGitHooks(hooks, { log: () => {} });
  return spawnSync("sh", [path.join(hooks, "pre-commit")], {
    cwd: root,
    encoding: "utf8",
    env: { PATH, HOME: root },
  });
}

describe("managed pre-commit hook finds the kibi CLI", () => {
  test("in a workspace member's node_modules", () => {
    const root = repository();
    const log = path.join(root, "calls.log");
    fakeKibi(member(root), log);
    const run = runPreCommit(root, toolPath());
    expect(run.stderr).toBe("");
    expect(run.status).toBe(0);
    expect(readFileSync(log, "utf8")).toBe(
      "kibi check-generated --staged --changed-only\nkibi check --staged\n",
    );
  });

  test("through yarn in a Plug'n'Play member", () => {
    const root = repository();
    const log = path.join(root, "calls.log");
    const dir = member(root);
    writeFileSync(path.join(dir, ".pnp.cjs"), "");
    const yarn = `#!/bin/sh\necho "yarn $* in $PWD" >> "${log}"\n`;
    const run = runPreCommit(root, toolPath({ yarn }));
    expect(run.status).toBe(0);
    expect(readFileSync(log, "utf8")).toBe(
      `yarn kibi check-generated --staged --changed-only in ${dir}\nyarn kibi check --staged in ${dir}\n`,
    );
  });

  test("stops the commit with a clear message when there is none", () => {
    const root = repository();
    const dir = member(root);
    writeFileSync(path.join(dir, ".pnp.cjs"), "");
    const run = runPreCommit(root, toolPath());
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("kibi: cannot locate the kibi CLI");
    expect(run.stderr).toContain("Install @getkibi/cli as a dependency");
  });
});

describe("hookKibiCliRoute", () => {
  test("prefers a kibi on PATH", () => {
    const root = repository();
    const bin = tempDir("kibi-route-global-");
    const kibi = fakeKibi(bin, "/dev/null");
    expect(hookKibiCliRoute(root, { PATH: path.dirname(kibi) })).toBe(kibi);
  });

  test("walks up from the repository root", () => {
    const outer = tempDir("kibi-route-outer-");
    const kibi = fakeKibi(outer, "/dev/null");
    const root = path.join(outer, "repo");
    mkdirSync(root);
    execFileSync("git", ["init", "-q"], { cwd: root });
    expect(hookKibiCliRoute(root, { PATH: "" })).toBe(kibi);
  });

  test("finds a member that declares either package name", () => {
    for (const name of ["@getkibi/cli", "kibi-cli"]) {
      const root = repository();
      const kibi = fakeKibi(member(root, name), "/dev/null");
      expect(hookKibiCliRoute(root, { PATH: "" })).toBe(kibi);
    }
  });

  test("skips a member that does not declare the CLI", () => {
    const root = repository();
    fakeKibi(member(root, "left-pad"), "/dev/null");
    expect(hookKibiCliRoute(root, { PATH: "" })).toBeUndefined();
  });

  test("routes a Plug'n'Play member through yarn only when yarn is on PATH", () => {
    const root = repository();
    const dir = member(root);
    writeFileSync(path.join(dir, ".pnp.cjs"), "");
    expect(hookKibiCliRoute(root, { PATH: "" })).toBeUndefined();
    const PATH = toolPath({ yarn: "#!/bin/sh\n" });
    expect(hookKibiCliRoute(root, { PATH })).toBe(`yarn kibi (in ${dir})`);
  });

  test("is undefined outside a git repository with nothing installed", () => {
    expect(
      hookKibiCliRoute(tempDir("kibi-route-none-"), { PATH: "" }),
    ).toBeUndefined();
  });

  test("ignores a kibi on PATH that is not an executable file", () => {
    const root = repository();
    const plain = tempDir("kibi-route-plain-");
    writeFileSync(path.join(plain, "kibi"), "#!/bin/sh\n", { mode: 0o644 });
    const folder = tempDir("kibi-route-folder-");
    mkdirSync(path.join(folder, "kibi"));
    chmodSync(path.join(folder, "kibi"), 0o755);
    const PATH = [plain, folder].join(path.delimiter);
    expect(hookKibiCliRoute(root, { PATH })).toBeUndefined();
  });

  test("treats any regular file as executable on Windows", () => {
    const root = repository();
    const plain = tempDir("kibi-route-win-");
    const file = path.join(plain, "kibi");
    writeFileSync(file, "", { mode: 0o644 });
    const platform = Object.getOwnPropertyDescriptor(process, "platform");
    Object.defineProperty(process, "platform", { value: "win32" });
    try {
      expect(hookKibiCliRoute(root, { PATH: plain })).toBe(file);
    } finally {
      if (platform) Object.defineProperty(process, "platform", platform);
    }
  });

  test("ignores a yarn on PATH that is not executable", () => {
    const root = repository();
    const dir = member(root);
    writeFileSync(path.join(dir, ".pnp.cjs"), "");
    const plain = tempDir("kibi-route-yarn-");
    writeFileSync(path.join(plain, "yarn"), "#!/bin/sh\n", { mode: 0o644 });
    expect(hookKibiCliRoute(root, { PATH: plain })).toBeUndefined();
  });

  test("needs a .pnp.cjs file in the member to route through yarn", () => {
    const root = repository();
    member(root);
    const PATH = toolPath({ yarn: "#!/bin/sh\n" });
    expect(hookKibiCliRoute(root, { PATH })).toBeUndefined();
  });

  test("copes with no PATH at all", () => {
    expect(hookKibiCliRoute(repository(), {})).toBeUndefined();
  });

  test("skips a tracked manifest that is gone from the working tree", () => {
    const root = repository();
    const dir = member(root);
    rmSync(path.join(dir, "package.json"));
    expect(hookKibiCliRoute(root, { PATH: "" })).toBeUndefined();
  });

  test("is undefined when git itself cannot run", () => {
    const root = repository();
    member(root);
    const saved = process.env.PATH;
    process.env.PATH = "/nonexistent-kibi-route-dir";
    try {
      expect(hookKibiCliRoute(root, { PATH: "" })).toBeUndefined();
    } finally {
      process.env.PATH = saved;
    }
  });
});
