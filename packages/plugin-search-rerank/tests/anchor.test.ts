// executable_for TEST-search-confidence-anchor
import { afterAll, describe, expect, test } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import type { SearchRerankRequirement } from "@getkibi/plugin-sdk";

import {
  anchorBand,
  contextFiles,
  linkedRequirements,
  normalizePath,
} from "../src/anchor.js";

const requirement = (
  id: string,
  ...sourceFiles: string[]
): SearchRerankRequirement => ({
  id,
  title: id,
  statement: id,
  status: "open",
  subjects: [],
  supersedes: [],
  sourceFiles,
});

const cards = ["a", "b", "c", "d"].map((id) => ({ id }));

describe("path matching", () => {
  const root = "/work/repo";
  const posix = (file: string) => normalizePath(file, root, "linux");
  const links = (
    named: readonly string[],
    requirements: readonly SearchRerankRequirement[],
    system = "linux",
    from = root,
  ) => [
    ...linkedRequirements(
      contextFiles(named, from, system),
      requirements,
      from,
      system,
    ),
  ];
  const repo = [
    requirement("top", "index.ts"),
    requirement("deep", "packages/cli/src/index.ts"),
    requirement("other", "packages/mcp/src/index.ts"),
    requirement("search", "packages/cli/src/decision-search.ts"),
    requirement("second", "src/b.ts", "packages/cli/src/decision-search.ts"),
    requirement("unlinked"),
    requirement("blank", ""),
  ];

  test("reads a file as its path from the workspace root", () => {
    expect(posix("./src/a.ts")).toBe("src/a.ts");
    expect(posix("src/./x/../a.ts")).toBe("src/a.ts");
    expect(posix("/work/repo/src/a.ts")).toBe("src/a.ts");
    expect(posix("src\\a.ts")).toBe("src/a.ts");
    expect(posix("..a/b.ts")).toBe("..a/b.ts");
    for (const outside of [
      "",
      ".",
      "./",
      "..",
      "../a.ts",
      "src/../../a.ts",
      "/work/repository/src/a.ts",
      "/tmp/x/src/a.ts",
      // Case counts off Windows.
      "/Work/repo/src/a.ts",
    ])
      expect(posix(outside)).toBe("");
    expect(contextFiles(["./", "", "./src/a.ts"], root, "linux")).toEqual([
      "src/a.ts",
    ]);
    expect(contextFiles(undefined, root, "linux")).toEqual([]);
  });

  test("links a requirement only by its whole path", () => {
    expect(links(["packages/cli/src/decision-search.ts"], repo)).toEqual([
      "search",
      "second",
    ]);
    expect(
      links(["/work/repo/packages/cli/src/decision-search.ts"], repo),
    ).toEqual(["search", "second"]);
    expect(links([], repo)).toEqual([]);
  });

  test("links nothing for a basename or a partial path", () => {
    expect(links(["decision-search.ts"], repo)).toEqual([]);
    expect(links(["cli/src/decision-search.ts"], repo)).toEqual([]);
    expect(links(["x/packages/cli/src/index.ts"], repo)).toEqual([]);
  });

  test("tells a file at the root from a deeper one of the same name", () => {
    expect(links(["index.ts"], repo)).toEqual(["top"]);
    expect(links(["packages/cli/src/index.ts"], repo)).toEqual(["deep"]);
  });

  test("links nothing outside the workspace", () => {
    expect(links(["/tmp/x/packages/cli/src/decision-search.ts"], repo)).toEqual(
      [],
    );
    expect(
      links(["../other/packages/cli/src/decision-search.ts"], repo),
    ).toEqual([]);
    expect(links(["/index.ts"], repo)).toEqual([]);
  });

  test("reads Windows paths, ignoring case on Windows only", () => {
    expect(normalizePath("C:\\Work\\Src\\A.ts", "C:\\work", "win32")).toBe(
      "src/a.ts",
    );
    const named = ["Packages\\CLI\\src\\Index.ts"];
    expect(links(named, repo, "win32", "C:\\work\\repo")).toEqual(["deep"]);
    expect(
      links(
        ["c:\\Work\\Repo\\packages\\cli\\src\\index.ts"],
        repo,
        "win32",
        "C:\\work\\repo",
      ),
    ).toEqual(["deep"]);
    expect(
      links(["D:\\work\\repo\\index.ts"], repo, "win32", "C:\\work\\repo"),
    ).toEqual([]);
    expect(links(["packages/cli/src/Index.ts"], repo)).toEqual([]);
    expect(links(["packages\\cli\\src\\index.ts"], repo, "darwin")).toEqual([
      "deep",
    ]);
  });
});

