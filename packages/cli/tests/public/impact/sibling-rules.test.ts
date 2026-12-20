import { describe, expect, test } from "bun:test";
import {
  FIRM_EDIT_REMOVED_CODE_HASH,
  firmEditStatementHash,
} from "@getkibi/agent-core/firm-edit-review";
import type { ExtractionResult } from "../../../src/extractors/markdown.js";
import {
  SIBLING_REVIEW_VERSION,
  type SiblingReview,
  confirmedRenames,
  createSiblingRuleDiagnostics,
  newImplementsLinks,
  parseSiblingReview,
  previousSymbolRecord,
  renamedFilesOf,
  renamedSymbols,
  serializeSiblingReview,
  siblingCodeHash,
  siblingCodeReader,
  siblingIndex,
  siblingReviewPath,
  siblingReviewState,
  siblingRulesOf,
  withMergedSides,
} from "../../../src/public/impact/sibling-rules.js";
import type { ExtractedSymbol } from "../../../src/traceability/symbol-extract.js";

const STATEMENT = "Every write route records who asked.";

function req(
  id: string,
  options: {
    status?: string;
    subjects?: readonly string[];
    constrains?: readonly string[];
    supersedes?: readonly string[];
    body?: string;
    /** Claims that name no usable subject. */
    junk?: boolean;
  } = {},
): ExtractionResult {
  return {
    entity: {
      id,
      type: "req",
      title: `${id} title`,
      status: options.status ?? "open",
      created_at: "",
      updated_at: "",
      source: `.kb/requirements/${id}.md`,
      semantic_text: options.body ?? STATEMENT,
      ...(options.subjects === undefined
        ? {}
        : {
            semantic_inventory: [
              { subjects: options.subjects },
              ...(options.junk === true
                ? [{ subjects: "not a list" }, { subjects: [7, "kept.too"] }]
                : []),
            ],
          }),
    },
    relationships: [
      ...(options.constrains ?? []).map((to) => ({
        type: "constrains",
        from: id,
        to,
      })),
      ...(options.supersedes ?? []).map((to) => ({
        type: "supersedes",
        from: id,
        to,
      })),
    ],
  };
}

const subjectFact = (
  id: string,
  key: string | undefined,
): ExtractionResult => ({
  entity: {
    id,
    type: "fact",
    fact_kind: "subject",
    ...(key === undefined ? {} : { subject_key: key }),
    title: id,
    status: "active",
    created_at: "",
    updated_at: "",
    source: `.kb/facts/${id}.md`,
  },
  relationships: [],
});

function symbol(
  id: string,
  file: string,
  title: string,
  implements_: readonly string[],
  extra: readonly { type: string; to: string }[] = [],
  status = "active",
): ExtractionResult {
  return {
    entity: {
      id,
      type: "symbol",
      title,
      status,
      created_at: "",
      updated_at: "",
      source: file,
    },
    sourceFile: file,
    relationships: [
      ...implements_.map((to) => ({ type: "implements", from: id, to })),
      ...extra.map((link) => ({ ...link, from: id })),
    ],
  };
}

const test_ = (id: string): ExtractionResult => ({
  entity: {
    id,
    type: "test",
    title: id,
    status: "active",
    created_at: "",
    updated_at: "",
    source: `.kb/tests/${id}.md`,
  },
  relationships: [],
});

describe("sibling review files", () => {
  test("live under their own directory with the receipt file name", () => {
    expect(siblingReviewPath("REQ-a", "src/x.ts", "run")).toMatch(
      /^\.kb\/sibling-reviews\/REQ-a\/run--[0-9a-f]{32}\.json$/,
    );
    expect(siblingReviewPath("not-a-req", "src/x.ts", "run")).toBeUndefined();
  });

  const review: SiblingReview = {
    version: SIBLING_REVIEW_VERSION,
    requirementId: "REQ-a",
    sourceFile: "src/x.ts",
    symbol: "run",
    verdict: "holds",
    testId: "TEST-a",
    note: "it does",
    statementHash: "sha256:s",
    codeHash: "sha256:c",
    recordedAt: "2026-12-18T00:00:00.000Z",
  };

  test("round-trip through their text with a stable key order", () => {
    const text = serializeSiblingReview(review);
    expect(text.endsWith("\n")).toBe(true);
    expect(Object.keys(JSON.parse(text))).toEqual([
      "version",
      "requirementId",
      "sourceFile",
      "symbol",
      "verdict",
      "testId",
      "note",
      "statementHash",
      "codeHash",
      "recordedAt",
    ]);
    expect(parseSiblingReview(text)).toEqual(review);
    const { testId: _omitted, ...withoutTest } = review;
    const notApplicable = {
      ...withoutTest,
      verdict: "not_applicable" as const,
    };
    expect(JSON.parse(serializeSiblingReview(notApplicable)).testId).toBe(
      undefined,
    );
    expect(parseSiblingReview(serializeSiblingReview(notApplicable))).toEqual(
      notApplicable,
    );
  });

  test("are read only when every field is sound", () => {
    expect(parseSiblingReview(undefined)).toBeUndefined();
    expect(parseSiblingReview("not json")).toBeUndefined();
    expect(parseSiblingReview("7")).toBeUndefined();
    for (const bad of [
      { version: 2 },
      { requirementId: "" },
      { requirementId: "ADR-a" },
      { sourceFile: "" },
      { symbol: "" },
      { verdict: "keeps" },
      { testId: "" },
      { note: "" },
      { statementHash: "" },
      { codeHash: "" },
      { recordedAt: 7 },
    ])
      expect(
        parseSiblingReview(JSON.stringify({ ...review, ...bad })),
      ).toBeUndefined();
  });
});

describe("siblingCodeHash", () => {
  const content = "export function run() {\n  return 1;\n}\nconst other = 2;\n";
  const run = {
    name: "run",
    location: { file: "src/x.ts", startLine: 1, endLine: 3 },
  } as ExtractedSymbol;

  test("hashes the declaration, else the file, else the removal", () => {
    expect(siblingCodeHash(undefined, "src/x.ts", "run", [run])).toBe(
      FIRM_EDIT_REMOVED_CODE_HASH,
    );
    const declared = siblingCodeHash(content, "src/x.ts", "run", [run]);
    expect(declared).toMatch(/^sha256:/);
    // Code outside the declaration does not change its hash.
    expect(
      siblingCodeHash(`${content}const more = 3;\n`, "src/x.ts", "run", [run]),
    ).toBe(declared);
    expect(
      siblingCodeHash(content.replace("1", "2"), "src/x.ts", "run", [run]),
    ).not.toBe(declared);
    const whole = siblingCodeHash(content, "src/x.ts", "helper", [run]);
    expect(whole).not.toBe(declared);
    // A span outside the text falls back to the whole file.
    const outside = {
      ...run,
      location: { file: "src/x.ts", startLine: 40, endLine: 50 },
    } as ExtractedSymbol;
    expect(siblingCodeHash(content, "src/x.ts", "run", [outside])).toMatch(
      /^sha256:/,
    );
  });
});

