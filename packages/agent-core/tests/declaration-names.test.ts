import { describe, expect, test } from "bun:test";
import {
  declaredBlocks,
  detectNameRenames,
  renameWord,
  renameWords,
} from "../src/declaration-names";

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

describe("detectNameRenames with wrappers and stubs that carry the name", () => {
  const files = (limit: string, count: string, failure: string) => ({
    usecases: `export function ${limit}(userId: string) {\n  if (repo.${count}(userId) > 5) throw ${failure}(userId);\n}\n`,
    repo: `export function createRepo() {\n  async function ${count}(userId: string) {\n    return userId.length;\n  }\n  return { ${count} };\n}\n`,
    errors: `export const ${failure} = (userId: string) => new Error(userId);\n`,
    routeA: `const deps = {\n  ${limit}: async ({ userId, now }) => ${limit}({ userId, now }),\n};\n`,
    routeB: `const wired = {\n  ${limit}: async ({ userId, now }) => ${limit}({ userId, now }),\n};\n`,
    stubs: `${Array.from({ length: 6 }, (_, i) => (i < 4 ? `const a${i} = {\n  ${limit}: async () => {},\n};\n` : `const a${i} = {\n  ${limit}: async () => ${i},\n};\n`)).join("")}`,
  });
  const before = Object.values(
    files("checkRefundLimit", "countSentToday", "makeLimitError"),
  );
  const after = Object.values(
    files("assertRefundLimit", "countSent", "makeRefundLimitError"),
  );

  test("a function declared once pairs although same-named wrappers and stubs are everywhere", () => {
    const found = detectNameRenames(before, after);
    expect(found).toContainEqual({
      from: "checkRefundLimit",
      to: "assertRefundLimit",
    });
    expect(found).toContainEqual({ from: "countSentToday", to: "countSent" });
    expect(found).toContainEqual({
      from: "makeLimitError",
      to: "makeRefundLimitError",
    });
    expect(found).toHaveLength(3);
  });

  test("a name with no declaration but identical stubs pairs as a multiset, a changed stub does not", () => {
    const stub = (name: string, extra = "") => [
      `const a = {\n  ${name}: async () => {},\n};\n`,
      `const b = {\n  ${name}: async () => {},\n};\n`,
      `const c = {\n  ${name}: async () => ${extra || "1"},\n};\n`,
    ];
    expect(detectNameRenames(stub("sendRefund"), stub("mailRefund"))).toEqual([
      { from: "sendRefund", to: "mailRefund" },
    ]);
    expect(
      detectNameRenames(stub("sendRefund"), stub("mailRefund", "2")),
    ).toEqual([]);
    expect(
      detectNameRenames(stub("sendRefund"), stub("mailRefund").slice(1)),
    ).toEqual([]);
  });

  test("two old names that fit one new name are still refused", () => {
    const one = (name: string) =>
      `const a = {\n  ${name}: async () => {},\n};\nconst b = {\n  ${name}: async () => {},\n};\n`;
    expect(
      detectNameRenames(
        [one("sendRefund"), one("sendPayout")],
        [one("mailRefund")],
      ),
    ).toEqual([]);
  });
});

describe("renameWords", () => {
  test("writes every rename at once, so a swap or a chain is not applied twice", () => {
    expect(
      renameWords("first(second(third))", [
        { from: "first", to: "second" },
        { from: "second", to: "first" },
        { from: "third", to: "first" },
      ]),
    ).toBe("second(first(first))");
  });

  test("leaves a longer name that contains the old one alone, and does nothing without renames", () => {
    expect(
      renameWords("countRefunds(count)", [{ from: "count", to: "n" }]),
    ).toBe("countRefunds(n)");
    expect(renameWords("count(count)", [])).toBe("count(count)");
  });
});
