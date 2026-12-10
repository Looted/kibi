import { describe, expect, test } from "bun:test";
import {
  declaredBlocks,
  detectNameRenames,
  renameWord,
} from "../../src/traceability/declaration-names.js";

describe("declaredBlocks", () => {
  test("reads functions, constants, classes, methods and function properties, nested or not", () => {
    const text = [
      "export function createRepo() {",
      "  async function countRefunds(id: string) {",
      '    return "}" + id;',
      "  }",
      "  const sumRefunds = async (id: string) => id.length",
      "  const handlers = {",
      "    sendRefund: async (id: string) => id,",
      "    mailRefund(id: string) {",
      "      return id;",
      "    },",
      "  };",
      "  return { countRefunds };",
      "}",
      "class RefundBook {",
      "  static async find(id: string): Promise<string> {",
      "    return id;",
      "  }",
      "}",
      "if (ok) {",
      "}",
      "const x = 1;",
    ].join("\n");
    const found = declaredBlocks(text);
    expect([...found.keys()].sort()).toEqual([
      "RefundBook",
      "countRefunds",
      "createRepo",
      "find",
      "handlers",
      "mailRefund",
      "sendRefund",
      "sumRefunds",
    ]);
    expect(found.get("countRefunds")?.[0]).toContain('return "}" + id;');
    expect(found.get("sumRefunds")?.[0]).toBe(
      "const sumRefunds = async (id: string) => id.length",
    );
  });

  test("a declaration that continues on the next line ends at the statement", () => {
    const found = declaredBlocks(
      "const total =\n  compute(1)\n  .plus(2);\nconst other = 1;",
    );
    expect(found.get("total")?.[0]).toBe(
      "const total =\n  compute(1)\n  .plus(2)",
    );
  });
});

describe("renameWord", () => {
  test("writes a whole word, after a dot too", () => {
    expect(renameWord("repo.count(count2, count)", "count", "n")).toBe(
      "repo.n(count2, n)",
    );
  });
});

describe("detectNameRenames", () => {
  const OLD_REPO =
    "export function createRepo() {\n  async function countRefundsToday(a: string) {\n    return a.length;\n  }\n  return { countRefundsToday };\n}\n";
  const OLD_CASES =
    "export async function checkRefundsToday(a: string) {\n  return (await repo.countRefundsToday(a)) < 5;\n}\n";
  const rename = (text: string) =>
    text
      .replaceAll("checkRefundsToday", "assertWithinRefundQuota")
      .replaceAll("countRefundsToday", "countRefundsSent");

  test("pairs a nested helper and the function that calls it across files, to a fixpoint", () => {
    expect(
      detectNameRenames(
        [OLD_REPO, OLD_CASES],
        [rename(OLD_REPO), rename(OLD_CASES)],
      ),
    ).toEqual([
      { from: "countRefundsToday", to: "countRefundsSent" },
      { from: "checkRefundsToday", to: "assertWithinRefundQuota" },
    ]);
  });

  test("a name two new names fit, or a changed body, is left out", () => {
    const twin =
      "function countRefundsToday(a: string) {\n  return a.length;\n}\n";
    expect(
      detectNameRenames(
        [twin],
        [
          "function countRefundsSent(a: string) {\n  return a.length;\n}\n",
          "function countPayoutsSent(a: string) {\n  return a.length;\n}\n",
        ],
      ),
    ).toEqual([]);
    expect(
      detectNameRenames(
        [twin],
        ["function countRefundsSent(a: string) {\n  return a.length + 1;\n}\n"],
      ),
    ).toEqual([]);
  });
});