describe("newImplementsLinks", () => {
  const head = [
    req("REQ-a"),
    symbol("SYM-old", "src/old.ts", "old", ["REQ-a", "REQ-b"]),
    symbol("SYM-new", "src/new.ts", "fresh", ["REQ-a"]),
    symbol("SYM-gone", "src/gone.ts", "gone", ["REQ-a"], [], "retired"),
    symbol("SYM-none", "src/none.ts", "none", []),
    req("REQ-b"),
  ];
  const base = [
    symbol("SYM-old", "src/old.ts", "old", ["REQ-a"]),
    symbol("SYM-gone", "src/gone.ts", "gone", ["REQ-a"], [], "retired"),
    symbol("SYM-none", "src/none.ts", "none", []),
  ];

  test("lists links the base lacks, on new symbols and on existing code", async () => {
    expect(
      newImplementsLinks(
        base,
        head.filter((result) => result.entity.id !== "SYM-old"),
      ),
    ).toEqual([
      {
        symbolId: "SYM-new",
        sourceFile: "src/new.ts",
        symbol: "fresh",
        requirementId: "REQ-a",
      },
    ]);
    // A relink of existing code is new whether or not its file is edited.
    expect(
      newImplementsLinks(base, head).map(
        (link) => `${link.symbolId}>${link.requirementId}`,
      ),
    ).toEqual(["SYM-old>REQ-b", "SYM-new>REQ-a"]);
    // A link the base had stays known when the symbol moves.
    const moved = [
      symbol("SYM-old", "src/moved/old.ts", "old", ["REQ-a", "REQ-b"]),
    ];
    expect(
      newImplementsLinks(base, moved).map((link) => link.requirementId),
    ).toEqual(["REQ-b"]);
    // A retitle keeps them only when it is the same code under the new name.
    const retitled = [
      symbol("SYM-old", "src/old.ts", "renamed", ["REQ-a", "REQ-b"]),
    ];
    const confirmed = (after: string) =>
      confirmedRenames({
        base,
        head: retitled,
        readBaseFile: () => "export function old() {}\n",
        readHeadFile: () => after,
      });
    expect(
      newImplementsLinks(
        base,
        retitled,
        await confirmed("export function renamed() {}\n"),
      ).map((link) => link.requirementId),
    ).toEqual(["REQ-b"]);
    expect(
      newImplementsLinks(
        base,
        retitled,
        await confirmed("export function renamed() { return 1; }\n"),
      ).map((link) => link.requirementId),
    ).toEqual(["REQ-a", "REQ-b"]);
    // Retired symbols are not retitles.
    const retired = (title: string) => [
      symbol("SYM-old", "src/old.ts", title, ["REQ-a"], [], "retired"),
    ];
    expect(newImplementsLinks(retired("old"), retired("other"))).toEqual([]);
  });

  test("a retired symbol the change revives, or adds already retired, has new links", () => {
    const retiredBase = [
      symbol("SYM-sleep", "src/sleep.ts", "sleep", ["REQ-a"], [], "deprecated"),
      symbol("SYM-stay", "src/stay.ts", "stay", ["REQ-a"], [], "archived"),
    ];
    const live = (id: string, file: string, title: string) =>
      symbol(id, file, title, ["REQ-a"]);
    // Revived with the code alone, or with the file edited: the links are new.
    expect(
      newImplementsLinks(retiredBase, [
        live("SYM-sleep", "src/sleep.ts", "sleep"),
      ]).map((link) => link.symbolId),
    ).toEqual(["SYM-sleep"]);
    // Still retired, it is the same code as before.
    expect(
      newImplementsLinks(retiredBase, [
        symbol("SYM-stay", "src/stay.ts", "stay", ["REQ-a"], [], "archived"),
      ]),
    ).toEqual([]);
    // Added already retired, it is judged like any new code.
    expect(
      newImplementsLinks(
        [],
        [symbol("SYM-born", "src/born.ts", "born", ["REQ-a"], [], "removed")],
      ).map((link) => link.symbolId),
    ).toEqual(["SYM-born"]);
  });

  test("a link to a requirement that is retired in the base and current in the head is new", () => {
    const code = symbol("SYM-code", "src/code.ts", "code", ["REQ-r"]);
    const links = (
      baseReqs: ExtractionResult[],
      headReqs: ExtractionResult[],
    ) =>
      newImplementsLinks([code, ...baseReqs], [code, ...headReqs]).map(
        (link) => `${link.symbolId}>${link.requirementId}`,
      );
    for (const status of ["deprecated", "archived", "rejected"])
      expect(
        links([req("REQ-r", { status })], [req("REQ-r", { status: "open" })]),
      ).toEqual(["SYM-code>REQ-r"]);
    // Superseded in the base and no longer superseded in the head.
    expect(
      links(
        [req("REQ-r"), req("REQ-s", { supersedes: ["REQ-r"] })],
        [req("REQ-r")],
      ),
    ).toEqual(["SYM-code>REQ-r"]);
    // Still retired, still current, or gone from the head: the link is known.
    expect(
      links(
        [req("REQ-r", { status: "deprecated" })],
        [req("REQ-r", { status: "archived" })],
      ),
    ).toEqual([]);
    expect(links([req("REQ-r")], [req("REQ-r")])).toEqual([]);
    expect(links([req("REQ-r", { status: "deprecated" })], [])).toEqual([]);
  });

  test("falls back to the record's source for a symbol with no source file", () => {
    const record = symbol("SYM-x", "src/x.ts", "x", ["REQ-a"]);
    const { sourceFile: _file, ...unplaced } = record;
    expect(newImplementsLinks([], [unplaced])[0]?.sourceFile).toBe("src/x.ts");
  });
});

