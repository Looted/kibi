// executable_for TEST-search-confidence-anchor
import { describe, expect, test } from "bun:test";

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
  test("uses forward slashes without a leading ./", () => {
    expect(normalizePath(".\\src\\a.ts")).toBe("src/a.ts");
    expect(normalizePath("././src/a.ts")).toBe("src/a.ts");
    expect(normalizePath("src/./a.ts")).toBe("src/./a.ts");
    expect(normalizePath("../a.ts")).toBe("../a.ts");
    expect(contextFiles(["./", "", "./src/a.ts"])).toEqual(["src/a.ts"]);
    expect(contextFiles()).toEqual([]);
  });

  test("links the requirements implemented in a file, by whole trailing path segments", () => {
    const requirements = [
      requirement("exact", "src/a.ts"),
      requirement("longer", "pkg/src/a.ts"),
      requirement("shorter", "a.ts"),
      requirement("windows", ".\\src\\a.ts"),
      requirement("second", "src/b.ts", "src/a.ts"),
      requirement("other", "src/b.ts"),
      requirement("glued", "src/data.ts"),
      requirement("glued-dir", "xsrc/a.ts"),
      requirement("unlinked"),
      requirement("blank", ""),
    ];
    expect([...linkedRequirements(["src/a.ts"], requirements)]).toEqual([
      "exact",
      "longer",
      "shorter",
      "windows",
      "second",
    ]);
    expect([...linkedRequirements([], requirements)]).toEqual([]);
    expect([
      ...linkedRequirements(["/home/x/repo/src/b.ts"], requirements),
    ]).toEqual(["second", "other"]);
    expect([...linkedRequirements(["a.ts"], requirements)]).toEqual([
      "exact",
      "longer",
      "shorter",
      "windows",
      "second",
      "glued-dir",
    ]);
    expect([...linkedRequirements(["data.ts"], requirements)]).toEqual([
      "glued",
    ]);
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
