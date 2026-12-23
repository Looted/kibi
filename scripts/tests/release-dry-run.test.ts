/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { InstallResult } from "../install-layouts";
import {
  type Command,
  type DryRunDependencies,
  binNames,
  dryRun,
  hasPendingChangesets,
  parseArguments,
  parseManagers,
  realDependencies,
  releaseCommands,
  runDryRunIfMain,
  staleOutputs,
  tarballManifestOf,
} from "../release-dry-run";

const temporary: string[] = [];

/** A temporary folder that is removed after the test. */
function scratch(prefix = "kibi-dry-run-"): string {
  const directory = mkdtempSync(join(tmpdir(), prefix));
  temporary.push(directory);
  return directory;
}

afterEach(() => {
  for (const directory of temporary.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("staleOutputs", () => {
  test("finds node_modules and dist at the root and in each package", () => {
    const present = new Set([
      "/c/node_modules",
      "/c/packages/cli/dist",
      "/c/packages/mcp/node_modules",
    ]);
    expect(
      staleOutputs(
        "/c",
        (file) => present.has(file),
        (directory) =>
          directory === "/c/packages" ? ["cli", "mcp", "core"] : [],
      ),
    ).toEqual([
      "/c/node_modules",
      "/c/packages/cli/dist",
      "/c/packages/mcp/node_modules",
    ]);
  });

  test("a clean clone has none", () => {
    expect(
      staleOutputs(
        "/c",
        () => false,
        () => ["cli"],
      ),
    ).toEqual([]);
  });
});

describe("hasPendingChangesets", () => {
  test("a changeset other than the README is pending", () => {
    expect(
      hasPendingChangesets("/c", () => ["README.md", "config.json", "a.md"]),
    ).toBe(true);
    expect(hasPendingChangesets("/c", () => ["README.md", "config.json"])).toBe(
      false,
    );
    expect(hasPendingChangesets("/c", () => [])).toBe(false);
  });
});

describe("releaseCommands", () => {
  test("versions, refreshes and packs, in that order, when changesets are pending", () => {
    const commands = releaseCommands("/c", "/t", true);
    expect(commands.map((command) => command.args.join(" "))).toEqual([
      "install --frozen-lockfile",
      "run version-packages",
      "run release:refresh",
      "run scripts/pack-packages.ts --slice ci-pack --destination /t",
    ]);
    expect(commands.every((command) => command.cwd === "/c")).toBe(true);
  });

  test("skips versioning when nothing is pending", () => {
    expect(
      releaseCommands("/c", "/t", false).map((command) => command.args[1]),
    ).toEqual([
      "--frozen-lockfile",
      "release:refresh",
      "scripts/pack-packages.ts",
    ]);
  });
});

describe("parseManagers and binNames", () => {
  test("splits a list and rejects an unknown manager", () => {
    expect(parseManagers("npm, bun")).toEqual(["npm", "bun"]);
    expect(() => parseManagers("npm,pip")).toThrow(
      "unknown package manager pip",
    );
  });

  test("a bin is linked under the names of its map, or the package name for a string", () => {
    expect(binNames({ name: "a", bin: { x: "bin/x", y: "bin/y" } })).toEqual([
      "x",
      "y",
    ]);
    expect(binNames({ name: "@getkibi/cli", bin: "bin/cli" })).toEqual(["cli"]);
    expect(binNames({ name: "plain", bin: "bin/p" })).toEqual(["plain"]);
    expect(binNames({ name: "none" })).toEqual([]);
  });
});

describe("dryRun", () => {
  type Scenario = {
    failing?: string;
    stale?: boolean;
    pending?: boolean;
    missingBin?: boolean;
    problems?: InstallResult["problems"];
    versionStatus?: number;
    tarballProblems?: string[];
  };

  function run(scenario: Scenario = {}, ref: string | null = "abc123") {
    const commands: Command[] = [];
    const log: string[] = [];
    const made: string[] = [];
    const dependencies: DryRunDependencies = {
      run: (command) => {
        commands.push(command);
        if (command.command === "git" && command.args[0] === scenario.failing)
          return 128;
        if (
          command.args.includes("release:refresh") &&
          scenario.failing === "refresh"
        )
          return 1;
        if (command.args[0] === "--version") return scenario.versionStatus ?? 0;
        return 0;
      },
      exists: (file) =>
        scenario.stale && file === "/w/clone/packages/cli/dist"
          ? true
          : file.endsWith(".bin/mcp")
            ? !scenario.missingBin
            : file.includes(".bin/"),
      list: (directory) => {
        if (directory === "/w/clone/packages") return ["cli"];
        if (directory === "/w/clone/.changeset")
          return scenario.pending ? ["x.md"] : ["README.md"];
        if (directory === "/w/tarballs") return ["a.tgz", "b.tgz", "notes.txt"];
        return [];
      },
      mkdir: (directory) => made.push(directory),
      log: (line) => log.push(line),
    };
    const installs: Array<{ manager: string; direct?: readonly string[] }> = [];
    const problems = dryRun(
      {
        source: "/src",
        ref: ref ?? undefined,
        managers: ["npm", "bun"],
        work: "/w",
      },
      dependencies,
      {
        readManifest: (file): { name: string; bin: Record<string, string> } =>
          file.endsWith("a.tgz")
            ? { name: "@getkibi/cli", bin: { kibi: "bin/kibi" } }
            : { name: "@getkibi/mcp", bin: { mcp: "bin/mcp" } },
        verify: () => scenario.tarballProblems ?? [],
        overrides: () => ({
          "@getkibi/cli": "file:/w/tarballs/a.tgz",
          "@getkibi/mcp": "file:/w/tarballs/b.tgz",
        }),
        install: (options) => {
          installs.push({ manager: options.manager, direct: options.direct });
          return {
            kibi: `/w/install-${options.manager}/node_modules/.bin/kibi`,
            output: "",
            problems: scenario.problems ?? [],
          };
        },
      },
    );
    return { problems, commands, installs, log, made };
  }

  test("clones, checks out the ref, builds, packs and installs with every manager", () => {
    const { problems, commands, installs, made } = run({ pending: true });
    expect(problems).toEqual([]);
    expect(
      commands.map((command) => `${command.command} ${command.args.join(" ")}`),
    ).toEqual([
      "git clone --no-hardlinks --quiet /src /w/clone",
      "git checkout --quiet -B release-dry-run abc123",
      "bun install --frozen-lockfile",
      "bun run version-packages",
      "bun run release:refresh",
      "bun run scripts/pack-packages.ts --slice ci-pack --destination /w/tarballs",
      "/w/install-npm/node_modules/.bin/kibi --version",
      "/w/install-bun/node_modules/.bin/kibi --version",
    ]);
    expect(installs.map((install) => install.manager)).toEqual(["npm", "bun"]);
    expect(made).toEqual(["/w/install-npm", "/w/install-bun"]);
  });

  test("without a ref the clone's HEAD is used on a local branch, and with no changesets nothing is versioned", () => {
    const { commands } = run({}, null);
    expect(
      commands
        .filter((command) => command.args[0] === "checkout")
        .map((command) => command.args.join(" ")),
    ).toEqual(["checkout --quiet -B release-dry-run HEAD"]);
    expect(
      commands.some((command) => command.args.includes("version-packages")),
    ).toBe(false);
  });

  test("a clone that holds build output is refused", () => {
    expect(() => run({ stale: true })).toThrow(
      "the clone is not clean: /w/clone/packages/cli/dist",
    );
  });

  test("a step that fails stops the run with its name", () => {
    expect(() => run({ failing: "clone" })).toThrow("clone failed (exit 128)");
    expect(() => run({ failing: "checkout" })).toThrow(
      "checkout failed (exit 128)",
    );
    expect(() => run({ failing: "refresh" })).toThrow(
      "release step 2 failed (exit 1)",
    );
  });

  test("reports the tarball gaps, the install warnings, a bin that is not linked and a kibi that does not run", () => {
    const { problems } = run({
      tarballProblems: ["@getkibi/cli: a.tgz misses dist/cli.js"],
      problems: [
        {
          kind: "peer-dependency",
          line: '  warning "a" has unmet peer dependency "b".  ',
        },
      ],
      missingBin: true,
      versionStatus: 3,
    });
    expect(problems).toEqual([
      "@getkibi/cli: a.tgz misses dist/cli.js",
      'npm: peer-dependency: warning "a" has unmet peer dependency "b".',
      "npm: @getkibi/mcp links no mcp into node_modules/.bin",
      "npm: the installed kibi --version exited 3",
      'bun: peer-dependency: warning "a" has unmet peer dependency "b".',
      "bun: @getkibi/mcp links no mcp into node_modules/.bin",
      "bun: the installed kibi --version exited 3",
    ]);
  });
});

describe("command line", () => {
  test("reads flag and value pairs and rejects anything else", () => {
    expect(parseArguments(["--source", "/s", "--ref", "abc"])).toEqual({
      source: "/s",
      ref: "abc",
    });
    expect(parseArguments([])).toEqual({});
    expect(() => parseArguments(["--ref"])).toThrow("usage:");
    expect(() => parseArguments(["ref", "abc"])).toThrow("got ref");
    expect(() => parseArguments(["--unknown", "value"])).toThrow(
      "got --unknown",
    );
  });

  test("does nothing when imported", () => {
    expect(runDryRunIfMain(false)).toBe(0);
  });

  function fakeDependencies(status: number): {
    dependencies: DryRunDependencies;
    log: string[];
    commands: Command[];
    made: string[];
  } {
    const log: string[] = [];
    const commands: Command[] = [];
    const made: string[] = [];
    return {
      log,
      commands,
      made,
      dependencies: {
        run: (command) => {
          commands.push(command);
          return command.args.includes("release:refresh") ? status : 0;
        },
        exists: () => false,
        list: () => [],
        mkdir: (directory) => {
          made.push(directory);
        },
        log: (line) => log.push(line),
      },
    };
  }

  test("fails the run when a step fails, working in the folder it is given", () => {
    const work = join(mkdtempSync(join(tmpdir(), "kibi-dry-run-")), "nested");
    temporary.push(join(work, ".."));
    const { dependencies, made } = fakeDependencies(1);
    expect(() =>
      runDryRunIfMain(true, ["--work", work, "--source", "."], dependencies),
    ).toThrow("release step 2 failed");
    expect(made).toContain(work);
  });

  test("passes with no problems and fails with the ones found", () => {
    const work = scratch("kibi-dry-run-");
    const { dependencies, log } = fakeDependencies(0);
    const tools = {
      verify: () => [],
      overrides: () => ({}),
      install: () => ({ kibi: "/k", output: "", problems: [] }),
    };
    const args = ["--work", work, "--managers", "npm"];
    expect(runDryRunIfMain(true, args, dependencies, tools)).toBe(0);
    expect(log.at(-1)).toBe("release dry run: no problems");
    const errors: unknown[] = [];
    const original = console.error;
    console.error = (line: unknown) => errors.push(line);
    try {
      expect(
        runDryRunIfMain(true, args, dependencies, {
          ...tools,
          verify: () => ["p: p.tgz misses x"],
        }),
      ).toBe(1);
    } finally {
      console.error = original;
    }
    expect(errors).toEqual(["release dry run: p: p.tgz misses x"]);
  });

  test("uses a temporary folder when none is given and the current directory as source", () => {
    const { dependencies, commands } = fakeDependencies(1);
    expect(() => runDryRunIfMain(true, [], dependencies)).toThrow(
      "release step 2 failed",
    );
    const clone = commands[0] as Command;
    expect(clone.args.at(-2)).toBe(process.cwd());
    temporary.push(clone.cwd);
  });
});

describe("the real dependencies", () => {
  test("run a command and answer with its exit status", () => {
    const cwd = scratch("kibi-dry-run-real-");
    expect(realDependencies.run({ command: "true", args: [], cwd })).toBe(0);
    expect(realDependencies.run({ command: "false", args: [], cwd })).toBe(1);
    expect(
      realDependencies.run({ command: "kibi-no-such-command", args: [], cwd }),
    ).toBe(1);
  });

  test("list a folder, or nothing where there is none", () => {
    const cwd = scratch("kibi-dry-run-real-");
    writeFileSync(join(cwd, "a.txt"), "x");
    expect(realDependencies.list(cwd)).toEqual(["a.txt"]);
    expect(realDependencies.list(join(cwd, "missing"))).toEqual([]);
    expect(realDependencies.exists(join(cwd, "a.txt"))).toBe(true);
  });

  test("make a folder and its parents", () => {
    const cwd = scratch("kibi-dry-run-real-");
    realDependencies.mkdir(join(cwd, "a", "b"));
    expect(realDependencies.exists(join(cwd, "a", "b"))).toBe(true);
  });

  test("log to the console", () => {
    const lines: unknown[] = [];
    const original = console.log;
    console.log = (line: unknown) => lines.push(line);
    try {
      realDependencies.log("hello");
    } finally {
      console.log = original;
    }
    expect(lines).toEqual(["hello"]);
  });

  test("read the manifest of a tarball", () => {
    const cwd = scratch("kibi-dry-run-real-");
    mkdirSync(join(cwd, "package"));
    writeFileSync(
      join(cwd, "package", "package.json"),
      JSON.stringify({ name: "p", bin: "x.js" }),
    );
    const tarball = join(cwd, "p.tgz");
    spawnSync("tar", ["-czf", tarball, "-C", cwd, "package"]);
    expect(tarballManifestOf(tarball)).toEqual({ name: "p", bin: "x.js" });
  });
});
