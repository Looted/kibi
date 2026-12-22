import { afterEach, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  LOCAL_EXCLUDES,
  excludeInstall,
  matrixCellFromEnv,
  pathWithoutKibi,
} from "./install-matrix.js";

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

describe("matrixCellFromEnv", () => {
  test("no matrix variable selects the built source", () => {
    expect(matrixCellFromEnv({})).toBeNull();
    expect(matrixCellFromEnv({ KIBI_TEST_TARBALLS: "/t" })).toBeNull();
  });

  test("a manager, a layout and the tarball folder select a cell", () => {
    expect(
      matrixCellFromEnv({
        KIBI_MATRIX_MANAGER: "pnpm",
        KIBI_MATRIX_LAYOUT: "member",
        KIBI_TEST_TARBALLS: "/t",
      }),
    ).toEqual({ manager: "pnpm", layout: "member", tarballs: "/t" });
  });

  test("a half-set or unknown selection is an error, never a silent fallback to the source", () => {
    const base = { KIBI_TEST_TARBALLS: "/t" };
    expect(() =>
      matrixCellFromEnv({ ...base, KIBI_MATRIX_MANAGER: "npm" }),
    ).toThrow("KIBI_MATRIX_LAYOUT must be one of root, member, got undefined");
    expect(() =>
      matrixCellFromEnv({ ...base, KIBI_MATRIX_LAYOUT: "root" }),
    ).toThrow("KIBI_MATRIX_MANAGER must be one of npm, pnpm, yarn, bun");
    expect(() =>
      matrixCellFromEnv({
        ...base,
        KIBI_MATRIX_MANAGER: "pip",
        KIBI_MATRIX_LAYOUT: "root",
      }),
    ).toThrow("got pip");
    expect(() =>
      matrixCellFromEnv({
        KIBI_MATRIX_MANAGER: "npm",
        KIBI_MATRIX_LAYOUT: "root",
        KIBI_TEST_TARBALLS: "",
      }),
    ).toThrow("KIBI_TEST_TARBALLS must name the folder");
  });
});

describe("pathWithoutKibi", () => {
  test("drops every folder that holds a kibi", () => {
    const holders = new Set(["/src/bin", "/proj/node_modules/.bin"]);
    expect(
      pathWithoutKibi(
        ["/usr/bin", "/src/bin", "", "/proj/node_modules/.bin", "/bin"].join(
          path.delimiter,
        ),
        (file) => holders.has(path.dirname(file)),
      ),
    ).toBe(["/usr/bin", "/bin"].join(path.delimiter));
  });

  test("an empty PATH stays empty", () => {
    expect(pathWithoutKibi("", () => false)).toBe("");
  });

  test("the process PATH is read by default", () => {
    expect(pathWithoutKibi()).not.toContain(
      path.join(import.meta.dir, "../../bin"),
    );
  });

  test("preserves shared toolchain binaries when kibi is installed in the same directory", () => {
    const shared = mkdtempSync(path.join(os.tmpdir(), "kibi-shared-bin-"));
    roots.push(shared);
    writeFileSync(path.join(shared, "node"), "#!/bin/sh\n");
    writeFileSync(path.join(shared, "kibi"), "#!/bin/sh\n");
    const filtered = pathWithoutKibi(shared);
    expect(filtered).not.toBe("");
    expect(filtered).not.toBe(shared);
    expect(existsSync(path.join(filtered, "node"))).toBe(true);
    expect(existsSync(path.join(filtered, "kibi"))).toBe(false);
  });
});

describe("excludeInstall", () => {
  test("keeps the install's folders and lockfiles out of git status", () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "kibi-exclude-"));
    roots.push(root);
    excludeInstall(root);
    const written = readFileSync(
      path.join(root, ".git", "info", "exclude"),
      "utf8",
    );
    expect(written.trim().split("\n")).toEqual(LOCAL_EXCLUDES);
    expect(LOCAL_EXCLUDES).toContain("node_modules/");
  });
});
