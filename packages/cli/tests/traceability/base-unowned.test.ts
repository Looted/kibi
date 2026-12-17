import { describe, expect, test } from "bun:test";
import type { SourceAnalysisResult } from "@getkibi/plugin-sdk";
import {
  alreadyUnownedAtBase,
  ownedSymbolTitles,
} from "../../src/traceability/base-unowned.js";

const row = (
  title: unknown,
  sourceFile: string | undefined,
  links: string[],
  type: unknown = "symbol",
) => ({
  entity: { type, title },
  ...(sourceFile === undefined ? {} : { sourceFile }),
  relationships: links.map((link) => ({ type: link })),
});
const base = (names: string[], status?: string) => ({
  analysis: {
    ...(status === undefined ? {} : { status }),
    symbols: names.map((name, index) => ({
      name,
      startLine: index + 1,
      endLine: index + 1,
    })),
  } as unknown as SourceAnalysisResult,
  content: "",
});

describe("ownedSymbolTitles", () => {
  test("lists the file's symbols a requirement owns, and nothing else", () => {
    const owned = ownedSymbolTitles(
      [
        row("owned", "a.ts", ["implements", "covered_by"]),
        row("unlinked", "a.ts", ["covered_by"]),
        row("elsewhere", "b.ts", ["implements"]),
        row("notSymbol", "a.ts", ["implements"], "req"),
        row(undefined, "a.ts", ["implements"]),
        row("noFile", undefined, ["implements"]),
      ],
      "a.ts",
    );
    expect([...owned]).toStrictEqual(["owned"]);
  });
});

describe("alreadyUnownedAtBase", () => {
  const none = new Set<string>();

  test("a declaration the base version had and nothing owned is inherited", () => {
    expect(alreadyUnownedAtBase({ name: "old" }, base(["old"]), none)).toBe(
      true,
    );
    expect(
      alreadyUnownedAtBase({ name: "old" }, base(["old"], "ok"), none),
    ).toBe(true);
  });

  test("a declaration the range adds is not inherited", () => {
    expect(alreadyUnownedAtBase({ name: "added" }, base(["old"]), none)).toBe(
      false,
    );
  });

  test("a declaration a requirement owned at the base lost its owner in the range", () => {
    expect(
      alreadyUnownedAtBase({ name: "old" }, base(["old"]), new Set(["old"])),
    ).toBe(false);
    expect(
      alreadyUnownedAtBase(
        { name: "method" },
        base(["method"]),
        new Set(["Klass.method"]),
      ),
    ).toBe(false);
    expect(
      alreadyUnownedAtBase(
        { name: "method" },
        base(["method"]),
        new Set(["Klass.other", "methodical"]),
      ),
    ).toBe(true);
  });

  test("matches a qualified locator", () => {
    const qualified = {
      analysis: {
        symbols: [
          { name: "m", qualifiedName: "Klass.m", startLine: 1, endLine: 1 },
        ],
      } as unknown as SourceAnalysisResult,
      content: "",
    };
    expect(alreadyUnownedAtBase({ name: "Klass.m" }, qualified, none)).toBe(
      true,
    );
  });

  test("a file with no usable base inherits nothing", () => {
    expect(alreadyUnownedAtBase({ name: "old" }, null, none)).toBe(false);
    expect(
      alreadyUnownedAtBase({ name: "old" }, base(["old"], "failed"), none),
    ).toBe(false);
  });
});
