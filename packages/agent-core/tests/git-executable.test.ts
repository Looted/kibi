import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { workspaceWithoutGit } from "../src/checkout-hooks.js";
import {
  type GitLookupHost,
  ensureGitOnPath,
  gitInstallLocations,
  isExecutableFile,
  overrideGitLookup,
} from "../src/git-executable.js";
import {
  createHookEngine,
  ensureGitForKibiProject,
} from "../src/hook-engine.js";

const roots: string[] = [];
const savedPath = process.env.PATH;

function tempRoot(): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "kibi-git-find-"));
  roots.push(root);
  return root;
}

afterEach(() => {
  overrideGitLookup({});
  if (savedPath === undefined) Reflect.deleteProperty(process.env, "PATH");
  else process.env.PATH = savedPath;
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

interface Machine {
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
  /** Files that exist and can run. */
  files?: string[];
  /** Stdout per `file arg...`; absent means the run failed. */
  outputs?: Record<string, string>;
}

function machine(setup: Machine = {}) {
  const runs: string[] = [];
  const checked: string[] = [];
  const files = new Set(setup.files ?? []);
  const host: GitLookupHost = {
    platform: setup.platform ?? "linux",
    env: setup.env ?? {},
    isExecutable: (file) => {
      checked.push(file);
      return files.has(file);
    },
    run: (file, args) => {
      const line = [file, ...args].join(" ");
      runs.push(line);
      return setup.outputs?.[line] ?? null;
    },
    locations: gitInstallLocations,
  };
  return { host, runs, checked };
}

const VERSION = "git version 2.47.0\n";

describe("ensureGitOnPath", () => {
  test("with git on PATH it runs nothing and changes nothing", () => {
    const env = { PATH: "/opt/tools:/usr/local/bin" };
    const { host, runs } = machine({
      env,
      files: ["/usr/local/bin/git", "/usr/bin/git"],
    });
    expect(ensureGitOnPath(host)).toBeNull();
    expect(env.PATH).toBe("/opt/tools:/usr/local/bin");
    expect(runs).toEqual([]);
  });

  test("adds the folder of an installed git after the existing PATH", () => {
    const env = { PATH: "/opt/tools" };
    const { host, runs } = machine({
      env,
      files: ["/usr/local/bin/git"],
      outputs: { "/usr/local/bin/git --version": VERSION },
    });
    expect(ensureGitOnPath(host)).toBe("/usr/local/bin/git");
    expect(env.PATH).toBe("/opt/tools:/usr/local/bin");
    expect(runs).toEqual(["/usr/local/bin/git --version"]);
    // The next call finds it on PATH and runs nothing more.
    expect(ensureGitOnPath(host)).toBeNull();
    expect(env.PATH).toBe("/opt/tools:/usr/local/bin");
    expect(runs).toHaveLength(1);
  });

  test.each([{}, { PATH: "" }])("starts a PATH that is %o", (env) => {
    const copy: NodeJS.ProcessEnv = { ...env };
    const { host } = machine({
      env: copy,
      files: ["/bin/git"],
      outputs: { "/bin/git --version": VERSION },
    });
    expect(ensureGitOnPath(host)).toBe("/bin/git");
    expect(copy).toEqual({ PATH: "/bin" });
  });

  test("skips a candidate that fails or answers as something else", () => {
    const env = { PATH: "/nowhere" };
    const { host, runs } = machine({
      env,
      files: ["/usr/bin/git", "/usr/local/bin/git", "/bin/git"],
      outputs: {
        "/usr/local/bin/git --version": "not git",
        "/bin/git --version": VERSION,
      },
    });
    expect(ensureGitOnPath(host)).toBe("/bin/git");
    expect(env.PATH).toBe("/nowhere:/bin");
    expect(runs).toEqual([
      "/usr/bin/git --version",
      "/usr/local/bin/git --version",
      "/bin/git --version",
    ]);
  });

  test("finds nothing, and searches again on the next call", () => {
    const env = { PATH: "/nowhere" };
    const files: string[] = [];
    const first = machine({ env, files });
    expect(ensureGitOnPath(first.host)).toBeNull();
    expect(env.PATH).toBe("/nowhere");
    expect(first.runs).toEqual([]);
    // Git installed later is found by a process that is still running.
    const later = machine({
      env,
      files: ["/usr/bin/git"],
      outputs: { "/usr/bin/git --version": VERSION },
    });
    expect(ensureGitOnPath(later.host)).toBe("/usr/bin/git");
  });

  test("never reads the current directory through a relative PATH entry", () => {
    const { host, checked } = machine({
      env: { PATH: ":.:bin:./tools" },
      files: ["git", "./git", "bin/git", "tools/git"],
    });
    expect(ensureGitOnPath(host)).toBeNull();
    expect(checked.filter((file) => !path.posix.isAbsolute(file))).toEqual([]);
  });

  test.each([
    [
      "a quoted Path entry holding git.exe",
      { Path: '"C:\\Tools\\Git\\cmd";C:\\Windows' },
      "C:\\Tools\\Git\\cmd\\git.exe",
    ],
    [
      "a PATH entry holding git.com",
      { PATH: "C:\\Windows" },
      "C:\\Windows\\git.com",
    ],
  ])("on Windows takes %s as Git on PATH", (_, env, onPath) => {
    // Another Git is installed: a lookup that missed the one on PATH adds it.
    const other = "C:\\Other\\cmd\\git.exe";
    const copy: NodeJS.ProcessEnv = { ...env };
    const { host, runs } = machine({
      platform: "win32",
      env: copy,
      files: [onPath, other],
      outputs: { [`${other} --version`]: VERSION },
    });
    expect(ensureGitOnPath({ ...host, locations: () => [other] })).toBeNull();
    expect(copy).toEqual(env);
    expect(runs).toEqual([]);
  });

  test("extends PATH, not Path, when an environment has both", () => {
    const env = { PATH: "/nowhere", Path: "/other" };
    const { host } = machine({
      env,
      files: ["/bin/git"],
      outputs: { "/bin/git --version": VERSION },
    });
    expect(ensureGitOnPath(host)).toBe("/bin/git");
    expect(env).toEqual({ PATH: "/nowhere:/bin", Path: "/other" });
  });

  test("on Windows extends the Path of a copied environment", () => {
    const git = "C:\\Program Files\\Git\\cmd\\git.exe";
    const env: NodeJS.ProcessEnv = {
      Path: "C:\\Windows",
      ProgramFiles: "C:\\Program Files",
    };
    const { host } = machine({
      platform: "win32",
      env,
      files: [git],
      outputs: { [`${git} --version`]: VERSION },
    });
    expect(ensureGitOnPath(host)).toBe(git);
    expect(env.Path).toBe("C:\\Windows;C:\\Program Files\\Git\\cmd");
    expect(env.PATH).toBeUndefined();
  });
});

describe("gitInstallLocations", () => {
  const windowsEnv = {
    SystemRoot: "C:\\Windows",
    ProgramFiles: "C:\\Program Files",
    ProgramW6432: "D:\\Programs",
    "ProgramFiles(x86)": "C:\\Program Files (x86)",
    LOCALAPPDATA: "C:\\Users\\a\\AppData\\Local",
    USERPROFILE: "C:\\Users\\a",
  };
  const query = (hive: string, key = "SOFTWARE\\GitForWindows") =>
    `C:\\Windows\\System32\\reg.exe query ${hive}\\${key} /v InstallPath`;
  const answer = (folder: string) =>
    `\r\nHKEY\\SOFTWARE\\GitForWindows\r\n    InstallPath    REG_SZ    ${folder}\r\n\r\n`;

  test("Windows: the usual folders, then the registry, then scoop", () => {
    const { host } = machine({
      platform: "win32",
      env: windowsEnv,
      outputs: {
        [query("HKLM")]: answer("E:\\Git Machine"),
        [query("HKCU")]: answer("E:\\Git User"),
      },
    });
    expect([...gitInstallLocations(host)]).toEqual([
      "C:\\Program Files\\Git\\cmd\\git.exe",
      "D:\\Programs\\Git\\cmd\\git.exe",
      "C:\\Program Files (x86)\\Git\\cmd\\git.exe",
      "C:\\Users\\a\\AppData\\Local\\Programs\\Git\\cmd\\git.exe",
      "E:\\Git Machine\\cmd\\git.exe",
      "E:\\Git User\\cmd\\git.exe",
      "C:\\Users\\a\\scoop\\shims\\git.exe",
    ]);
  });

  test("Windows: a registry InstallPath finds a Git installed elsewhere", () => {
    const git = "E:\\Tools\\Git\\cmd\\git.exe";
    const env: NodeJS.ProcessEnv = { ...windowsEnv, PATH: "C:\\Windows" };
    const { host } = machine({
      platform: "win32",
      env,
      files: [git],
      outputs: {
        [query("HKLM")]: answer("E:\\Tools\\Git"),
        [`${git} --version`]: VERSION,
      },
    });
    expect(ensureGitOnPath(host)).toBe(git);
    expect(env.PATH).toBe("C:\\Windows;E:\\Tools\\Git\\cmd");
  });

  test("Windows: a usual folder is taken without reading the registry", () => {
    const git = "C:\\Program Files\\Git\\cmd\\git.exe";
    const { host, runs } = machine({
      platform: "win32",
      env: { ...windowsEnv },
      files: [git],
      outputs: { [`${git} --version`]: VERSION },
    });
    expect(ensureGitOnPath(host)).toBe(git);
    expect(runs).toEqual([`${git} --version`]);
  });

  test("Windows: only the InstallPath value names the install", () => {
    const { host } = machine({
      platform: "win32",
      env: { SystemRoot: "C:\\Windows" },
      outputs: {
        // As `reg query` prints it, with a value whose name only ends so.
        [query("HKLM")]: [
          "",
          "HKEY_LOCAL_MACHINE\\SOFTWARE\\GitForWindows",
          "    LastInstallPath    REG_SZ    C:\\Old Git",
          "    InstallPath    REG_SZ    C:\\Program Files\\Git",
          "",
          "",
        ].join("\r\n"),
      },
    });
    expect([...gitInstallLocations(host)]).toEqual([
      "C:\\Program Files\\Git\\cmd\\git.exe",
    ]);
  });

  test("Windows: a failed or empty registry answer is tolerated", () => {
    const { host, runs } = machine({
      platform: "win32",
      env: { SystemRoot: "C:\\Windows" },
      outputs: { [query("HKCU")]: "ERROR" },
    });
    expect([...gitInstallLocations(host)]).toEqual([]);
    expect(runs).toEqual([
      query("HKLM"),
      query("HKLM", "SOFTWARE\\WOW6432Node\\GitForWindows"),
      query("HKCU"),
    ]);
  });

  test("Windows: a 32-bit Git is found under WOW6432Node", () => {
    const { host } = machine({
      platform: "win32",
      env: { SystemRoot: "C:\\Windows" },
      outputs: {
        [query("HKLM", "SOFTWARE\\WOW6432Node\\GitForWindows")]:
          answer("C:\\Git32"),
      },
    });
    expect([...gitInstallLocations(host)]).toEqual(["C:\\Git32\\cmd\\git.exe"]);
  });

  // reg.exe answers in the OEM code page, so read as UTF-8 a folder with
  // other than ASCII letters comes out with replacement characters.
  test.each([
    ["HKLM", "HKEY_LOCAL_MACHINE"],
    ["HKCU", "HKEY_CURRENT_USER"],
  ])(
    "Windows: a garbled %s folder is read again through PowerShell",
    (hive, full) => {
      const powershell = `C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe -NoProfile -NonInteractive -Command [Console]::OutputEncoding=[Text.Encoding]::UTF8; (Get-ItemProperty -LiteralPath 'Registry::${full}\\SOFTWARE\\GitForWindows').InstallPath`;
      const env = { SystemRoot: "C:\\Windows" };
      const found = machine({
        platform: "win32",
        env,
        outputs: {
          [query(hive)]: answer("D:\\J\uFFFDrg\\Git"),
          [powershell]: "D:\\Jörg\\Git\r\n",
        },
      });
      expect([...gitInstallLocations(found.host)]).toEqual([
        "D:\\Jörg\\Git\\cmd\\git.exe",
      ]);
      // Without an answer the garbled folder is not offered at all.
      for (const silent of [undefined, "\r\n"]) {
        const none = machine({
          platform: "win32",
          env,
          outputs: {
            [query(hive)]: answer("D:\\J\uFFFDrg\\Git"),
            ...(silent === undefined ? {} : { [powershell]: silent }),
          },
        });
        expect([...gitInstallLocations(none.host)]).toEqual([]);
      }
    },
  );

  test.each([{}, { SystemRoot: "Windows" }])(
    "Windows: runs no reg.exe without an absolute SystemRoot (%o)",
    (env) => {
      const { host, runs } = machine({
        platform: "win32",
        env: { ...env, ProgramFiles: "Program Files", USERPROFILE: "." },
      });
      expect([...gitInstallLocations(host)]).toEqual([]);
      expect(runs).toEqual([]);
    },
  );

  test("macOS and Linux have fixed folders", () => {
    expect([
      ...gitInstallLocations(machine({ platform: "darwin" }).host),
    ]).toEqual(["/opt/homebrew/bin/git", "/usr/local/bin/git", "/usr/bin/git"]);
    for (const platform of ["linux", "freebsd"] as const)
      expect([...gitInstallLocations(machine({ platform }).host)]).toEqual([
        "/usr/bin/git",
        "/usr/local/bin/git",
        "/bin/git",
      ]);
  });
});

describe("ensureGitOnPath on this machine", () => {
  /** A script standing in for an installed git. */
  function fakeGit(body: string, mode = 0o755): string {
    const bin = tempRoot();
    const file = path.join(bin, "git");
    writeFileSync(file, `#!/bin/sh\n${body}\n`);
    chmodSync(file, mode);
    return file;
  }

  test("only a file with an execute bit can run, except on Windows", () => {
    const plain = fakeGit("echo git version 1.0.0", 0o644);
    const runnable = fakeGit("echo git version 1.0.0", 0o100 | 0o600);
    const folder = tempRoot();
    const missing = path.join(folder, "git");
    for (const platform of ["linux", "darwin"] as const) {
      expect(isExecutableFile(plain, platform)).toBe(false);
      expect(isExecutableFile(runnable, platform)).toBe(true);
      expect(isExecutableFile(folder, platform)).toBe(false);
    }
    // Windows has no execute bits: any file counts, a folder does not.
    expect(isExecutableFile(plain, "win32")).toBe(true);
    expect(isExecutableFile(folder, "win32")).toBe(false);
    expect(isExecutableFile(missing, "win32")).toBe(false);
    // Without a platform it judges for this machine.
    expect(isExecutableFile(plain)).toBe(process.platform === "win32");
    expect(isExecutableFile(missing)).toBe(false);
  });

  test.each([
    ["a file that may not be run", () => fakeGit("exit 0", 0o644)],
    [
      "a folder",
      () => {
        const bin = tempRoot();
        mkdirSync(path.join(bin, "git"));
        return path.join(bin, "git");
      },
    ],
  ])("%s named git on PATH is not Git on PATH", (_, entry) => {
    const git = fakeGit("echo git version 9.9.9");
    const bin = path.dirname(entry());
    process.env.PATH = bin;
    overrideGitLookup({ locations: () => [git] });
    expect(ensureGitOnPath()).toBe(git);
    expect(process.env.PATH).toBe(`${bin}:${path.dirname(git)}`);
  });

  test("runs the candidate and makes a bare git spawn find it", () => {
    const git = fakeGit('[ "$1" = --version ] && echo git version 9.9.9');
    process.env.PATH = tempRoot();
    overrideGitLookup({ locations: () => [git] });
    expect(ensureGitOnPath()).toBe(git);
    const spawned = spawnSync("git", ["--version"], { encoding: "utf8" });
    expect(spawned.stdout).toBe("git version 9.9.9\n");
    expect(ensureGitOnPath()).toBeNull();
  });

  test("takes a git that warns at length on stderr", () => {
    // stderr is not kept, so no amount of it can fail the run.
    const git = fakeGit(
      "/usr/bin/head -c 3000000 /dev/zero >&2; echo git version 9.9.9",
    );
    process.env.PATH = tempRoot();
    overrideGitLookup({ locations: () => [git] });
    expect(ensureGitOnPath()).toBe(git);
  });

  test("passes over a missing file, a folder, a non-executable and a failing run", () => {
    const folder = path.join(tempRoot(), "git");
    mkdirSync(folder);
    const empty = tempRoot();
    process.env.PATH = empty;
    overrideGitLookup({
      locations: () => [
        path.join(empty, "git"),
        folder,
        fakeGit("echo git version 1.0.0", 0o644),
        fakeGit("echo git version 1.0.0; exit 1"),
      ],
    });
    expect(ensureGitOnPath()).toBeNull();
    expect(process.env.PATH).toBe(empty);
  });

  test("the session hooks ask a git on PATH once, and take its answer", () => {
    const calls = path.join(tempRoot(), "calls");
    // Succeeds only for the question asked; the folder has no .git entry, so
    // only that answer makes it a repository.
    const git = fakeGit(
      `echo "$*" >> ${calls}; [ "$*" = "rev-parse --is-inside-work-tree" ]`,
    );
    process.env.PATH = path.dirname(git);
    expect(workspaceWithoutGit(tempRoot())).toBeNull();
    expect(readFileSync(calls, "utf8")).toBe(
      "rev-parse --is-inside-work-tree\n",
    );
  });

  test("the session hooks search for another git only when none ran", () => {
    const installed = fakeGit("exit 0");
    // The lookup sees no git on PATH, so a search would add the installed one.
    overrideGitLookup({
      isExecutable: (file) => file === installed,
      locations: () => [installed],
      run: () => "git version 9.9.9",
    });
    const onPath = path.dirname(fakeGit("exit 128"));
    process.env.PATH = onPath;
    workspaceWithoutGit(tempRoot());
    expect(process.env.PATH).toBe(onPath);
  });

  test("the session hooks find a git that is not on PATH", () => {
    const root = tempRoot();
    const ceiling = process.env.GIT_CEILING_DIRECTORIES;
    process.env.GIT_CEILING_DIRECTORIES = path.dirname(root);
    const git = fakeGit(
      '[ "$1" = --version ] && echo git version 9.9.9; exit 0',
    );
    overrideGitLookup({ locations: () => [git] });
    process.env.PATH = tempRoot();
    try {
      expect(workspaceWithoutGit(root)).toBeNull();
      expect(process.env.PATH).toEndWith(path.dirname(git));
    } finally {
      if (ceiling === undefined)
        Reflect.deleteProperty(process.env, "GIT_CEILING_DIRECTORIES");
      else process.env.GIT_CEILING_DIRECTORIES = ceiling;
    }
  });

  test.each([
    ["cwd", (root: string) => ({ cwd: root })],
    ["workspace_roots", (root: string) => ({ workspace_roots: [root] })],
    ["workspaceRoots", (root: string) => ({ workspaceRoots: [root] })],
    ["workspacePaths", (root: string) => ({ workspacePaths: [root] })],
  ])("a payload naming a Kibi project by %s puts git on PATH", (_, payload) => {
    const root = tempRoot();
    mkdirSync(path.join(root, ".kb"));
    writeFileSync(path.join(root, ".kb", "manifest.json"), "{}");
    const other = tempRoot();
    mkdirSync(path.join(other, ".git"));
    const git = fakeGit("echo git version 9.9.9");
    overrideGitLookup({ locations: () => [git] });
    const empty = tempRoot();
    process.env.PATH = empty;
    ensureGitForKibiProject(payload(other), {});
    expect(process.env.PATH).toBe(empty);
    ensureGitForKibiProject(payload(root), {});
    expect(process.env.PATH).toBe(`${empty}:${path.dirname(git)}`);
  });

  test("an empty cwd falls back to the project folder of the host", () => {
    const root = tempRoot();
    mkdirSync(path.join(root, ".kb"));
    writeFileSync(path.join(root, ".kb", "manifest.json"), "{}");
    const git = fakeGit("echo git version 9.9.9");
    overrideGitLookup({ locations: () => [git] });
    const empty = tempRoot();
    process.env.PATH = empty;
    // A blank cwd must not be taken for the folder the hook happens to run in.
    const elsewhere = tempRoot();
    mkdirSync(path.join(elsewhere, ".git"));
    const here = process.cwd();
    process.chdir(elsewhere);
    try {
      ensureGitForKibiProject({ cwd: " " }, { CLAUDE_PROJECT_DIR: root });
    } finally {
      process.chdir(here);
    }
    expect(process.env.PATH).toBe(`${empty}:${path.dirname(git)}`);
  });

  test("only a missing Git starts the search of the session hooks", () => {
    // A git that answers too late is there: nothing else is looked for.
    const slow = fakeGit("exec /bin/sleep 5");
    process.env.PATH = path.dirname(slow);
    let searched = 0;
    overrideGitLookup({
      isExecutable: () => false,
      locations: () => {
        searched += 1;
        return [];
      },
    });
    workspaceWithoutGit(tempRoot());
    expect(searched).toBe(0);
  }, 20_000);

  test("a hook engine in an opted-in workspace puts git on PATH", () => {
    const root = tempRoot();
    mkdirSync(path.join(root, ".kb"));
    writeFileSync(path.join(root, ".kb", "manifest.json"), "{}");
    const git = fakeGit("echo git version 9.9.9");
    overrideGitLookup({ locations: () => [git] });
    const empty = tempRoot();
    process.env.PATH = empty;
    // Its .git entry ends the upward search, whatever lies above the temp dir.
    const other = tempRoot();
    mkdirSync(path.join(other, ".git"));
    createHookEngine({ cwd: other, env: {}, stateBaseDir: tempRoot() });
    expect(process.env.PATH).toBe(empty);
    createHookEngine({ cwd: root, env: {}, stateBaseDir: tempRoot() });
    expect(process.env.PATH).toBe(`${empty}:${path.dirname(git)}`);
  });
});
