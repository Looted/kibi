import { beforeEach, describe, expect, it } from "bun:test";
import { parseYaml as load } from "../../src/utils/yaml-frontmatter.js";
import { clearYamlMemo, loadYamlMemo } from "../../src/utils/yaml-memo.js";

const big = (id: string, rows = 200): string =>
  `symbols:\n${Array.from({ length: rows }, (_, i) => `  - id: ${id}-${i}\n    title: Symbol ${i}\n    created: 2026-01-0${(i % 9) + 1}T00:00:00Z\n`).join("")}`;

describe("memoized YAML parsing", () => {
  beforeEach(clearYamlMemo);

  it("answers exactly what js-yaml answers, on a miss and on a hit", () => {
    const text = big("SYM-a");
    expect(loadYamlMemo(text)).toEqual(load(text));
    expect(loadYamlMemo(text)).toEqual(load(text));
  });

  it("hands each caller its own copy", () => {
    const text = big("SYM-a");
    const first = loadYamlMemo(text) as { symbols: { id: string }[] };
    first.symbols[0] = { id: "changed" };
    first.symbols.length = 0;
    const second = loadYamlMemo(text) as { symbols: { id: string }[] };
    expect(second.symbols).toHaveLength(200);
    expect(second.symbols[0]?.id).toBe("SYM-a-0");
  });

  it("parses a changed text again even when it comes from the same path", () => {
    const before = big("SYM-a");
    const after = big("SYM-b");
    expect(loadYamlMemo(before)).not.toEqual(loadYamlMemo(after));
    expect(loadYamlMemo(after)).toEqual(load(after));
    // The earlier text still answers its own result.
    expect(loadYamlMemo(before)).toEqual(load(before));
  });

  it("parses short text directly and rethrows malformed text every time", () => {
    expect(loadYamlMemo("a: 1\n")).toEqual({ a: 1 });
    const broken = `${big("SYM-a")}\n  - [unclosed\n`;
    expect(() => loadYamlMemo(broken)).toThrow();
    expect(() => loadYamlMemo(broken)).toThrow();
  });

  it("keeps memoizing after the budget is exceeded", () => {
    // Texts well above half the budget push earlier ones out, never wrong.
    const huge = (id: string) => big(id, 200_000);
    const a = huge("A");
    const b = huge("B");
    const c = huge("C");
    for (const text of [a, b, c, a])
      expect(
        (loadYamlMemo(text) as { symbols: unknown[] }).symbols,
      ).toHaveLength(200_000);
  }, 60_000);
});
