import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";

import { LIST_PROPERTY_KEYS, toPrologNumber } from "../../src/prolog/codec.js";

const ENTITIES_SCHEMA = path.resolve(
  import.meta.dir,
  "../../../core/schema/entities.pl",
);

describe("list property parity", () => {
  test("LIST_PROPERTY_KEYS names exactly the list properties entities.pl declares", () => {
    const declared = new Set(
      [
        ...readFileSync(ENTITIES_SCHEMA, "utf8").matchAll(
          /^entity_property\(\w+, (\w+), list\)\./gmu,
        ),
      ].map((match) => match[1] as string),
    );
    expect(declared.size).toBeGreaterThan(0);
    expect([...LIST_PROPERTY_KEYS].sort()).toEqual([...declared].sort());
  });
});

describe("toPrologNumber", () => {
  test("parenthesizes negative numbers only", () => {
    expect(toPrologNumber(-1)).toBe("(-1)");
    expect(toPrologNumber(-1e-7)).toBe("(-1e-7)");
    expect(toPrologNumber(0)).toBe("0");
    expect(toPrologNumber(2.5)).toBe("2.5");
  });

  test.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    "refuses the non-finite number %p by name",
    (value) => {
      expect(() => toPrologNumber(value)).toThrow(
        `Cannot store the non-finite number ${String(value)}`,
      );
    },
  );
});
