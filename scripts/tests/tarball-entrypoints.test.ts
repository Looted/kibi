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
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  entryPoints,
  missingEntryPoints,
  runVerifyTarballsIfMain,
  tarballFiles,
  tarballManifest,
  verifyTarballs,
} from "../tarball-entrypoints";

const temporary: string[] = [];

function scratch(): string {
  const directory = mkdtempSync(join(tmpdir(), "kibi-tarball-entry-"));
  temporary.push(directory);
  return directory;
}

afterEach(() => {
  for (const directory of temporary.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

/** A real tarball holding `files` (relative to `package/`) and `manifest`. */
function pack(
  directory: string,
  name: string,
  manifest: object,
  files: readonly string[],
): string {
  const staging = scratch();
  mkdirSync(join(staging, "package"), { recursive: true });
  writeFileSync(
    join(staging, "package", "package.json"),
    JSON.stringify(manifest),
  );
  for (const file of files) {
    mkdirSync(join(staging, "package", file, ".."), { recursive: true });
    writeFileSync(join(staging, "package", file), "x");
  }
  const tarball = join(directory, name);
  expect(
    spawnSync("tar", ["-czf", tarball, "-C", staging, "package"]).status,
  ).toBe(0);
  return tarball;
}

const MANIFEST = {
  name: "@getkibi/demo",
  main: "./dist/cli.js",
  module: "dist/esm.js",
  types: "./dist/cli.d.ts",
  typings: "./dist/cli.d.ts",
  bin: { demo: "bin/demo" },
  exports: {
    ".": { types: "./dist/cli.d.ts", default: "./dist/cli.js" },
    "./bin/demo": "./bin/demo",
    "./features/*": "./dist/features/*.js",
    "./lists": ["./dist/a.js", { default: "./dist/b.js" }],
    "./hidden": null,
    "./pkg": "./package.json",
  },
};

describe("entryPoints", () => {
  test("collects main, module, types, bin and every exports target once, without ./", () => {
    expect(entryPoints(MANIFEST)).toEqual([
      "bin/demo",
      "dist/a.js",
      "dist/b.js",
      "dist/cli.d.ts",
      "dist/cli.js",
      "dist/esm.js",
      "dist/features/*.js",
      "package.json",
    ]);
  });

  test("a single-string bin counts, and a manifest with no entry points has none", () => {
    expect(entryPoints({ bin: "cli.js" })).toEqual(["cli.js"]);
    expect(entryPoints({})).toEqual([]);
  });
});

describe("missingEntryPoints", () => {
  const complete = [
    "package/package.json",
    "package/bin/demo",
    "package/dist/a.js",
    "package/dist/b.js",
    "package/dist/cli.d.ts",
    "package/dist/cli.js",
    "package/dist/esm.js",
    "package/dist/features/one.js",
  ];

  test("a tarball with every target misses nothing", () => {
    expect(missingEntryPoints(MANIFEST, complete)).toEqual([]);
  });

  test("lists each target the tarball lacks, patterns included", () => {
    const without = complete.filter(
      (file) => !file.endsWith("bin/demo") && !file.includes("features"),
    );
    expect(missingEntryPoints(MANIFEST, without)).toEqual([
      "bin/demo",
      "dist/features/*.js",
    ]);
  });

  test("a pattern needs a file in the folder it names, and its dots are literal", () => {
    const manifest = { exports: { "./x/*": "./dist/x/*.js" } };
    expect(missingEntryPoints(manifest, ["package/dist/x/a.js"])).toEqual([]);
    expect(missingEntryPoints(manifest, ["package/dist/x/aXjs"])).toEqual([
      "dist/x/*.js",
    ]);
    expect(missingEntryPoints(manifest, ["package/dist/y/a.js"])).toEqual([
      "dist/x/*.js",
    ]);
  });

  test("paths are compared the way a tarball spells them, with either slash", () => {
    expect(
      missingEntryPoints({ main: "dist\\cli.js" }, ["./package/dist/cli.js"]),
    ).toEqual([]);
  });

  test("strips package/ only once on tarball entries and never on manifest targets", () => {
    expect(
      missingEntryPoints({ main: "./package/sub.js" }, [
        "package/package/sub.js",
      ]),
    ).toEqual([]);
    expect(
      missingEntryPoints({ main: "./dist/a.js" }, [
        "package/package/dist/a.js",
      ]),
    ).toEqual(["dist/a.js"]);
  });
});

describe("tarball reading", () => {
  test("lists files without directories and reads the manifest", () => {
    const directory = scratch();
    const tarball = pack(directory, "a.tgz", MANIFEST, ["dist/cli.js"]);
    expect(tarballFiles(tarball)).toEqual(
      expect.arrayContaining(["package/package.json", "package/dist/cli.js"]),
    );
    expect(tarballFiles(tarball).some((file) => file.endsWith("/"))).toBe(
      false,
    );
    expect(tarballManifest(tarball).name).toBe("@getkibi/demo");
  });

  test("names the tarball that cannot be read", () => {
    expect(() => tarballFiles("/nonexistent.tgz")).toThrow(
      "cannot list /nonexistent.tgz",
    );
    expect(() => tarballManifest("/nonexistent.tgz")).toThrow(
      "cannot read package.json from /nonexistent.tgz",
    );
  });
});

describe("verifyTarballs", () => {
  test("reports each missing target with the package and the tarball", () => {
    const directory = scratch();
    pack(directory, "good.tgz", { name: "good", main: "index.js" }, [
      "index.js",
    ]);
    pack(
      directory,
      "bad.tgz",
      { name: "bad", main: "index.js", bin: { b: "bin/b" } },
      ["index.js"],
    );
    writeFileSync(join(directory, "notes.txt"), "not a tarball");
    expect(verifyTarballs(directory)).toEqual(["bad: bad.tgz misses bin/b"]);
  });

  test("takes the listing and manifest readers it is given", () => {
    expect(
      verifyTarballs(
        "/d",
        () => ["package/index.js"],
        () => ({ name: "p", main: "gone.js" }),
        ["p.tgz"],
      ),
    ).toEqual(["p: p.tgz misses gone.js"]);
  });
});

describe("runVerifyTarballsIfMain", () => {
  test("does nothing when the module is imported", () => {
    expect(runVerifyTarballsIfMain(false)).toBe(0);
  });

  test("asks for a folder", () => {
    const lines: string[] = [];
    expect(runVerifyTarballsIfMain(true, [], (line) => lines.push(line))).toBe(
      2,
    );
    expect(lines[0]).toContain("usage:");
  });

  test("exits 1 and prints each problem for a tarball that misses a file", () => {
    const directory = scratch();
    pack(directory, "bad.tgz", { name: "bad", main: "index.js" }, []);
    const lines: string[] = [];
    expect(
      runVerifyTarballsIfMain(true, [directory], (line) => lines.push(line)),
    ).toBe(1);
    expect(lines).toEqual(["bad: bad.tgz misses index.js"]);
  });

  test("prints to stderr unless told where to write", () => {
    const directory = scratch();
    pack(directory, "bad.tgz", { name: "bad", main: "index.js" }, []);
    const spy = spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(runVerifyTarballsIfMain(true, [directory])).toBe(1);
      expect(spy).toHaveBeenCalledWith("bad: bad.tgz misses index.js");
    } finally {
      spy.mockRestore();
    }
  });

  test("exits 0 for complete tarballs", () => {
    const directory = scratch();
    pack(directory, "ok.tgz", { name: "ok", main: "index.js" }, ["index.js"]);
    expect(runVerifyTarballsIfMain(true, [directory], () => {})).toBe(0);
  });
});
