/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { spawnSync } from "node:child_process";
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
import { join } from "node:path";
import {
  type InstallDependencies,
  LAYOUTS,
  MEMBER_FOLDER,
  PACKAGE_MANAGERS,
  installCommand,
  installDirectory,
  installKibi,
  installProblems,
  kibiBinaryCandidates,
  projectFiles,
  readTarballManifest,
  tarballOverrides,
  yarnCacheFolder,
} from "../install-layouts";

const temporary: string[] = [];

function scratch(): string {
  const directory = mkdtempSync(join(tmpdir(), "kibi-install-layouts-"));
  temporary.push(directory);
  return directory;
}

afterEach(() => {
  for (const directory of temporary.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

const OVERRIDES = {
  "@getkibi/cli": "file:/t/getkibi-cli-1.0.0.tgz",
  "@getkibi/core": "file:/t/getkibi-core-1.0.0.tgz",
};

describe("tarballOverrides", () => {
  const manifests: Record<string, object> = {
    "/t/getkibi-cli-1.0.0.tgz": {
      name: "@getkibi/cli",
      dependencies: { "@getkibi/core": "^1", ajv: "^8" },
    },
    "/t/getkibi-core-1.0.0.tgz": {
      name: "@getkibi/core",
      optionalDependencies: { "@getkibi/swipl": "^1" },
    },
    "/t/getkibi-swipl-1.0.0.tgz": {
      name: "@getkibi/swipl",
      peerDependencies: { "@getkibi/cli": "^1" },
    },
    "/t/getkibi-mcp-1.0.0.tgz": { name: "@getkibi/mcp" },
  };
  const read = (file: string) => manifests[file] as { name: string };
  const names = [
    "getkibi-mcp-1.0.0.tgz",
    "getkibi-swipl-1.0.0.tgz",
    "README.md",
    "getkibi-core-1.0.0.tgz",
    "getkibi-cli-1.0.0.tgz",
  ];

  test("names every tarball by the package its manifest declares, sorted", () => {
    expect(tarballOverrides("/t", undefined, read, names)).toEqual({
      "@getkibi/cli": "file:/t/getkibi-cli-1.0.0.tgz",
      "@getkibi/core": "file:/t/getkibi-core-1.0.0.tgz",
      "@getkibi/mcp": "file:/t/getkibi-mcp-1.0.0.tgz",
      "@getkibi/swipl": "file:/t/getkibi-swipl-1.0.0.tgz",
    });
  });

  test("with roots, keeps only what the roots reach through dependencies of any kind", () => {
    const reached = tarballOverrides("/t", ["@getkibi/cli"], read, names);
    expect(Object.keys(reached)).toEqual([
      "@getkibi/cli",
      "@getkibi/core",
      "@getkibi/swipl",
    ]);
  });

  test("ignores a root and a dependency that have no tarball", () => {
    expect(
      tarballOverrides("/t", ["nope", "@getkibi/mcp"], read, names),
    ).toEqual({
      "@getkibi/mcp": "file:/t/getkibi-mcp-1.0.0.tgz",
    });
  });

  test("lists the folder when no names are given", () => {
    const directory = scratch();
    writeFileSync(join(directory, "notes.txt"), "x");
    expect(tarballOverrides(directory)).toEqual({});
  });
});

describe("readTarballManifest", () => {
  test("reads the package.json of a real tarball", () => {
    const directory = scratch();
    mkdirSync(join(directory, "package"));
    writeFileSync(
      join(directory, "package", "package.json"),
      JSON.stringify({ name: "@getkibi/demo", version: "1.0.0" }),
    );
    const tarball = join(directory, "getkibi-demo-1.0.0.tgz");
    expect(
      spawnSync("tar", ["-czf", tarball, "-C", directory, "package"]).status,
    ).toBe(0);
    expect(readTarballManifest(tarball).name).toBe("@getkibi/demo");
  });

  test("names the file when it cannot be read", () => {
    expect(() => readTarballManifest("/nonexistent/x.tgz")).toThrow(
      "cannot read package.json from /nonexistent/x.tgz",
    );
  });
});

describe("projectFiles", () => {
  test("a root layout depends on the packed CLI and pins every sibling to its tarball", () => {
    const npm = JSON.parse(
      projectFiles("npm", "root", OVERRIDES)["package.json"] as string,
    );
    expect(npm.devDependencies).toEqual({
      "@getkibi/cli": OVERRIDES["@getkibi/cli"],
    });
    expect(npm.overrides).toEqual(OVERRIDES);
    expect(npm.workspaces).toBeUndefined();
    const pnpm = JSON.parse(
      projectFiles("pnpm", "root", OVERRIDES)["package.json"] as string,
    );
    expect(pnpm.pnpm).toEqual({ overrides: OVERRIDES });
    const yarn = JSON.parse(
      projectFiles("yarn", "root", OVERRIDES)["package.json"] as string,
    );
    expect(yarn.resolutions).toEqual(OVERRIDES);
    const bun = JSON.parse(
      projectFiles("bun", "root", OVERRIDES)["package.json"] as string,
    );
    expect(bun.overrides).toEqual(OVERRIDES);
  });

  test("a member layout puts the dependency in one member of a workspace", () => {
    for (const manager of ["npm", "yarn", "bun"] as const) {
      const files = projectFiles(manager, "member", OVERRIDES);
      expect(Object.keys(files).sort()).toEqual([
        "package.json",
        `${MEMBER_FOLDER}/package.json`,
        "packages/lib/package.json",
      ]);
      const root = JSON.parse(files["package.json"] as string);
      expect(root.workspaces).toEqual(["packages/*"]);
      expect(root.devDependencies).toBeUndefined();
      const member = JSON.parse(
        files[`${MEMBER_FOLDER}/package.json`] as string,
      );
      expect(member.devDependencies).toEqual({
        "@getkibi/cli": OVERRIDES["@getkibi/cli"],
      });
    }
    const pnpm = projectFiles("pnpm", "member", OVERRIDES);
    expect(pnpm["pnpm-workspace.yaml"]).toContain("packages/*");
    expect(
      JSON.parse(pnpm["package.json"] as string).workspaces,
    ).toBeUndefined();
  });

  test("direct dependencies can be several packages, and every one needs a tarball", () => {
    const root = JSON.parse(
      projectFiles("npm", "root", OVERRIDES, Object.keys(OVERRIDES))[
        "package.json"
      ] as string,
    );
    expect(root.devDependencies).toEqual(OVERRIDES);
    expect(() =>
      projectFiles("npm", "root", OVERRIDES, ["@getkibi/mcp"]),
    ).toThrow("no @getkibi/mcp tarball to install");
    expect(() => projectFiles("npm", "root", {})).toThrow(
      "no @getkibi/cli tarball to install",
    );
  });
});

describe("where and how a layout installs", () => {
  test("each package manager has its own install command", () => {
    expect(
      PACKAGE_MANAGERS.map((manager) => installCommand(manager).command),
    ).toEqual(["npm", "pnpm", "yarn", "bun"]);
    expect(installCommand("npm").args).toContain("install");
  });

  test("the install starts in the folder of the layout", () => {
    expect(installDirectory("root", "/p")).toBe("/p");
    expect(installDirectory("member", "/p")).toBe(`/p/${MEMBER_FOLDER}`);
  });

  test("the member's own bin is looked for before the root's", () => {
    expect(kibiBinaryCandidates("root", "/p")).toEqual([
      "/p/node_modules/.bin/kibi",
    ]);
    expect(kibiBinaryCandidates("member", "/p")).toEqual([
      `/p/${MEMBER_FOLDER}/node_modules/.bin/kibi`,
      "/p/node_modules/.bin/kibi",
    ]);
    expect([...LAYOUTS]).toEqual(["root", "member"]);
  });
});

describe("installProblems", () => {
  test("names peer dependency, deprecated and engine warnings of each package manager", () => {
    const output = [
      "npm warn deprecated inflight@1.0.6: This module is not supported",
      "npm warn EBADENGINE Unsupported engine {",
      "npm warn ERESOLVE overriding peer dependency",
      " WARN  Issues with peer dependencies found",
      " WARN  deprecated glob@7.2.3: Glob versions prior to v9",
      ' WARN  Unsupported engine: wanted: {"node":">=26"}',
      'warning "a > b@1" has unmet peer dependency "c@2".',
      'warning b@1: The engine "bun" appears to be invalid.',
      'warning x@1: The engine "node" is incompatible with this module.',
      'warn: incorrect peer dependency "typescript@^5"',
      "warn: deprecated rimraf@3.0.2",
    ].join("\n");
    expect(installProblems(output).map((problem) => problem.kind)).toEqual([
      "deprecated",
      "engine",
      "peer-dependency",
      "peer-dependency",
      "deprecated",
      "engine",
      "peer-dependency",
      "engine",
      "peer-dependency",
      "deprecated",
    ]);
  });

  test("ignores other warnings and every line that is not a warning", () => {
    expect(
      installProblems(
        [
          "npm warn config global `--global` is deprecated",
          "warning package.json: No license field",
          "added 63 packages in 3s",
          "the peer dependency of a deprecated package, said in prose",
        ].join("\n"),
      ).map((problem) => problem.line),
    ).toEqual(["npm warn config global `--global` is deprecated"]);
  });
});

describe("yarnCacheFolder", () => {
  test("names the folder by every tarball's bytes", () => {
    const bytes: Record<string, string> = {
      "/t/getkibi-cli-1.0.0.tgz": "cli",
      "/t/getkibi-core-1.0.0.tgz": "core",
    };
    const read = (file: string) => Buffer.from(bytes[file]);
    const first = yarnCacheFolder(OVERRIDES, read, "/tmp");
    expect(first).toMatch(/^\/tmp\/kibi-yarn-cache-[0-9a-f]{16}$/);
    expect(yarnCacheFolder(OVERRIDES, read, "/tmp")).toBe(first);
    bytes["/t/getkibi-core-1.0.0.tgz"] = "rebuilt core";
    expect(yarnCacheFolder(OVERRIDES, read, "/tmp")).not.toBe(first);
  });

  test("reads the tarballs from disk by default", () => {
    const dir = scratch();
    const file = join(dir, "a.tgz");
    writeFileSync(file, "a");
    expect(yarnCacheFolder({ a: `file:${file}` })).toContain(
      "kibi-yarn-cache-",
    );
  });

  test("uses YARN_CACHE_FOLDER when set and purges overridden entries first", () => {
    const cache = scratch();
    const kibiEntry = join(cache, "v6", "npm-@getkibi-cli-1.0.0-abc123");
    const otherEntry = join(cache, "v6", "npm-zod-3.23.0-def456");
    mkdirSync(kibiEntry, { recursive: true });
    mkdirSync(otherEntry, { recursive: true });
    writeFileSync(join(cache, ".tmp"), "");
    const calls: string[] = [];
    installKibi(
      {
        manager: "yarn",
        layout: "root",
        projectDir: scratch(),
        overrides: OVERRIDES,
        env: { YARN_CACHE_FOLDER: cache },
      },
      {
        run: (command, args) => {
          calls.push([command, ...args].join(" "));
          return { status: 0, stdout: "", stderr: "", error: undefined };
        },
        exists: () => true,
      },
    );
    expect(calls).toEqual([
      `yarn install --non-interactive --cache-folder ${cache}`,
    ]);
    expect(existsSync(kibiEntry)).toBe(false);
    expect(existsSync(otherEntry)).toBe(true);
    // Missing cache folder is also tolerated without error.
    installKibi(
      {
        manager: "yarn",
        layout: "root",
        projectDir: scratch(),
        overrides: OVERRIDES,
        env: { YARN_CACHE_FOLDER: join(cache, "does-not-exist") },
      },
      {
        run: () => ({ status: 0, stdout: "", stderr: "", error: undefined }),
        exists: () => true,
      },
    );
  });
});

describe("installKibi", () => {
  const ok = (stdout = "", stderr = "") => ({
    status: 0,
    stdout,
    stderr,
    error: undefined,
  });

  test("writes the project, installs from the layout's folder and reports the binary and problems", () => {
    const projectDir = scratch();
    const calls: Array<{
      command: string;
      cwd: string;
      ci: string | undefined;
    }> = [];
    const dependencies: InstallDependencies = {
      run: (command, _args, options) => {
        calls.push({ command, cwd: options.cwd, ci: options.env.CI });
        return ok("added", "npm warn deprecated old@1: gone");
      },
      exists: (file) =>
        file.endsWith(`${MEMBER_FOLDER}/node_modules/.bin/kibi`),
    };
    const result = installKibi(
      { manager: "npm", layout: "member", projectDir, overrides: OVERRIDES },
      dependencies,
    );
    expect(calls).toEqual([
      { command: "npm", cwd: join(projectDir, MEMBER_FOLDER), ci: "true" },
    ]);
    expect(result.kibi).toBe(
      join(projectDir, MEMBER_FOLDER, "node_modules/.bin/kibi"),
    );
    expect(result.problems.map((problem) => problem.kind)).toEqual([
      "deprecated",
    ]);
    expect(existsSync(join(projectDir, MEMBER_FOLDER, "package.json"))).toBe(
      true,
    );
    expect(readFileSync(join(projectDir, "package.json"), "utf8")).toContain(
      "workspaces",
    );
  });

  test("passes the extra environment and installs several direct packages", () => {
    const projectDir = scratch();
    let seen: NodeJS.ProcessEnv = {};
    installKibi(
      {
        manager: "bun",
        layout: "root",
        projectDir,
        overrides: OVERRIDES,
        direct: Object.keys(OVERRIDES),
        env: { PATH: "/only" },
      },
      {
        run: (_command, _args, options) => {
          seen = options.env;
          return ok();
        },
        exists: () => true,
      },
    );
    expect(seen.PATH).toBe("/only");
    expect(
      JSON.parse(readFileSync(join(projectDir, "package.json"), "utf8"))
        .devDependencies,
    ).toEqual(OVERRIDES);
  });

  test("gives Yarn a cache folder named by the tarballs' contents", () => {
    const calls: string[] = [];
    installKibi(
      {
        manager: "yarn",
        layout: "root",
        projectDir: scratch(),
        overrides: OVERRIDES,
      },
      {
        run: (command, args) => {
          calls.push([command, ...args].join(" "));
          return { status: 0, stdout: "", stderr: "", error: undefined };
        },
        exists: () => true,
        yarnCacheFolder: () => "/cache/abc",
      },
    );
    expect(calls).toEqual([
      "yarn install --non-interactive --cache-folder /cache/abc",
    ]);
  });

  test("throws the output of an install that fails", () => {
    expect(() =>
      installKibi(
        {
          manager: "pnpm",
          layout: "root",
          projectDir: scratch(),
          overrides: OVERRIDES,
        },
        {
          run: () => ({
            status: 1,
            stdout: "",
            stderr: "ERR_PNPM_NOPE",
            error: undefined,
          }),
          exists: () => true,
        },
      ),
    ).toThrow(/pnpm install .*failed \(1\)[\s\S]*ERR_PNPM_NOPE/);
  });

  test("throws a failure to start the package manager", () => {
    const failure = new Error("spawn yarn ENOENT");
    expect(() =>
      installKibi(
        {
          manager: "yarn",
          layout: "root",
          projectDir: scratch(),
          overrides: OVERRIDES,
        },
        {
          run: () => ({ status: null, stdout: "", stderr: "", error: failure }),
          exists: () => true,
          yarnCacheFolder: () => "/cache",
        },
      ),
    ).toThrow(failure);
  });

  test("throws when the install leaves no kibi binary", () => {
    expect(() =>
      installKibi(
        {
          manager: "npm",
          layout: "root",
          projectDir: scratch(),
          overrides: OVERRIDES,
        },
        { run: () => ok(), exists: () => false },
      ),
    ).toThrow("npm installed no kibi binary for the root layout");
  });

  test("runs the real package manager named on PATH and finds what it installed", () => {
    const projectDir = scratch();
    const bin = scratch();
    // A stand-in `npm` that installs a kibi binary and says nothing.
    writeFileSync(
      join(bin, "npm"),
      "#!/bin/sh\nmkdir -p node_modules/.bin && : > node_modules/.bin/kibi\n",
    );
    chmodSync(join(bin, "npm"), 0o755);
    const result = installKibi({
      manager: "npm",
      layout: "root",
      projectDir,
      overrides: OVERRIDES,
      env: { PATH: `${bin}:/usr/bin:/bin` },
    });
    expect(result.kibi).toBe(join(projectDir, "node_modules/.bin/kibi"));
    expect(result.problems).toEqual([]);
  });

  test("creates a temporary Yarn cache folder when none is configured and cleans it up", () => {
    const tarball = join(scratch(), "getkibi-cli-1.0.0.tgz");
    writeFileSync(tarball, "tgz-bytes");
    let onExit: (() => void) | undefined;
    const onceSpy = spyOn(process, "once").mockImplementation(((
      event: string,
      listener: () => void,
    ) => {
      if (event === "exit") onExit = listener;
      return process;
    }) as never);
    let seenArgs: readonly string[] = [];
    try {
      installKibi(
        {
          manager: "yarn",
          layout: "root",
          projectDir: scratch(),
          overrides: { "@getkibi/cli": `file:${tarball}` },
          env: { YARN_CACHE_FOLDER: undefined },
        },
        {
          run: (_command, args) => {
            seenArgs = args;
            return ok();
          },
          exists: () => true,
        },
      );
    } finally {
      onceSpy.mockRestore();
    }
    const flagIndex = seenArgs.indexOf("--cache-folder");
    expect(flagIndex).toBeGreaterThanOrEqual(0);
    const cacheDir = seenArgs[flagIndex + 1] as string;
    mkdirSync(cacheDir, { recursive: true });
    expect(existsSync(cacheDir)).toBe(true);
    expect(onExit).toBeDefined();
    onExit?.();
    expect(existsSync(cacheDir)).toBe(false);
  });
});