describe("symbols re-created under a new id", () => {
  const link = (
    id: string,
    file: string,
    title: string,
    requirements: string[] = ["REQ-a"],
  ) => symbol(id, file, title, requirements);
  const pairs = (
    base: ExtractionResult[],
    head: ExtractionResult[],
    renames?: ReadonlyMap<string, string>,
  ) =>
    [...renamedSymbols(base, head, renames)].map(
      ([id, found]) => `${id}<${found.previousId}`,
    );

  test("a removed and an added symbol sharing a file and a requirement are a rename", () => {
    const base = [link("SYM-old", "src/a.ts", "old"), req("REQ-a")];
    const head = [link("SYM-new", "src/a.ts", "fresh"), req("REQ-a")];
    expect(pairs(base, head)).toEqual(["SYM-new<SYM-old"]);
    expect(renamedSymbols(base, head).get("SYM-new")?.requirements).toEqual(
      new Set(["REQ-a"]),
    );
    // Its links are not new, and a link it adds is.
    expect(newImplementsLinks(base, head, renamedSymbols(base, head))).toEqual(
      [],
    );
    // Unpaired, the same links are new.
    expect(
      newImplementsLinks(base, head).map((entry) => entry.symbolId),
    ).toEqual(["SYM-new"]);
    const more = [
      link("SYM-new", "src/a.ts", "fresh", ["REQ-a", "REQ-b"]),
      req("REQ-a"),
    ];
    expect(
      newImplementsLinks(base, more, renamedSymbols(base, more)).map(
        (entry) => entry.requirementId,
      ),
    ).toEqual(["REQ-b"]);
    expect(previousSymbolRecord(base, head, "SYM-new")?.entity.id).toBe(
      "SYM-old",
    );
    expect(previousSymbolRecord(base, head, "SYM-old")?.entity.id).toBe(
      "SYM-old",
    );
    expect(previousSymbolRecord(base, head, "SYM-none")).toBeUndefined();
  });

  test("a file the change renames is paired through its old path", () => {
    const base = [link("SYM-old", "src/a.ts", "old"), req("REQ-a")];
    const head = [link("SYM-new", "src/b.ts", "fresh"), req("REQ-a")];
    expect(pairs(base, head)).toEqual([]);
    const renames = renamedFilesOf([
      { path: "src/b.ts", oldPath: "src/a.ts" },
      { path: "src/c.ts" },
    ]);
    expect([...renames]).toEqual([["src/b.ts", "src/a.ts"]]);
    expect(pairs(base, head, renames)).toEqual(["SYM-new<SYM-old"]);
    expect(
      newImplementsLinks(base, head, renamedSymbols(base, head, renames)),
    ).toEqual([]);
    expect(
      newImplementsLinks(base, head).map((entry) => entry.symbolId),
    ).toEqual(["SYM-new"]);
  });

  test("a rename in a language nothing reads is confirmed by the file with its name swapped", async () => {
    const base = [link("SYM-old", "src/a.ts", "old$1"), req("REQ-a")];
    const head = [link("SYM-new", "src/b.ts", "fresh"), req("REQ-a")];
    const renames = renamedFilesOf([{ path: "src/b.ts", oldPath: "src/a.ts" }]);
    const confirmed = async (
      before: string | undefined,
      after: string | undefined,
    ) => [
      ...(
        await confirmedRenames({
          base,
          head,
          renames,
          readBaseFile: (file) => (file === "src/a.ts" ? before : undefined),
          readHeadFile: (file) => (file === "src/b.ts" ? after : undefined),
        })
      ).keys(),
    ];
    const code =
      "export function old$1(a: string) {\n  return old$1x(a) + old$1;\n}\n";
    // Only the whole identifier is swapped.
    expect(
      await confirmed(
        code,
        "export function fresh(a: string) {\n  return old$1x(a) + fresh;\n}\n",
      ),
    ).toEqual(["SYM-new"]);
    // A different body, an added function, or a missing file is not a rename.
    expect(await confirmed(code, code.replace("old$1(a", "fresh(a"))).toEqual(
      [],
    );
    expect(
      await confirmed(
        code,
        "export function fresh(a: string) {\n  return 1;\n}\n",
      ),
    ).toEqual([]);
    expect(await confirmed(code, undefined)).toEqual([]);
    expect([
      ...(
        await confirmedRenames({
          base,
          head,
          renames,
          readBaseFile: () => null,
          readHeadFile: () => null,
        })
      ).keys(),
    ]).toEqual([]);
    expect(await confirmed(undefined, code)).toEqual([]);
    expect([...(await confirmedRenames({ base, head, renames }))].length).toBe(
      0,
    );
  });

  describe("a rename judged on its own declaration", () => {
    const declare = (content: string, names: string[]): ExtractedSymbol[] =>
      names.map((name) => {
        const last = name.split(".").at(-1) as string;
        const start = content
          .split("\n")
          .findIndex((line) => new RegExp(`\\b${last}\\(`).test(line));
        return {
          name,
          location: {
            file: "x.ts",
            startLine: start + 1,
            endLine: content.split("\n").length,
          },
        } as unknown as ExtractedSymbol;
      });
    const run = async (
      before: { title: string; text: string },
      after: { title: string; text: string },
      fresh = false,
    ) => {
      const base = [link("SYM-m", "src/s.ts", before.title), req("REQ-a")];
      const head = [
        link(fresh ? "SYM-n" : "SYM-m", "src/s.ts", after.title),
        req("REQ-a"),
      ];
      const found = await confirmedRenames({
        base,
        head,
        readBaseFile: () => before.text,
        readHeadFile: () => after.text,
        declarationsOf: async (_file, content) =>
          declare(content, [
            content === before.text ? before.title : after.title,
          ]),
      });
      return [...found.keys()];
    };
    const store = (cls: string, method: string, extra = "") =>
      `export class ${cls} {\n  ${method}(a: string): string {\n    return a + "${extra}";\n  }\n}\n`;

    test("a method rename, a class rename or both, whatever else the file holds", async () => {
      const before = {
        title: "GadgetStore.write",
        text: `// header\n${store("GadgetStore", "write")}`,
      };
      for (const fresh of [false, true]) {
        // The method alone, the class alone, then both.
        for (const [title, text] of [
          ["GadgetStore.writeRecord", store("GadgetStore", "writeRecord")],
          ["GadgetRepo.write", store("GadgetRepo", "write")],
          ["GadgetRepo.writeRecord", store("GadgetRepo", "writeRecord")],
        ] as const)
          expect(
            await run(
              before,
              { title, text: `// edited header\n${text}` },
              fresh,
            ),
          ).toEqual([fresh ? "SYM-n" : "SYM-m"]);
      }
    });

    test("a change inside the declaration, or of its shape, is not a rename", async () => {
      const before = {
        title: "GadgetStore.write",
        text: store("GadgetStore", "write"),
      };
      expect(
        await run(before, {
          title: "GadgetStore.writeRecord",
          text: store("GadgetStore", "writeRecord", "!"),
        }),
      ).toEqual([]);
      // A method that becomes a function has a different shape.
      expect(
        await run(before, {
          title: "writeRecord",
          text: store("GadgetStore", "writeRecord"),
        }),
      ).toEqual([]);
    });

    test("a formatter's rewrap, trailing commas and comment rewording are not an edit; a body change is", async () => {
      const before = {
        title: "Store.write",
        text: "export class Store {\n  // writes a record\n  write(a: string, b: string): string {\n    return `${a}//${b}`; // done\n  }\n}\n",
      };
      const renamedTo = (text: string) => ({ title: "Store.writeAll", text });
      expect(
        await run(
          before,
          renamedTo(
            "export class Store {\n  /* writes the record, reworded */\n  writeAll(\n    a: string,\n    b: string,\n  ): string {\n    return `${a}//${b}`;\n  }\n}\n",
          ),
        ),
      ).toEqual(["SYM-m"]);
      // A comment marker inside a string is code: changing it is an edit.
      expect(
        await run(
          before,
          renamedTo(
            "export class Store {\n  writeAll(a: string, b: string): string {\n    return `${a}//${a}`;\n  }\n}\n",
          ),
        ),
      ).toEqual([]);
      expect(
        await run(
          before,
          renamedTo(
            "export class Store {\n  writeAll(a: string, b: string): string {\n    return 'x';\n  }\n}\n",
          ),
        ),
      ).toEqual([]);
    });

    test("python and go renames, of a method or its class, are confirmed", async () => {
      const check = async (
        file: string,
        base: string,
        head: string,
        title: [string, string],
      ) => [
        ...(
          await confirmedRenames({
            base: [link("SYM-m", file, title[0]), req("REQ-a")],
            head: [link("SYM-m", file, title[1]), req("REQ-a")],
            readBaseFile: () => base,
            readHeadFile: () => head,
            declarationsOf: async (_file, content) =>
              [
                {
                  name: content === base ? title[0] : title[1],
                  location: {
                    file,
                    startLine: 1,
                    endLine: content.split("\n").length,
                  },
                },
              ] as unknown as ExtractedSymbol[],
          })
        ).keys(),
      ];
      const py = (cls: string, method: string, body = "pass") =>
        `# the store\nclass ${cls}:\n    def ${method}(self): # writes\n        ${body}\n`;
      expect(
        await check("src/store.py", py("Store", "write"), py("Repo", "write"), [
          "Store.write",
          "Repo.write",
        ]),
      ).toEqual(["SYM-m"]);
      expect(
        await check(
          "src/store.py",
          py("Store", "write"),
          py("Store", "save", "return 1"),
          ["Store.write", "Store.save"],
        ),
      ).toEqual([]);
      // A docstring is code; a hash inside a string is not a comment.
      expect(
        await check(
          "src/store.py",
          py("Store", "write", '"""a # b"""'),
          py("Store", "save", '"""a # c"""'),
          ["Store.write", "Store.save"],
        ),
      ).toEqual([]);
      const go = (type: string, method: string) =>
        `type ${type} struct{}\n\nfunc (s *${type}) ${method}() {} // writes\n`;
      expect(
        await check("src/store.go", go("Store", "Write"), go("Repo", "Save"), [
          "Store.Write",
          "Repo.Save",
        ]),
      ).toEqual(["SYM-m"]);
      // A language with no known comment syntax is compared as written.
      expect(
        await check("src/store.lua", "x = 1 -- a\n", "y = 1 -- a\n", [
          "x",
          "y",
        ]),
      ).toEqual(["SYM-m"]);
      expect(
        await check("src/store.lua", "x = 1 -- a\n", "y = 1 -- b\n", [
          "x",
          "y",
        ]),
      ).toEqual([]);
    });

    test("a declaration the analysis does not find falls back to the file", async () => {
      const base = [link("SYM-m", "src/s.ts", "old"), req("REQ-a")];
      const head = [link("SYM-m", "src/s.ts", "fresh"), req("REQ-a")];
      const found = await confirmedRenames({
        base,
        head,
        readBaseFile: () => "def old(): pass\n",
        readHeadFile: () => "def fresh(): pass\n",
        declarationsOf: async () => [],
      });
      expect([...found.keys()]).toEqual(["SYM-m"]);
      // Without declarations, a qualified title is swapped segment by segment.
      const qualified = await confirmedRenames({
        base: [link("SYM-m", "src/s.py", "Store.write"), req("REQ-a")],
        head: [link("SYM-m", "src/s.py", "Repo.write"), req("REQ-a")],
        readBaseFile: () => "class Store:\n    def write(self): pass\n",
        readHeadFile: () => "class Repo:\n    def write(self): pass\n",
      });
      expect([...qualified.keys()]).toEqual(["SYM-m"]);
    });
  });

  test("anything but exactly one removed and one added symbol is judged as new", () => {
    const one = [link("SYM-old", "src/a.ts", "old"), req("REQ-a")];
    // Another file: an unrelated new function is new.
    expect(
      pairs(one, [link("SYM-new", "src/other.ts", "x"), req("REQ-a")]),
    ).toEqual([]);
    // Another requirement.
    expect(
      pairs(one, [link("SYM-new", "src/a.ts", "x", ["REQ-b"]), req("REQ-a")]),
    ).toEqual([]);
    // Two removed, one added; one removed, two added.
    const two = [...one, link("SYM-old2", "src/a.ts", "old2")];
    const added = link("SYM-new", "src/a.ts", "x");
    expect(pairs(two, [added, req("REQ-a")])).toEqual([]);
    expect(
      pairs(one, [added, link("SYM-new2", "src/a.ts", "y"), req("REQ-a")]),
    ).toEqual([]);
    // The symbol is still there, or the one added is retired or already known.
    expect(pairs(one, [...one, added])).toEqual([]);
    expect(
      pairs(
        one,
        [link("SYM-new", "src/a.ts", "x", ["REQ-a"]), req("REQ-a")].map(
          (result) =>
            result.entity.type === "symbol"
              ? { ...result, entity: { ...result.entity, status: "retired" } }
              : result,
        ),
      ),
    ).toEqual([]);
    expect(
      pairs(
        [link("SYM-old", "src/a.ts", "old", ["REQ-a"]), req("REQ-a")].map(
          (result) =>
            result.entity.type === "symbol"
              ? { ...result, entity: { ...result.entity, status: "retired" } }
              : result,
        ),
        [added, req("REQ-a")],
      ),
    ).toEqual([]);
    // A requirement the change revives has a new link.
    expect(
      pairs(
        [
          link("SYM-old", "src/a.ts", "old"),
          req("REQ-a", { status: "deprecated" }),
        ],
        [added, req("REQ-a")],
      ),
    ).toEqual([]);
    expect(
      newImplementsLinks(
        [
          link("SYM-old", "src/a.ts", "old"),
          req("REQ-a", { status: "deprecated" }),
        ],
        [added, req("REQ-a")],
      ).map((entry) => entry.symbolId),
    ).toEqual(["SYM-new"]);
  });

  test("a symbol with two predecessors, or a predecessor with two successors, is not paired", () => {
    const both = [
      link("SYM-n", "src/a.ts", "n", ["REQ-a", "REQ-b"]),
      req("REQ-a"),
      req("REQ-b"),
    ];
    const sameFile = [
      link("SYM-o1", "src/a.ts", "o1", ["REQ-a"]),
      link("SYM-o2", "src/a.ts", "o2", ["REQ-b"]),
      req("REQ-a"),
      req("REQ-b"),
    ];
    expect(pairs(sameFile, both)).toEqual([]);
    // One old symbol, two new ones, each alone on a requirement.
    const split = [
      link("SYM-o", "src/a.ts", "o", ["REQ-a", "REQ-b"]),
      req("REQ-a"),
      req("REQ-b"),
    ];
    expect(
      pairs(split, [
        link("SYM-n1", "src/a.ts", "n1", ["REQ-a"]),
        link("SYM-n2", "src/a.ts", "n2", ["REQ-b"]),
        req("REQ-a"),
        req("REQ-b"),
      ]),
    ).toEqual([]);
    // Two requirements pointing at the same pair keep it.
    expect(
      renamedSymbols(split, [
        link("SYM-n", "src/a.ts", "n", ["REQ-a", "REQ-b"]),
        req("REQ-a"),
        req("REQ-b"),
      ]).get("SYM-n")?.requirements,
    ).toEqual(new Set(["REQ-a", "REQ-b"]));
  });
});

