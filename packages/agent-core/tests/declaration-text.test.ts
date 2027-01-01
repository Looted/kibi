import { describe, expect, test } from "bun:test";
import {
  codeLines,
  normalizeDeclarationText,
  plainCommentLanguage,
} from "../src/declaration-text.js";
import {
  firmEditCode,
  firmEditFileHash,
  firmEditOwnCode,
  plainCommentOnlyEdit,
} from "../src/firm-edit-review.js";

/** Whether a line comment alone in a file is taken out as plain. */
const plainLineComment = (comment: string) =>
  codeLines(comment, "javascript")?.stripped[0] === null;

describe("plainLineComment", () => {
  test("prose comments are plain", () => {
    for (const comment of [
      "// keys never expire early",
      "// see REQ-a",
      "// see REQ-b",
      "// ",
      "// wires things up (twice)",
      "// returns the `id`, or undefined",
    ])
      expect([comment, plainLineComment(comment)]).toEqual([comment, true]);
  });

  test("anything that speaks to a tool, or is not prose, is guarded", () => {
    for (const comment of [
      "//no space",
      "//\tnot a space",
      "/// triple slash",
      "//! banner",
      "//# sourceMappingURL=x.js.map",
      "// @ts-expect-error",
      "// @ts-ignore",
      "// ts-ignore",
      "// #region helpers",
      "// TODO: fix",
      "// a + b hint",
      "// !important",
      "// x = 1",
      "// eslint-disable-next-line no-console",
      "// Eslint Disable",
      "// biome-ignore lint: reason",
      "// prettier-ignore",
      "// Stryker disable all",
      "// stryker restore",
      "// v8 ignore next",
      "// c8 ignore next",
      "// istanbul ignore next",
      "// fallthrough",
      "// FALLTHRU",
      "// pragma once",
      "// noqa",
      "// nolint",
      "// vite-ignore",
      "// webpackChunkName",
      "// tslint disable",
      "// jshint ignore",
      "// jscs disable",
      "// sourceMappingURL",
      "// endregion",
      "// NOSONAR",
      "// noinspection JSUnused",
      "// enable the feature",
      "// a b",
      "// a‮b",
      "// a\u0000b",
    ])
      expect([comment, plainLineComment(comment)]).toEqual([comment, false]);
  });
});

describe("plainCommentLanguage", () => {
  test("covers the JS and TS extensions", () => {
    for (const file of ["a.ts", "a.tsx", "a.mts", "a.cts", "src/A.TS"])
      expect(plainCommentLanguage(file)).toBe("typescript");
    for (const file of ["a.js", "a.jsx", "a.mjs", "a.cjs", "x/y.JS"])
      expect(plainCommentLanguage(file)).toBe("javascript");
    for (const file of ["a.pro", "a", ".ts", "a.d", "dir.ts/file", "a.json"])
      expect(plainCommentLanguage(file)).toBeUndefined();
  });
});

describe("codeLines", () => {
  const lines = (text: string) => codeLines(text, "typescript");

  test("takes plain comments out and keeps everything else", () => {
    const model = lines(
      [
        "const a = 1; // note",
        "  // whole line",
        "/* block */ // after block",
        "/** doc */",
        "// @ts-expect-error",
        "const b = 2; // TODO: x",
        "",
      ].join("\n"),
    );
    expect(model?.stripped).toEqual([
      "const a = 1;",
      null,
      null,
      "/** doc */",
      "// @ts-expect-error",
      "const b = 2; // TODO: x",
      "",
    ]);
  });

  test("never reads comment-like text in literals as a comment", () => {
    const text = [
      'const a = "x // not a comment";',
      "const b = 'x // not a comment';",
      "const c = `x // not a comment`;",
      "const d = `a ${x} c // text`;",
      "const e = /a\\/\\/ b/.test(x) ; // real comment",
      "const f = /[// ]/;",
      "const g = x / 2 / y; // real",
      "/* a // b",
      " // c */",
    ].join("\n");
    expect(lines(text)?.stripped).toEqual([
      'const a = "x // not a comment";',
      "const b = 'x // not a comment';",
      "const c = `x // not a comment`;",
      "const d = `a ${x} c // text`;",
      "const e = /a\\/\\/ b/.test(x) ;",
      "const f = /[// ]/;",
      "const g = x / 2 / y;",
      "/* a // b",
      " // c */",
    ]);
  });

  test("a multi-line template keeps its lines whole", () => {
    const text = "const t = `line // one\n// two`;\nx(); // y";
    expect(lines(text)?.stripped).toEqual([
      "const t = `line // one",
      "// two`;",
      "x();",
    ]);
  });

  test("a nested template keeps its `//` text and the code after it", () => {
    expect(lines("const a = `x ${ `nested // y` } z`; // c")?.stripped).toEqual(
      ["const a = `x ${ `nested // y` } z`;"],
    );
    const generated =
      'return `${keys.map((key) => { const { id } = key; return `// key ${id} expires after ${days} days`; }).join("\\n")}`; // c';
    expect(lines(generated)?.stripped).toEqual([
      generated.replace(" // c", ""),
    ]);
    expect(lines("x(`${ b // }\n}`); // c")?.stripped).toEqual([
      "x(`${ b // }",
      "}`);",
    ]);
    expect(
      lines("x(`${ a('}') + b(\"`\") /* } */ }`); // c")?.stripped,
    ).toEqual(["x(`${ a('}') + b(\"`\") /* } */ }`);"]);
  });

  test("a file it cannot read reliably is not read at all", () => {
    for (const text of [
      "const a = 'unterminated\nx(); // c",
      "const a = `unterminated // c",
      "/* never closes\n// c",
      "const a = `x ${ `never closes // y` z`; // c",
      "const a = `x ${ { b: 1 } z`; // c",
      "const a = `x ${ 'a\\'b\nc' } z`; // c",
      "const a = `x ${ b",
      "const a = `x ${ b // never closes",
      "const a = `x ${ b /* never closes",
      "const a = <div>don't // text</div>;",
      "const a = <Foo />; // c",
      "const a = 'a",
    ])
      expect([text, lines(text)]).toEqual([text, undefined]);
  });

  test("a line continuation in a string is fine", () => {
    expect(lines("const a = 'a\\\nb'; // c")?.stripped).toEqual([
      "const a = 'a\\",
      "b';",
    ]);
  });

  test("CRLF files have the same lines as LF files", () => {
    expect(lines("a(); // x\r\nb();\r\n")?.stripped).toEqual([
      "a();",
      "b();",
      "",
    ]);
  });

  test("the same text answers from memory", () => {
    expect(lines("m(); // x")).toBe(lines("m(); // x"));
  });
});