describe("symlinked paths", () => {
  const base = realpathSync(mkdtempSync(path.join(tmpdir(), "anchor-links-")));
  const root = path.join(base, "repo");
  const logical = path.join(base, "logical");
  const outside = path.join(base, "outside");
  mkdirSync(path.join(root, "src"), { recursive: true });
  mkdirSync(outside);
  writeFileSync(path.join(root, "src", "a.ts"), "");
  writeFileSync(path.join(outside, "secret.ts"), "");
  // A junction needs no privilege on Windows; elsewhere the type is ignored.
  symlinkSync(root, logical, "junction");
  symlinkSync(outside, path.join(root, "escape"), "junction");
  symlinkSync(path.join(root, "src"), path.join(root, "alias"), "junction");
  afterAll(() => rmSync(base, { recursive: true, force: true }));

  test("reads a logical absolute path in a symlinked workspace", () => {
    const named = path.join(logical, "src", "a.ts");
    expect(normalizePath(named, root)).toBe("src/a.ts");
    // The workspace root may be the logical one too.
    expect(normalizePath(path.join(root, "src", "a.ts"), logical)).toBe(
      "src/a.ts",
    );
    const files = contextFiles([named], root);
    expect([
      ...linkedRequirements(files, [requirement("a", "src/a.ts")], root),
    ]).toEqual(["a"]);
    // Only an absolute path is looked up where it really is.
    expect(normalizePath("../logical/src/a.ts", root)).toBe("");
    // A file that is not there is read as written.
    expect(normalizePath(path.join(logical, "src", "new.ts"), root)).toBe("");
    expect(normalizePath("src/new.ts", root)).toBe("src/new.ts");
  });

  test("drops a path that really lies outside the workspace", () => {
    for (const named of [
      "escape/secret.ts",
      "escape\\secret.ts",
      path.join(root, "escape", "secret.ts"),
      path.join(logical, "escape", "secret.ts"),
      path.join(outside, "secret.ts"),
    ])
      expect(normalizePath(named, root)).toBe("");
    // A link that stays inside keeps the path as written.
    expect(normalizePath("alias/a.ts", root)).toBe("alias/a.ts");
  });
});

describe("the code anchor", () => {
  const linked = (...ids: string[]) => new Set(ids);

  test("lifts no_rule to weak when one of three leading cards is linked", () => {
    for (const id of ["a", "b", "c"])
      expect(anchorBand("no_rule", 0.9, cards, linked(id))).toBe("weak");
    expect(anchorBand("no_rule", 0.9, cards, linked("d"))).toBe("no_rule");
    expect(anchorBand("no_rule", 0.1, cards, linked("a"))).toBe("weak");
  });

  test("lifts weak to governing only for the first card, leaning that way", () => {
    expect(anchorBand("weak", 0.49, cards, linked("a"))).toBe("governing");
    expect(anchorBand("weak", 0.5, cards, linked("a"))).toBe("weak");
    expect(anchorBand("weak", 0.49, cards, linked("b"))).toBe("weak");
  });

  test("counts the decisions folded into a card", () => {
    const folded = [{ id: "a", folded: ["old"] }];
    expect(anchorBand("weak", 0.1, folded, linked("old"))).toBe("governing");
    expect(anchorBand("no_rule", 0.9, folded, linked("old"))).toBe("weak");
  });

  test("never lowers a band for a missing link", () => {
    for (const band of ["governing", "weak", "no_rule"] as const)
      expect(anchorBand(band, 0.1, cards, linked())).toBe(band);
    expect(anchorBand("governing", 0.1, cards, linked("a"))).toBe("governing");
    expect(anchorBand("weak", 0.1, [], linked("a"))).toBe("weak");
    // A card with nothing folded into it stands for itself only.
    expect(
      anchorBand("weak", 0.1, [{ id: "a" }], linked("Stryker was here")),
    ).toBe("weak");
  });
});