describe("siblingIndex and siblingRulesOf", () => {
  const knowledge: ExtractionResult[] = [
    subjectFact("FACT-s", "write.route"),
    subjectFact("FACT-nokey", undefined),
    req("REQ-new", { subjects: ["write.route"] }),
    req("REQ-evidence", { constrains: ["FACT-s", "FACT-nokey", "FACT-none"] }),
    req("REQ-firm", { subjects: ["write.route"], junk: true }),
    req("REQ-closed", { status: "closed", subjects: ["done.route"] }),
    req("REQ-done-peer", { subjects: ["done.route"] }),
    req("REQ-retired", { status: "deprecated", subjects: ["write.route"] }),
    req("REQ-old", { subjects: ["write.route"] }),
    req("REQ-successor", { supersedes: ["REQ-old"], subjects: ["other"] }),
    req("REQ-nocode", { subjects: ["write.route"] }),
    req("REQ-unsubjected"),
    symbol("SYM-new", "src/routes/bulk.ts", "bulk", ["REQ-new"]),
    symbol("SYM-evidence", "src/routes/one.ts", "one", ["REQ-evidence"]),
    symbol("SYM-firm", "src/elsewhere/firm.ts", "firm", ["REQ-firm"]),
    symbol("SYM-closed", "src/closed.ts", "closed", ["REQ-closed"]),
    symbol("SYM-done", "src/done.ts", "done", ["REQ-done-peer"]),
    symbol("SYM-retired", "src/retired.ts", "retired", ["REQ-retired"]),
    symbol("SYM-old", "src/old.ts", "old", ["REQ-old"]),
    symbol("SYM-succ", "src/succ.ts", "succ", ["REQ-successor"]),
    symbol("SYM-un", "src/un.ts", "un", ["REQ-unsubjected"]),
    test_("TEST-a"),
  ];

  test("count a requirement's claim subjects and constrained facts, current requirements only", () => {
    const index = siblingIndex(knowledge);
    expect([...index.current.keys()].sort()).toEqual([
      "REQ-closed",
      "REQ-done-peer",
      "REQ-evidence",
      "REQ-firm",
      "REQ-new",
      "REQ-nocode",
      "REQ-successor",
      "REQ-unsubjected",
    ]);
    expect(index.subjects.get("REQ-evidence")).toEqual(["write.route"]);
    expect(index.subjects.get("REQ-firm")).toEqual(["write.route", "kept.too"]);
    expect([...(index.bySubject.get("write.route") ?? [])].sort()).toEqual([
      "REQ-evidence",
      "REQ-firm",
      "REQ-new",
      "REQ-nocode",
    ]);
  });

  test("a retired or superseded requirement keeps its subjects, so its siblings are found", () => {
    const index = siblingIndex(knowledge);
    expect(index.current.has("REQ-retired")).toBe(false);
    expect(index.subjects.get("REQ-retired")).toEqual(["write.route"]);
    expect(index.bySubject.get("write.route")).not.toContain("REQ-retired");
    expect(
      siblingRulesOf(index, { implemented: ["REQ-retired"] }).map(
        (sibling) => sibling.id,
      ),
    ).toEqual(["REQ-evidence", "REQ-firm", "REQ-new", "REQ-nocode"]);
    // REQ-old is superseded: it is about its own subject and its successor's.
    expect(index.subjects.get("REQ-old")).toEqual(["write.route", "other"]);
    expect(
      siblingRulesOf(index, { implemented: ["REQ-old"] }).map(
        (sibling) => sibling.id,
      ),
    ).toEqual([
      "REQ-evidence",
      "REQ-firm",
      "REQ-new",
      "REQ-nocode",
      "REQ-successor",
    ]);
  });

  test("the successors of a superseded requirement are followed along the chain, once", () => {
    const chain = [
      req("REQ-a", { subjects: ["a.sub"] }),
      req("REQ-b", { subjects: ["b.sub"], supersedes: ["REQ-a"] }),
      req("REQ-c", { subjects: ["c.sub"], supersedes: ["REQ-b"] }),
      // A cycle of supersession does not loop.
      req("REQ-x", { status: "deprecated", supersedes: ["REQ-y"] }),
      req("REQ-y", { status: "deprecated", supersedes: ["REQ-x"] }),
      req("REQ-peer", { subjects: ["c.sub"] }),
    ];
    const index = siblingIndex(chain);
    expect(index.subjects.get("REQ-a")).toEqual(["a.sub", "b.sub", "c.sub"]);
    expect(
      siblingRulesOf(index, { implemented: ["REQ-a"] }).map(
        (sibling) => sibling.id,
      ),
    ).toEqual(["REQ-c", "REQ-peer"]);
  });

  test("a closed requirement still governs, so it is a sibling", () => {
    const siblings = siblingRulesOf(siblingIndex(knowledge), {
      implemented: ["REQ-done-peer"],
    });
    expect(siblings.map((sibling) => sibling.id)).toEqual(["REQ-closed"]);
  });

  test("lists every requirement of a narrow subject", () => {
    const index = siblingIndex(knowledge);
    const siblings = siblingRulesOf(index, {
      implemented: ["REQ-new"],
    });
    expect(siblings.map((sibling) => sibling.id)).toEqual([
      "REQ-evidence",
      "REQ-firm",
      "REQ-nocode",
    ]);
    expect(siblings[0]).toMatchObject({
      title: "REQ-evidence title",
      subjects: ["write.route"],
    });
    expect(
      siblingRulesOf(index, {
        implemented: ["REQ-new", "REQ-evidence"],
      }).map((sibling) => sibling.id),
    ).toEqual(["REQ-firm", "REQ-nocode"]);
    expect(siblingRulesOf(index, { implemented: ["REQ-un"] })).toEqual([]);
  });

  test("lists every rule of a broad subject, whatever its directory or code", () => {
    const broad = [
      ...knowledge,
      req("REQ-fourth", { subjects: ["write.route"] }),
      req("REQ-fifth", { subjects: ["write.route"] }),
      symbol("SYM-fourth", "src/routes/fourth.ts", "fourth", ["REQ-fourth"]),
    ];
    expect(
      siblingRulesOf(siblingIndex(broad), {
        implemented: ["REQ-new"],
      }).map((sibling) => sibling.id),
    ).toEqual([
      "REQ-evidence",
      "REQ-fifth",
      "REQ-firm",
      "REQ-fourth",
      "REQ-nocode",
    ]);
  });
});