describe("normalizeDeclarationText", () => {
  test("still drops every comment for a C-style language", () => {
    expect(
      normalizeDeclarationText("a /* b */ = 1; // c\nb = '//';", "typescript"),
    ).toBe("a=1;b='//';");
  });
});

describe("firmEditCode", () => {
  const FILE = [
    "// header",
    "export function f() {",
    "  // note",
    "  return 1; // one",
    "}",
    "",
  ].join("\n");

  test("hashes a JS span without its plain comments", () => {
    const withComments = firmEditCode(FILE, 2, 5, { path: "a.ts" });
    const without = firmEditCode(
      "export function f() {\n  return 1;\n}\n",
      1,
      3,
      { path: "a.ts" },
    );
    expect(withComments?.hash).toBe(without?.hash as string);
    expect(withComments?.lines).toBe(3);
    expect(withComments?.stripFrom).toBe(0);
  });

  test("hashes any other file as written", () => {
    const asWritten = firmEditCode(FILE, 2, 5, { path: "a.txt" });
    expect(asWritten?.lines).toBe(4);
    expect(asWritten?.hash).not.toBe(
      firmEditCode(FILE, 2, 5, { path: "a.ts" })?.hash as string,
    );
    expect(firmEditCode(FILE, 2, 5)?.hash).toBe(asWritten?.hash as string);
  });

  test("a whole file keeps the comments above its first declaration", () => {
    const options = { path: "a.ts", stripFrom: 2 };
    const a = firmEditFileHash(FILE, options);
    expect(
      firmEditFileHash(FILE.replace("// header", "// head"), options),
    ).not.toBe(a);
    expect(firmEditFileHash(FILE.replace("// note", "// other"), options)).toBe(
      a,
    );
    // The offset from the span's first line is what a receipt records.
    expect(firmEditCode(FILE, 1, 6, options)?.stripFrom).toBe(1);
  });

  test("a span outside the text has no hash", () => {
    expect(firmEditCode(FILE, 0, 2)).toBeUndefined();
    expect(firmEditCode(FILE, 3, 99)).toBeUndefined();
  });

  test("a file whose comments cannot be read is hashed as written", () => {
    const odd = "const a = 'x;\nb(); // c\n";
    expect(firmEditCode(odd, 1, 2, { path: "a.ts" })?.lines).toBe(2);
  });
});

describe("plainCommentOnlyEdit", () => {
  const own = (text: string) =>
    firmEditOwnCode(
      text,
      { startLine: 1, endLine: text.split("\n").length },
      [],
      "a.ts",
    );

  test("is true only when plain comments are all that differ", () => {
    const base = "function f() {\n  // a\n  return 1;\n}";
    expect(
      plainCommentOnlyEdit(own(base), own(base.replace("// a", "// b"))),
    ).toBe(true);
    expect(
      plainCommentOnlyEdit(own(base), own(base.replace("  // a\n", ""))),
    ).toBe(true);
    expect(plainCommentOnlyEdit(own(base), own(base))).toBe(false);
    expect(plainCommentOnlyEdit(own(base), own(base.replace("1", "2")))).toBe(
      false,
    );
    expect(
      plainCommentOnlyEdit(own(base), own(base.replace("// a", "// a: b"))),
    ).toBe(false);
    expect(
      plainCommentOnlyEdit(
        own(base),
        own(base.replace("  // a", "  /** a */")),
      ),
    ).toBe(false);
    expect(plainCommentOnlyEdit(own(base), own(`${base}  `))).toBe(false);
    expect(
      plainCommentOnlyEdit(
        own(base),
        own(base.replace("  return", "    return")),
      ),
    ).toBe(false);
    expect(plainCommentOnlyEdit(own(base), undefined)).toBe(false);
    expect(plainCommentOnlyEdit(undefined, own(base))).toBe(false);
  });

  test("leaves out the lines of nested declarations", () => {
    const text = "class A {\n  m() {\n    // x\n  }\n}";
    const outer = firmEditOwnCode(
      text,
      { startLine: 1, endLine: 5 },
      [{ startLine: 2, endLine: 4 }],
      "a.ts",
    );
    expect(outer?.asWritten).toBe("class A {\n}");
  });

  test("has no own code for a file read whole, an unreadable one or a bad span", () => {
    expect(
      firmEditOwnCode("a", { startLine: 1, endLine: 1 }, [], "a.css"),
    ).toBeUndefined();
    expect(
      firmEditOwnCode("a'", { startLine: 1, endLine: 1 }, [], "a.ts"),
    ).toBeUndefined();
    expect(
      firmEditOwnCode("a", { startLine: 1, endLine: 2 }, [], "a.ts"),
    ).toBeUndefined();
    expect(
      firmEditOwnCode("a", { startLine: 0, endLine: 1 }, [], "a.ts"),
    ).toBeUndefined();
  });
});