describe("createSiblingRuleDiagnostics", () => {
  const base = [
    subjectFact("FACT-s", "write.route"),
    req("REQ-evidence", { subjects: ["write.route"] }),
    req("REQ-new", { subjects: ["write.route"] }),
    symbol("SYM-evidence", "src/one.ts", "one", ["REQ-evidence"]),
  ];
  const head = [
    ...base,
    symbol(
      "SYM-new",
      "src/bulk.ts",
      "bulk",
      ["REQ-new"],
      [
        { type: "covered_by", to: "TEST-a" },
        { type: "covered_by", to: "TEST-unrelated" },
      ],
    ),
    test_("TEST-a"),
  ];
  const reviewFile = (
    overrides: Partial<SiblingReview> = {},
  ): SiblingReview => ({
    version: 1,
    requirementId: "REQ-evidence",
    sourceFile: "src/bulk.ts",
    symbol: "bulk",
    verdict: "holds",
    testId: "TEST-a",
    note: "It records the caller.",
    statementHash: firmEditStatementHash(STATEMENT),
    codeHash: "sha256:code",
    recordedAt: "t",
    ...overrides,
  });
  const options = (
    stored: SiblingReview | undefined,
    extra: Record<string, unknown> = {},
  ) => ({
    knowledge: head,
    readBaseKnowledge: () => base,
    changedPaths: new Set<string>(),
    codeHash: async () => "sha256:code",
    readRequirementText: () => undefined,
    readReview: (file: string) =>
      stored !== undefined &&
      file === siblingReviewPath("REQ-evidence", "src/bulk.ts", "bulk")
        ? serializeSiblingReview(stored)
        : undefined,
    ...extra,
  });

  describe("code renamed under a new symbol id", () => {
    const linked = (id: string, file: string, title: string) =>
      symbol(
        id,
        file,
        title,
        ["REQ-new"],
        [{ type: "covered_by", to: "TEST-a" }],
      );
    const renamedOptions = (
      stored: SiblingReview | undefined,
      file = "src/bulk.ts",
    ) => {
      const before = [
        ...base,
        linked("SYM-old", "src/bulk.ts", "bulk"),
        test_("TEST-a"),
      ];
      return options(stored, {
        knowledge: [
          ...base,
          linked("SYM-fresh", file, "bulkAll"),
          test_("TEST-a"),
        ],
        readBaseKnowledge: () => before,
        changedPaths: new Set([file, "src/bulk.ts"]),
        readBaseFile: () => "export function bulk() {\n  return 1;\n}\n",
        readHeadFile: () => headText,
      });
    };
    let headText = "export function bulkAll() {\n  return 1;\n}\n";

    test("asks about nothing when the code had no verdicts", async () => {
      expect(
        await createSiblingRuleDiagnostics(renamedOptions(undefined)),
      ).toEqual([]);
    });

    test("finds the verdicts where the predecessor was, and asks to record them again", async () => {
      const [finding, ...more] = await createSiblingRuleDiagnostics(
        renamedOptions(reviewFile()),
      );
      expect(more).toEqual([]);
      expect(finding?.message).toContain("edits bulkAll in src/bulk.ts");
      expect(finding?.message).toContain("moved or was renamed");
    });

    test("pairs a renamed file through the renames the change makes", async () => {
      const found = renamedOptions(undefined, "src/bulk-all.ts");
      expect(
        (await createSiblingRuleDiagnostics(found)).map((entry) => entry.id),
      ).toEqual(["sibling_rule_unreviewed"]);
      expect(
        await createSiblingRuleDiagnostics({
          ...found,
          renames: renamedFilesOf([
            { path: "src/bulk-all.ts", oldPath: "src/bulk.ts" },
          ]),
        }),
      ).toEqual([]);
    });

    test("judges as new code that replaces the linked function instead of renaming it", async () => {
      headText = "export function bulkAll() {\n  return 2;\n}\n";
      try {
        const [finding, ...more] = await createSiblingRuleDiagnostics(
          renamedOptions(undefined),
        );
        expect(more).toEqual([]);
        expect(finding?.message).toContain("links bulkAll in src/bulk.ts to");
      } finally {
        headText = "export function bulkAll() {\n  return 1;\n}\n";
      }
    });

    test("judges as new an unrelated function in another file linked to the same requirement", async () => {
      const [finding, ...more] = await createSiblingRuleDiagnostics(
        options(undefined, {
          knowledge: [
            ...base,
            linked("SYM-other", "src/other.ts", "other"),
            test_("TEST-a"),
          ],
          readBaseKnowledge: () => [
            ...base,
            linked("SYM-old", "src/bulk.ts", "bulk"),
          ],
          changedPaths: new Set(["src/other.ts", "src/bulk.ts"]),
        }),
      );
      expect(more).toEqual([]);
      expect(finding?.message).toContain("links other in src/other.ts to");
    });
  });

  describe("a merge's own links and the links of the sides it brings in", () => {
    test("a link a merged side holds is not new, and one no side holds is", async () => {
      const [finding] = await createSiblingRuleDiagnostics(options(undefined));
      expect(finding?.entityId).toBe("SYM-new");
      // The side already linked the symbol: the merge only brings it in.
      expect(
        await createSiblingRuleDiagnostics({
          ...options(undefined),
          readMergedKnowledge: () => [head],
        }),
      ).toEqual([]);
      // A side that holds other code does not hide it.
      expect(
        (
          await createSiblingRuleDiagnostics({
            ...options(undefined),
            readMergedKnowledge: () => [base],
          })
        ).map((entry) => entry.entityId),
      ).toEqual(["SYM-new"]);
    });

    test("a requirement current in a merged side is not revived by the merge", async () => {
      const retired = head.map((result) =>
        result.entity.id === "REQ-new"
          ? req("REQ-new", { status: "deprecated", subjects: ["write.route"] })
          : result,
      );
      const run = (sides: ExtractionResult[][]) =>
        createSiblingRuleDiagnostics({
          ...options(undefined),
          readBaseKnowledge: () => retired,
          readMergedKnowledge: () => sides,
        });
      expect((await run([])).map((entry) => entry.entityId)).toEqual([
        "SYM-new",
      ]);
      expect(await run([head])).toEqual([]);
    });
  });

  describe("withMergedSides", () => {
    test("adds what each side holds to the base, symbols' links by union", () => {
      const baseResults = [
        symbol("SYM-a", "src/a.ts", "a", ["REQ-a"]),
        req("REQ-a", { status: "deprecated" }),
        test_("TEST-a"),
      ];
      const side = [
        symbol("SYM-a", "src/a.ts", "a", ["REQ-a", "REQ-b"]),
        symbol("SYM-b", "src/b.ts", "b", ["REQ-b"]),
        req("REQ-a"),
        test_("TEST-a"),
      ];
      expect(withMergedSides(baseResults, [])).toBe(baseResults);
      const merged = withMergedSides(baseResults, [side]);
      const find = (id: string) =>
        merged.find((result) => result.entity.id === id);
      expect(find("SYM-a")?.relationships.map((link) => link.to)).toEqual([
        "REQ-a",
        "REQ-b",
      ]);
      expect(find("SYM-b")?.relationships.map((link) => link.to)).toEqual([
        "REQ-b",
      ]);
      // A requirement is current when any side has it current.
      expect(find("REQ-a")?.entity.status).toBe("open");
      expect(find("TEST-a")).toBe(baseResults[2]);
      // Retired everywhere stays retired, and the base's record leads.
      const gone = [req("REQ-a", { status: "deprecated" })];
      expect(
        withMergedSides(gone, [[req("REQ-a", { status: "archived" })]]).map(
          (result) => result.entity.status,
        ),
      ).toEqual(["deprecated"]);
    });
  });

  test("says nothing without a new link or without a sibling", async () => {
    expect(
      await createSiblingRuleDiagnostics({
        ...options(undefined),
        readBaseKnowledge: () => head,
      }),
    ).toEqual([]);
    expect(
      await createSiblingRuleDiagnostics({
        ...options(undefined),
        knowledge: head.filter((result) => result.entity.id !== "REQ-evidence"),
        readBaseKnowledge: () => [],
      }),
    ).toEqual([]);
  });

  test("blocks with the siblings, their statements and the exact call", async () => {
    const [finding, ...more] = await createSiblingRuleDiagnostics(
      options(undefined),
    );
    expect(more).toEqual([]);
    expect(finding).toMatchObject({
      id: "sibling_rule_unreviewed",
      blocking: true,
      severity: "error",
      entityId: "SYM-new",
      files: ["src/bulk.ts"],
    });
    expect(finding?.message).toContain(
      `REQ-evidence on write.route (no verdict recorded): ${STATEMENT.replace(/\.$/, "")}.`,
    );
    const input = {
      reviews: [
        {
          requirementId: "REQ-evidence",
          sourceFile: "src/bulk.ts",
          symbol: "bulk",
          verdict: "",
          note: "",
        },
      ],
    };
    expect(finding?.evidence).toMatchObject({
      reviewInput: input,
      nextActions: [
        { operation: "kb_review_firm_edit", input, required: true },
      ],
    });
    expect(finding?.suggestion).toContain(JSON.stringify(input));
    const [staged] = await createSiblingRuleDiagnostics(
      options(undefined, { hasUnstagedChanges: () => true }),
    );
    expect(staged?.suggestion).toContain('"staged":true');
  });

  test("new code linked to a retired requirement is judged against the current requirements on its subjects", async () => {
    const retiredHead = head.map((result) =>
      result.entity.id === "REQ-new"
        ? req("REQ-new", { status: "deprecated", subjects: ["write.route"] })
        : result,
    );
    const [finding, ...more] = await createSiblingRuleDiagnostics({
      ...options(undefined),
      knowledge: retiredHead,
    });
    expect(more).toEqual([]);
    expect(finding).toMatchObject({
      id: "sibling_rule_unreviewed",
      blocking: true,
      entityId: "SYM-new",
    });
    expect(finding?.message).toContain("REQ-evidence on write.route");
    // The requirement is revived later: the link counts as new then.
    const revived = await createSiblingRuleDiagnostics({
      ...options(undefined),
      readBaseKnowledge: () => retiredHead,
    });
    expect(revived.map((entry) => entry.entityId)).toEqual(["SYM-new"]);
  });

  test("quotes a long statement cut short", async () => {
    const long = `${"word ".repeat(100)}end`;
    const knowledge = head.map((result) =>
      result.entity.id === "REQ-evidence"
        ? req("REQ-evidence", { subjects: ["write.route"], body: long })
        : result,
    );
    const [finding] = await createSiblingRuleDiagnostics({
      ...options(undefined),
      knowledge,
    });
    expect(finding?.message).toContain("word…");
    expect(finding?.message).not.toContain("end");
  });

  test("passes a current verdict and blocks each kind of stale one", async () => {
    expect(await createSiblingRuleDiagnostics(options(reviewFile()))).toEqual(
      [],
    );
    for (const [stored, reason] of [
      [reviewFile({ statementHash: "sha256:old" }), "requirement changed"],
      [reviewFile({ codeHash: "sha256:old" }), "code changed"],
      [reviewFile({ testId: "TEST-unrelated" }), "no longer covers"],
      [reviewFile({ testId: "TEST-missing" }), "no longer covers"],
    ] as const) {
      const [finding] = await createSiblingRuleDiagnostics(options(stored));
      expect(finding?.message).toContain(reason);
    }
    expect(
      await createSiblingRuleDiagnostics(
        options(reviewFile({ verdict: "not_applicable" })),
      ),
    ).toEqual([]);
  });

  test("without code to compare, judges the requirement and the test only", async () => {
    const { codeHash: _code, ...withoutCode } = options(
      reviewFile({ codeHash: "sha256:old" }),
    );
    expect(await createSiblingRuleDiagnostics(withoutCode)).toEqual([]);
  });

  test("names two siblings and every requirement the symbol is linked to", async () => {
    const more = [
      ...head,
      req("REQ-second", { subjects: ["write.route"] }),
      symbol("SYM-second", "src/two.ts", "two", ["REQ-second"]),
    ];
    const [finding] = await createSiblingRuleDiagnostics({
      ...options(undefined),
      knowledge: more,
    });
    expect(finding?.message).toContain("2 other current requirements are");
    expect(finding?.message).toContain("links bulk in src/bulk.ts to REQ-new");
  });

  test("asks about a requirement no code implements yet, in another directory", async () => {
    const more = [
      ...head,
      ...["a", "b", "c", "d"].map((name) =>
        req(`REQ-x-${name}`, { subjects: ["write.route"] }),
      ),
      symbol("SYM-far", "src/routes/far.ts", "far", ["REQ-x-a"]),
    ];
    const findings = await createSiblingRuleDiagnostics({
      ...options(undefined),
      knowledge: more,
    });
    const finding = findings.find((item) => item.entityId === "SYM-far");
    expect(finding?.message).toContain("5 other current requirements are");
    expect(finding?.message).toContain("REQ-x-d on write.route");
  });

  describe("when the linked code changes later", () => {
    const edited = (
      stored: SiblingReview | undefined,
      extra: Record<string, unknown> = {},
    ) => ({
      ...options(stored, {
        readBaseKnowledge: () => head,
        changedPaths: new Set(["src/bulk.ts"]),
        codeHash: async () => "sha256:edited",
        ...extra,
      }),
    });

    test("asks again about the siblings the old code had a verdict for", async () => {
      const [finding, ...more] = await createSiblingRuleDiagnostics(
        edited(reviewFile()),
      );
      expect(more).toEqual([]);
      expect(finding?.message).toContain(
        "edits bulk in src/bulk.ts, which implements REQ-new",
      );
      expect(finding?.message).toContain("the code changed after the verdict");
    });

    test("does not ask again while the verdict still matches the code", async () => {
      expect(
        await createSiblingRuleDiagnostics(
          edited(reviewFile(), { codeHash: async () => "sha256:code" }),
        ),
      ).toEqual([]);
    });

    test("does not ask about a symbol that has no verdict, a file the change leaves alone, or a retired symbol", async () => {
      expect(await createSiblingRuleDiagnostics(edited(undefined))).toEqual([]);
      expect(
        await createSiblingRuleDiagnostics(
          edited(reviewFile(), { changedPaths: new Set(["src/other.ts"]) }),
        ),
      ).toEqual([]);
      expect(
        await createSiblingRuleDiagnostics(
          edited(reviewFile(), {
            knowledge: head.map((result) =>
              result.entity.id === "SYM-new"
                ? { ...result, entity: { ...result.entity, status: "retired" } }
                : result,
            ),
          }),
        ),
      ).toEqual([]);
    });

    test("does not rejudge in a range of commits, which has no code to compare", async () => {
      const { codeHash: _code, ...range } = edited(
        reviewFile({ codeHash: "sha256:old" }),
      );
      expect(await createSiblingRuleDiagnostics(range)).toEqual([]);
    });

    test("a verdict that still matches does not block a commit that links the symbol anew", async () => {
      expect(
        await createSiblingRuleDiagnostics(
          options(reviewFile(), {
            readBaseKnowledge: () => base,
            changedPaths: new Set(["src/bulk.ts", ".kb/symbols.yaml"]),
          }),
        ),
      ).toEqual([]);
    });
  });

  describe("when the symbol moves or is renamed", () => {
    const moved = (file: string, title: string) =>
      head.map((result) =>
        result.entity.id === "SYM-new"
          ? {
              ...symbol(
                "SYM-new",
                file,
                title,
                ["REQ-new"],
                [{ type: "covered_by", to: "TEST-a" }],
              ),
            }
          : result,
      );
    const movedOptions = (
      stored: SiblingReview | undefined,
      file: string,
      title: string,
      extra: Record<string, unknown> = {},
    ) => ({
      ...options(stored, {
        knowledge: moved(file, title),
        readBaseKnowledge: () => head,
        changedPaths: new Set([file, "src/bulk.ts"]),
        ...extra,
      }),
      readReview: (path: string) =>
        stored !== undefined &&
        path === siblingReviewPath("REQ-evidence", "src/bulk.ts", "bulk")
          ? serializeSiblingReview(stored)
          : undefined,
    });

    test("finds the verdict at the old place and asks to record it again where the symbol is", async () => {
      for (const [file, title] of [
        ["src/write/bulk.ts", "bulk"],
        ["src/bulk.ts", "writeMany"],
      ] as const) {
        const [finding, ...more] = await createSiblingRuleDiagnostics(
          movedOptions(reviewFile(), file, title),
        );
        expect(more).toEqual([]);
        expect(finding?.message).toContain("moved or was renamed");
        expect(finding?.evidence).toMatchObject({
          reviewInput: { reviews: [{ sourceFile: file, symbol: title }] },
        });
      }
    });

    test("finds the verdict in the base tree when the change deletes it", async () => {
      const stored = reviewFile();
      const text = serializeSiblingReview(stored);
      const oldPath = siblingReviewPath("REQ-evidence", "src/bulk.ts", "bulk");
      const gone = {
        ...movedOptions(stored, "src/write/bulk.ts", "bulk"),
        readReview: () => undefined,
      };
      expect(await createSiblingRuleDiagnostics(gone)).toEqual([]);
      const [finding, ...more] = await createSiblingRuleDiagnostics({
        ...gone,
        readBaseReview: (path: string) => (path === oldPath ? text : undefined),
      });
      expect(more).toEqual([]);
      expect(finding?.message).toContain("moved or was renamed");
      expect(
        await createSiblingRuleDiagnostics({
          ...gone,
          readBaseReview: () => undefined,
        }),
      ).toEqual([]);
    });

    test("names a change of the code at the old place first", async () => {
      const [finding] = await createSiblingRuleDiagnostics(
        movedOptions(
          reviewFile({ codeHash: "sha256:old" }),
          "src/write/bulk.ts",
          "bulk",
        ),
      );
      expect(finding?.message).toContain("the code changed after the verdict");
    });

    test("is quiet once the verdict is recorded where the symbol is", async () => {
      const current = reviewFile({ sourceFile: "src/write/bulk.ts" });
      expect(
        await createSiblingRuleDiagnostics({
          ...movedOptions(current, "src/write/bulk.ts", "bulk"),
          readReview: (path: string) =>
            path ===
            siblingReviewPath("REQ-evidence", "src/write/bulk.ts", "bulk")
              ? serializeSiblingReview(current)
              : undefined,
        }),
      ).toEqual([]);
    });

    test("a moved symbol with no verdict anywhere is not asked unless new", async () => {
      expect(
        await createSiblingRuleDiagnostics(
          movedOptions(undefined, "src/write/bulk.ts", "bulk"),
        ),
      ).toEqual([]);
    });
  });

  describe("when a requirement's statement changes", () => {
    const reviewPaths = [
      siblingReviewPath("REQ-evidence", "src/bulk.ts", "bulk") as string,
    ];
    const statementOptions = (
      stored: SiblingReview | undefined,
      extra: Record<string, unknown> = {},
    ) =>
      options(stored, {
        readBaseKnowledge: () => head,
        changedPaths: new Set([".kb/requirements/REQ-evidence.md"]),
        listReviews: () => reviewPaths,
        ...extra,
      });

    test("asks again for a verdict recorded against the old statement, without comparing code", async () => {
      const [finding, ...more] = await createSiblingRuleDiagnostics(
        statementOptions(
          reviewFile({ statementHash: "sha256:old", codeHash: "sha256:other" }),
        ),
      );
      expect(more).toEqual([]);
      expect(finding).toMatchObject({ blocking: true, entityId: "SYM-new" });
      expect(finding?.message).toContain("the requirement changed after");
      expect(finding?.message).toContain(
        "edits a requirement with a verdict for bulk",
      );
    });

    test("also catches a verdict file the change adds against an old statement", async () => {
      const [finding] = await createSiblingRuleDiagnostics(
        statementOptions(reviewFile({ statementHash: "sha256:old" }), {
          changedPaths: new Set(reviewPaths),
        }),
      );
      expect(finding?.message).toContain("the requirement changed after");
    });

    test("judges the merged tree's verdicts when a merge takes the restated requirement and the verdict from its parents", async () => {
      const merge = statementOptions(
        reviewFile({ statementHash: "sha256:old" }),
        {
          changedPaths: new Set(),
          mergeInherited: [".kb/requirements/REQ-evidence.md"],
        },
      );
      const [finding] = await createSiblingRuleDiagnostics(merge);
      expect(finding?.message).toContain("the requirement changed after");
      expect(
        await createSiblingRuleDiagnostics({
          ...merge,
          mergeInherited: ["src/else.ts"],
        }),
      ).toEqual([]);
      expect(
        await createSiblingRuleDiagnostics({
          ...statementOptions(reviewFile(), { changedPaths: new Set() }),
          mergeInherited: reviewPaths,
        }),
      ).toEqual([]);
    });

    test("judges a range of commits the same way", async () => {
      const { codeHash: _code, ...range } = statementOptions(
        reviewFile({ statementHash: "sha256:old" }),
      );
      const [finding] = await createSiblingRuleDiagnostics(range);
      expect(finding?.message).toContain("the requirement changed after");
    });

    test("passes a verdict that matches, and leaves alone what the change does not touch", async () => {
      expect(
        await createSiblingRuleDiagnostics(statementOptions(reviewFile())),
      ).toEqual([]);
      expect(
        await createSiblingRuleDiagnostics(
          statementOptions(reviewFile({ statementHash: "sha256:old" }), {
            changedPaths: new Set(["src/else.ts"]),
          }),
        ),
      ).toEqual([]);
    });

    test("ignores a verdict for a symbol or requirement that is gone, or that is not a verdict", async () => {
      const stale = reviewFile({ statementHash: "sha256:old" });
      expect(
        await createSiblingRuleDiagnostics(
          statementOptions(
            reviewFile({ statementHash: "sha256:old", symbol: "gone" }),
            { listReviews: () => reviewPaths },
          ),
        ),
      ).toEqual([]);
      expect(
        await createSiblingRuleDiagnostics(
          statementOptions(stale, {
            listReviews: () => [
              ".kb/sibling-reviews/REQ-retired/x.json",
              ".kb/sibling-reviews/REQ-evidence/junk.json",
            ],
            changedPaths: new Set([
              ".kb/sibling-reviews/REQ-retired/x.json",
              ".kb/sibling-reviews/REQ-evidence/junk.json",
            ]),
          }),
        ),
      ).toEqual([]);
    });
  });
});

describe("siblingCodeReader without a file", () => {
  test("hashes a file the tree does not hold as removed", async () => {
    const read = siblingCodeReader({
      readFile: () => undefined,
      declarationsOf: async () => {
        throw new Error("not read");
      },
    });
    expect(await read("src/gone.ts", "gone")).toBe(FIRM_EDIT_REMOVED_CODE_HASH);
  });
});
