import { afterEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import type { EntitySummary, IndexedSymbol } from "../src/knowledge-index";
import {
  MAX_EVENT_CHARS,
  MAX_SEARCH_REQUIREMENTS,
  MAX_SESSION_CHARS,
  MAX_SESSION_ROWS,
  type ReadView,
  busyLine,
  globFilter,
  grepRegExp,
  hookReadRows,
  matchingLines,
  orderCalled,
  purposeSentence,
  readContext,
  resolveReadViews,
  searchToolRead,
} from "../src/read-context";
import { claimSnippetSlot } from "../src/snippets";

const temporaryRoots: string[] = [];

afterEach(() => {
  for (const root of temporaryRoots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

function tempDir(prefix = "kibi-read-context-"): string {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  temporaryRoots.push(directory);
  return directory;
}

function write(root: string, relativePath: string, content: string): void {
  const target = path.join(root, relativePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

const SUMMARIES: Record<string, EntitySummary> = {
  "REQ-cap": {
    id: "REQ-cap",
    title: "A user owns at most 10 organizations",
    status: "open",
    firmness: "firm",
  },
  "REQ-name": { id: "REQ-name", title: "Names are trimmed", status: "open" },
  "REQ-old": { id: "REQ-old", title: "Old rule", status: "superseded" },
  "REQ-replaced": {
    id: "REQ-replaced",
    title: "Replaced rule",
    status: "closed",
    supersededBy: "REQ-cap",
  },
};

const summarize = (id: string): EntitySummary =>
  SUMMARIES[id] ?? { id, title: `Rule ${id}`, status: "open" };

function symbol(
  title: string,
  line: number,
  endLine: number,
  implementsIds: string[],
): IndexedSymbol {
  return {
    id: `SYM-${title}`,
    title,
    line,
    endLine,
    implements: implementsIds,
    coveredBy: [],
    executableFor: [],
  };
}

const ORGS: IndexedSymbol[] = [
  symbol("createOrganization", 1, 20, ["REQ-cap", "REQ-name"]),
  symbol("checkCap", 5, 9, ["REQ-cap"]),
  symbol("renameOrganization", 30, 40, ["REQ-name", "REQ-old"]),
];

const HEADER = "Kibi requirements linked to the code in view:";
const HINT =
  'These are the rules of the code in view, not every rule of the task: kb_search the task for the others. kb_query({id:"<id>", includeBody:true}) gives a requirement\'s full text and why it exists.';

function rows(
  views: ReadView[],
  options: {
    stateDir?: string | undefined;
    sessionKey?: string;
    alreadyShown?: ReadonlySet<string>;
  } = {},
) {
  return readContext({
    views,
    summarize,
    stateDir: options.stateDir,
    sessionKey: options.sessionKey ?? "s",
    alreadyShown: options.alreadyShown,
  });
}

describe("rows for the code in view", () => {
  test("a read range names the innermost symbol's requirements, firm first", () => {
    expect(
      rows([
        {
          relativePath: "src/orgs.ts",
          symbols: ORGS,
          focus: [{ start: 6, end: 7 }],
        },
      ]),
    ).toEqual({
      text: [
        HEADER,
        "- REQ-cap [firm: ask before changing]: A user owns at most 10 organizations — checkCap",
        "- REQ-name: Names are trimmed — createOrganization",
        HINT,
      ].join("\n"),
      ids: ["REQ-cap", "REQ-name"],
      paths: ["src/orgs.ts"],
    });
  });

  test("retired requirements and lines outside every symbol name nothing", () => {
    const views = (start: number, end: number): ReadView[] => [
      { relativePath: "src/orgs.ts", symbols: ORGS, focus: [{ start, end }] },
    ];
    expect(rows(views(50, 60))).toBeUndefined();
    const retired = [symbol("old", 1, 5, ["REQ-old", "REQ-replaced"])];
    expect(
      rows([{ relativePath: "src/old.ts", symbols: retired }]),
    ).toBeUndefined();
  });

  test("a whole file with few requirements lists them, most symbols first", () => {
    const text = rows([{ relativePath: "src/orgs.ts", symbols: ORGS }])?.text;
    expect(text?.split("\n").slice(1, 3)).toEqual([
      "- REQ-cap [firm: ask before changing]: A user owns at most 10 organizations — createOrganization",
      "- REQ-name: Names are trimmed — createOrganization",
    ]);
  });

  test("a busy file read whole names its ids on one line", () => {
    const ids = ["REQ-a", "REQ-b", "REQ-c", "REQ-d", "REQ-e", "REQ-f"];
    const busy = ids.map((id, index) =>
      symbol(`fn${index}`, index * 10 + 1, index * 10 + 5, [id]),
    );
    const context = rows([{ relativePath: "src/busy.ts", symbols: busy }]);
    expect(context?.text.split("\n")[1]).toBe(
      "- src/busy.ts implements 6 requirements: REQ-a, REQ-b, REQ-c, REQ-d, REQ-e, REQ-f; reading a line range narrows them to the code in view.",
    );
    expect(context?.ids).toEqual([]);
    expect(context?.paths).toEqual(["src/busy.ts"]);
  });

  test("a busy file's id line stays within its budget without cutting ids or the narrowing suffix", () => {
    const busy = Array.from({ length: 60 }, (_, index) =>
      symbol(`fn${index}`, index * 10 + 1, index * 10 + 5, [
        `REQ-long-requirement-identifier-${index}`,
      ]),
    );
    const line = rows([
      { relativePath: "src/busy.ts", symbols: busy },
    ])?.text.split("\n")[1] as string;
    expect(line.length).toBeLessThanOrEqual(600);
    expect(line).toMatch(
      / \(\+\d+ more\); reading a line range narrows them to the code in view\.$/,
    );
    expect(line).not.toContain("…");
    const shown = line.match(/REQ-long-requirement-identifier-\d+/g) ?? [];
    expect(line).toContain(`(+${60 - shown.length} more)`);
  });

  test("a busy file whose ids cannot fit still names the count and keeps the suffix", () => {
    const long = `REQ-${"x".repeat(700)}`;
    const line = busyLine({ relativePath: "src/busy.ts", symbols: [] }, [
      long,
      long,
    ]);
    expect(line).toBe(
      "- src/busy.ts implements 2 requirements: +2 more; reading a line range narrows them to the code in view.",
    );
  });

  test("rows from several files name each file", () => {
    const other = [symbol("load", 1, 3, ["REQ-load"])];
    const text = rows([
      {
        relativePath: "src/orgs.ts",
        symbols: ORGS,
        focus: [{ start: 6, end: 6 }],
      },
      { relativePath: "src/load.ts", symbols: other },
    ])?.text;
    expect(text).toContain("— checkCap (src/orgs.ts)");
    expect(text).toContain("- REQ-load: Rule REQ-load — load (src/load.ts)");
  });

  test("at most three rows per event when lines are in view", () => {
    const many = [symbol("all", 1, 9, ["REQ-1", "REQ-2", "REQ-3", "REQ-4"])];
    expect(
      rows([
        {
          relativePath: "src/a.ts",
          symbols: many,
          focus: [{ start: 2, end: 2 }],
        },
      ])?.ids,
    ).toEqual(["REQ-1", "REQ-2", "REQ-3"]);
  });

  test("an event over its character budget gives up the paths, then the hint, before a row", () => {
    const deep = (name: string) => `src/${"nested/".repeat(55)}${name}.ts`;
    const context = rows([
      {
        relativePath: deep("a"),
        symbols: [symbol("a", 1, 9, ["REQ-1"])],
        focus: [{ start: 2, end: 2 }],
      },
      {
        relativePath: deep("b"),
        symbols: [symbol("b", 1, 9, ["REQ-2"])],
        focus: [{ start: 2, end: 2 }],
      },
      {
        relativePath: deep("c"),
        symbols: [symbol("c", 1, 9, ["REQ-3"])],
        focus: [{ start: 2, end: 2 }],
      },
    ]);
    expect(context?.ids).toEqual(["REQ-1", "REQ-2", "REQ-3"]);
    expect(context?.text).toContain(deep("a"));
    expect(context?.text).not.toContain(deep("c"));
    expect(context?.text).not.toContain("kb_query");
    expect(context?.text.length).toBeLessThanOrEqual(MAX_EVENT_CHARS);
  });

  test("requirements a Kibi result already showed are skipped, except a firm one in view", () => {
    const view: ReadView = {
      relativePath: "src/orgs.ts",
      symbols: ORGS,
      focus: [{ start: 6, end: 6 }],
    };
    expect(
      rows([view], { alreadyShown: new Set(["REQ-cap", "REQ-name"]) })?.ids,
    ).toEqual(["REQ-cap"]);
    expect(
      rows([{ relativePath: "src/orgs.ts", symbols: ORGS }], {
        alreadyShown: new Set(["REQ-cap", "REQ-name"]),
      }),
    ).toBeUndefined();
  });
});

describe("searches", () => {
  test("a search names the requirements of the symbols with the most matches", () => {
    const context = rows([
      { relativePath: "src/orgs.ts", symbols: ORGS, matches: [31, 32, 33, 6] },
    ]);
    expect(context?.ids).toEqual(["REQ-name", "REQ-cap"]);
    expect(context?.text).toContain(
      "- REQ-name: Names are trimmed — renameOrganization",
    );
  });

  test("a search across files is ranked as a whole, each requirement once", () => {
    const other = [symbol("load", 1, 9, ["REQ-name", "REQ-load"])];
    const context = rows([
      { relativePath: "src/orgs.ts", symbols: ORGS, matches: [6] },
      { relativePath: "src/load.ts", symbols: other, matches: [1, 2, 3] },
    ]);
    expect(context?.ids).toEqual(["REQ-load", "REQ-name", "REQ-cap"]);
  });

  test("a search that qualifies too many requirements stays silent", () => {
    const ids = Array.from(
      { length: MAX_SEARCH_REQUIREMENTS + 1 },
      (_, index) => `REQ-${index}`,
    );
    const wide = [symbol("all", 1, 9, ids)];
    expect(
      rows([{ relativePath: "src/a.ts", symbols: wide, matches: [2] }]),
    ).toBeUndefined();
  });

  test("matches outside every linked symbol name nothing", () => {
    expect(
      rows([{ relativePath: "src/orgs.ts", symbols: ORGS, matches: [50] }]),
    ).toBeUndefined();
  });
});

describe("session memory and budget", () => {
  const view = (start: number): ReadView => ({
    relativePath: "src/orgs.ts",
    symbols: ORGS,
    focus: [{ start, end: start }],
  });

  test("each requirement and the hint are shown once per session key", () => {
    const stateDir = tempDir();
    const first = rows([view(6)], { stateDir });
    expect(first?.text).toContain(HINT);
    expect(rows([view(6)], { stateDir })).toBeUndefined();
    expect(rows([view(35)], { stateDir })).toBeUndefined();
    // After a context reset the host passes a new key.
    const again = rows([view(6)], { stateDir, sessionKey: "s#1" });
    expect(again?.ids).toEqual(["REQ-cap", "REQ-name"]);
    // A new requirement in a later event comes without the hint.
    const later = rows(
      [{ relativePath: "src/x.ts", symbols: [symbol("x", 1, 2, ["REQ-x"])] }],
      { stateDir },
    );
    expect(later?.text).toBe(`${HEADER}\n- REQ-x: Rule REQ-x — x`);
  });

  test("a busy file's line is shown once per session", () => {
    const stateDir = tempDir();
    const busy = Array.from({ length: 6 }, (_, index) =>
      symbol(`fn${index}`, index * 10 + 1, index * 10 + 5, [`REQ-${index}`]),
    );
    const read: ReadView = { relativePath: "src/busy.ts", symbols: busy };
    expect(rows([read], { stateDir })).toBeDefined();
    expect(rows([read], { stateDir })).toBeUndefined();
  });

  test("the session row budget stops rows", () => {
    const stateDir = tempDir();
    let shown = 0;
    for (let index = 0; index < MAX_SESSION_ROWS + 3; index++) {
      const context = rows(
        [
          {
            relativePath: `src/f${index}.ts`,
            symbols: [symbol("f", 1, 2, [`REQ-f${index}`])],
          },
        ],
        { stateDir },
      );
      shown += context?.ids.length ?? 0;
    }
    expect(shown).toBe(MAX_SESSION_ROWS);
  });

  test("the session row budget also stops a busy line", () => {
    const stateDir = tempDir();
    const ledger = path.join(stateDir, "read-rows");
    fs.mkdirSync(ledger, { recursive: true });
    const busy = Array.from({ length: 6 }, (_, index) =>
      symbol(`fn${index}`, index * 10 + 1, index * 10 + 5, [`REQ-${index}`]),
    );
    // Nine rows spent: one small row fits, the busy line after it does not.
    for (let index = 0; index < 9; index++)
      rows(
        [
          {
            relativePath: `src/f${index}.ts`,
            symbols: [symbol("f", 1, 2, [`REQ-f${index}`])],
          },
        ],
        { stateDir },
      );
    const context = rows(
      [
        {
          relativePath: "src/last.ts",
          symbols: [symbol("f", 1, 2, ["REQ-last"])],
        },
        { relativePath: "src/busy.ts", symbols: busy },
      ],
      { stateDir },
    );
    expect(context?.ids).toEqual(["REQ-last"]);
    expect(context?.text).not.toContain("src/busy.ts implements");
  });

  function spend(stateDir: string, key: string, chars: number): void {
    const file = path.join(
      stateDir,
      "read-rows",
      `${createHash("sha256").update(key).digest("hex").slice(0, 32)}.jsonl`,
    );
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(
      file,
      `${JSON.stringify({ rows: 0, chars })}\nnot json\n`,
    );
  }

  test("the session character budget stops busy lines and the hint, not rows", () => {
    const stateDir = tempDir();
    const key = "spent";
    spend(stateDir, key, MAX_SESSION_CHARS - 150);
    const busy = Array.from({ length: 6 }, (_, index) =>
      symbol(`fn${index}`, index * 10 + 1, index * 10 + 5, [`REQ-${index}`]),
    );
    expect(
      rows(
        [
          {
            relativePath: "src/x.ts",
            symbols: [symbol("x", 1, 2, ["REQ-x"])],
            focus: [{ start: 1, end: 1 }],
          },
          { relativePath: "src/busy.ts", symbols: busy },
        ],
        { stateDir, sessionKey: key },
      ),
    ).toEqual({
      text: `${HEADER}\n- REQ-x: Rule REQ-x — x (src/x.ts)`,
      ids: ["REQ-x"],
      paths: ["src/x.ts"],
    });
    spend(stateDir, key, 1000);
    // Spent entirely: a requirement not shown yet still is, without the hint.
    expect(rows([view(35)], { stateDir, sessionKey: key })?.text).toBe(
      `${HEADER}\n- REQ-name: Names are trimmed — renameOrganization`,
    );
    expect(rows([view(35)], { stateDir, sessionKey: key })).toBeUndefined();
  });

  test("a requirement in view is shown when the session characters are spent", () => {
    const stateDir = tempDir();
    spend(stateDir, "k", MAX_SESSION_CHARS - 60);
    const context = rows(
      [{ relativePath: "src/x.ts", symbols: [symbol("x", 1, 2, ["REQ-x"])] }],
      { stateDir, sessionKey: "k" },
    );
    expect(context?.ids).toEqual(["REQ-x"]);
    expect(context?.text).not.toContain(HINT);
  });

  test("a whole-file read after a spent session shows both requirements, the one with rests_on first", () => {
    const stateDir = tempDir();
    spend(stateDir, "spent", MAX_SESSION_CHARS - 10);
    const config = [
      symbol("loadConfig", 1, 20, ["REQ-a-plain", "REQ-b-governing"]),
    ];
    const withRestsOn = (id: string): EntitySummary => ({
      id,
      title: `Rule ${id}`,
      status: "open",
      firmness: "firm",
      ...(id === "REQ-b-governing"
        ? { restsOn: ["Only one warehouse ships orders for now"] }
        : {}),
    });
    const context = readContext({
      views: [{ relativePath: "src/config.ts", symbols: config }],
      summarize: withRestsOn,
      stateDir,
      sessionKey: "spent",
    });
    expect(context?.ids).toEqual(["REQ-b-governing", "REQ-a-plain"]);
    // Shown once: the same read later adds nothing.
    expect(
      readContext({
        views: [{ relativePath: "src/config.ts", symbols: config }],
        summarize: withRestsOn,
        stateDir,
        sessionKey: "spent",
      }),
    ).toBeUndefined();
  });

  test("a read range orders requirements with rests_on before those without, firmness aside", () => {
    const config = [
      symbol("loadConfig", 1, 20, ["REQ-a-plain", "REQ-b-governing"]),
    ];
    const context = readContext({
      views: [
        {
          relativePath: "src/config.ts",
          symbols: config,
          focus: [{ start: 5, end: 5 }],
        },
      ],
      summarize: (id) => ({
        id,
        title: `Rule ${id}`,
        status: "open",
        ...(id === "REQ-b-governing" ? { restsOn: ["For now"] } : {}),
      }),
      stateDir: undefined,
      sessionKey: "s",
    });
    expect(context?.ids).toEqual(["REQ-b-governing", "REQ-a-plain"]);
  });

  test("a session far over its characters still shows a requirement not shown yet", () => {
    const stateDir = tempDir();
    spend(stateDir, "full", MAX_SESSION_CHARS * 2);
    const first = rows(
      [{ relativePath: "src/y.ts", symbols: [symbol("y", 1, 2, ["REQ-y"])] }],
      { stateDir, sessionKey: "full" },
    );
    expect(first?.ids).toEqual(["REQ-y"]);
  });

  test("an unwritable state directory stays quiet rather than repeat rows", () => {
    const parent = tempDir();
    const stateDir = path.join(parent, "file");
    fs.writeFileSync(stateDir, "");
    expect(rows([view(6)], { stateDir })).toBeUndefined();
  });

  test("an unwritable budget ledger only loses the session budget", () => {
    const stateDir = tempDir();
    fs.writeFileSync(path.join(stateDir, "read-rows"), "");
    expect(rows([view(6)], { stateDir })?.ids).toEqual(["REQ-cap", "REQ-name"]);
  });
});

describe("grep patterns", () => {
  const grep = (
    pattern: string,
    flags: Partial<Parameters<typeof grepRegExp>[0]> = {},
  ) =>
    grepRegExp({
      pattern,
      ignoreCase: false,
      fixed: false,
      basic: false,
      word: false,
      ...flags,
    });

  test("extended, basic, fixed, word and case-insensitive patterns", () => {
    expect(grep("a|b").test("b")).toBe(true);
    expect(grep("cap\\|limit", { basic: true }).test("limit")).toBe(true);
    expect(grep("f(x)", { basic: true }).test("f(x)")).toBe(true);
    expect(grep("a\\.b", { basic: true }).test("a.b")).toBe(true);
    expect(grep("a\\.b", { basic: true }).test("axb")).toBe(false);
    expect(grep("a.b", { fixed: true }).test("axb")).toBe(false);
    expect(grep("cap", { word: true }).test("capital")).toBe(false);
    expect(grep("CAP", { ignoreCase: true }).test("cap")).toBe(true);
    expect(grep("x\\", { basic: true }).test("x\\")).toBe(true);
  });

  test("a pattern JavaScript cannot read matches as literal text", () => {
    expect(grep("(?<x").test("a (?<x b")).toBe(true);
  });

  test("matching lines of a file, none for a missing or oversized file", () => {
    const root = tempDir();
    write(root, "a.ts", "one\ncap here\nthree\ncap again\n");
    write(root, "big.ts", `cap\n${"x".repeat(1024 * 1024)}`);
    const cap = {
      pattern: "cap",
      ignoreCase: false,
      fixed: false,
      basic: false,
      word: false,
    };
    expect(matchingLines(path.join(root, "a.ts"), cap)).toEqual([2, 4]);
    expect(matchingLines(path.join(root, "missing.ts"), cap)).toEqual([]);
    expect(matchingLines(path.join(root, "big.ts"), cap)).toEqual([]);
  });
});

describe("resolving shell reads to views", () => {
  const files: Record<string, IndexedSymbol[]> = {
    "src/orgs.ts": ORGS,
    "src/tests.ts": [
      {
        id: "SYM-t",
        title: "t",
        implements: [],
        coveredBy: ["TEST-x"],
        executableFor: [],
      },
    ],
    "lib/other.ts": [symbol("other", 1, 3, ["REQ-other"])],
    ".kb/notes.md": [symbol("notes", 1, 3, ["REQ-cap"])],
  };

  function workspace(): string {
    const root = tempDir();
    write(
      root,
      "src/orgs.ts",
      `${Array.from({ length: 40 }, (_, index) => (index === 5 ? "  cap check" : `line ${index + 1}`)).join("\n")}\n`,
    );
    write(root, "src/tests.ts", "cap\n");
    write(root, "lib/other.ts", "cap\n");
    write(root, ".kb/notes.md", "cap\n");
    write(root, "src/plain.ts", "cap\n");
    return root;
  }

  const cap = {
    pattern: "cap",
    ignoreCase: false,
    fixed: false,
    basic: false,
    word: false,
  };

  test("a recursive search covers the linked source files under its directory", () => {
    const root = workspace();
    const views = resolveReadViews(
      [{ absolute: path.join(root, "src"), directory: true, grep: cap }],
      {
        workspaceRoot: root,
        files,
        isSource: (file) => !file.startsWith(".kb/"),
      },
    );
    expect(views).toEqual([
      { relativePath: "src/orgs.ts", symbols: ORGS, matches: [6] },
    ]);
    const everywhere = resolveReadViews(
      [{ absolute: root, directory: true, grep: cap }],
      {
        workspaceRoot: root,
        files,
        isSource: (file) => !file.startsWith(".kb/"),
        admits: globFilter("src/**"),
      },
    );
    expect(everywhere.map((view) => view.relativePath)).toEqual([
      "src/orgs.ts",
    ]);
  });

  test("a search of one file with no match, or an unlinked file, gives no view", () => {
    const root = workspace();
    const options = {
      workspaceRoot: root,
      files,
      isSource: () => true,
    };
    expect(
      resolveReadViews(
        [
          {
            absolute: path.join(root, "src/orgs.ts"),
            directory: false,
            grep: { ...cap, pattern: "absent" },
          },
          {
            absolute: path.join(root, "src/plain.ts"),
            directory: false,
            grep: cap,
          },
        ],
        options,
      ),
    ).toEqual([]);
  });

  test("ranged and whole reads keep the first view of each linked source file", () => {
    const root = workspace();
    const views = resolveReadViews(
      [
        {
          absolute: path.join(root, "src/orgs.ts"),
          directory: false,
          focus: [{ start: 1, end: 5 }],
        },
        { absolute: path.join(root, "src/orgs.ts"), directory: false },
        { absolute: path.join(root, "lib/other.ts"), directory: false },
        { absolute: path.join(root, "src/tests.ts"), directory: false },
        { absolute: path.join(root, ".kb/notes.md"), directory: false },
        { absolute: path.join(root, "src"), directory: true },
        { absolute: path.join(os.tmpdir(), "elsewhere.ts"), directory: false },
      ],
      {
        workspaceRoot: root,
        files,
        isSource: (file) => !file.startsWith(".kb/"),
      },
    );
    expect(views).toEqual([
      {
        relativePath: "src/orgs.ts",
        symbols: ORGS,
        focus: [{ start: 1, end: 5 }],
      },
      { relativePath: "lib/other.ts", symbols: files["lib/other.ts"] },
    ]);
  });
});

describe("glob filters", () => {
  test("stars, globstars, choices and literal characters", () => {
    expect(globFilter("*.ts")("src/a/b.ts")).toBe(true);
    expect(globFilter("*.ts")("src/a/b.js")).toBe(false);
    expect(globFilter("src/*.ts")("src/a/b.ts")).toBe(false);
    expect(globFilter("src/**/*.ts")("src/a/b.ts")).toBe(true);
    expect(globFilter("src/**")("src/a/b.ts")).toBe(true);
    expect(globFilter("*.{ts,tsx}")("a.tsx")).toBe(true);
    expect(globFilter("?.ts")("a.ts")).toBe(true);
    expect(globFilter("a,b}.ts")("a,b}.ts")).toBe(true);
    expect(globFilter("a+b.ts")("a+b.ts")).toBe(true);
  });
});

describe("host hook rows", () => {
  function project() {
    const root = tempDir();
    write(
      root,
      "src/orgs.ts",
      `${Array.from({ length: 40 }, (_, index) => (index === 5 ? "  cap check" : `line ${index + 1}`)).join("\n")}\n`,
    );
    return root;
  }
  const files = { "src/orgs.ts": ORGS };

  test("rows for shell reads, with a file Kibi listed counted as shown", () => {
    const root = project();
    const input = {
      workspaceRoot: root,
      files,
      isSource: () => true,
      summarize,
      stateDir: undefined,
      sessionKey: "s",
    };
    const read = {
      absolute: path.join(root, "src/orgs.ts"),
      directory: false,
    };
    expect(hookReadRows([read], input)?.ids).toEqual(["REQ-cap", "REQ-name"]);
    expect(
      hookReadRows([read], { ...input, shownPaths: new Set(["src/orgs.ts"]) }),
    ).toBeUndefined();
    expect(
      hookReadRows([read], { ...input, shownIds: ["REQ-cap"] })?.ids,
    ).toEqual(["REQ-name"]);
    expect(
      hookReadRows([{ ...read, absolute: path.join(root, "x.ts") }], input),
    ).toBeUndefined();
  });

  test("a search tool call as a read of a file or directory", () => {
    const root = project();
    expect(searchToolRead({ pattern: "cap", path: "src", cwd: root })).toEqual({
      absolute: path.join(root, "src"),
      directory: true,
      grep: {
        pattern: "cap",
        ignoreCase: false,
        fixed: false,
        basic: false,
        word: false,
      },
    });
    expect(
      searchToolRead({
        pattern: "a.b",
        path: path.join(root, "src/orgs.ts"),
        cwd: "/",
        ignoreCase: true,
        fixed: true,
      }),
    ).toMatchObject({
      directory: false,
      grep: { ignoreCase: true, fixed: true },
    });
    expect(
      searchToolRead({ pattern: "cap", path: " ", cwd: root }),
    ).toMatchObject({ absolute: root, directory: true });
    expect(searchToolRead({ pattern: "", cwd: root })).toBeUndefined();
    expect(searchToolRead({ pattern: 3, cwd: root })).toBeUndefined();
    expect(
      searchToolRead({ pattern: "cap", path: "missing", cwd: root }),
    ).toBeUndefined();
  });
});

describe("host hook rows after an edit snippet", () => {
  test("a file whose shared edit snippet was shown counts as shown", () => {
    const root = tempDir();
    write(root, "src/orgs.ts", "x\n");
    const stateDir = tempDir();
    claimSnippetSlot(stateDir, "s\u0000edit\u0000src/orgs.ts");
    expect(
      hookReadRows(
        [{ absolute: path.join(root, "src/orgs.ts"), directory: false }],
        {
          workspaceRoot: root,
          files: { "src/orgs.ts": ORGS },
          isSource: () => true,
          summarize,
          stateDir,
          sessionKey: "s",
        },
      ),
    ).toBeUndefined();
  });
});

describe("ReDoS and time-budget safety", () => {
  test("catastrophic-backtracking patterns fall back to literal matching and return immediately", () => {
    const root = tempDir();
    const evilLine = `${"a".repeat(120)}!\n`;
    write(root, "src/long.ts", `${evilLine}${"x".repeat(1200)}\nmatch_me\n`);
    const file = path.join(root, "src/long.ts");
    const started = Date.now();
    for (const pattern of [
      "(\\w+\\s?)+$",
      "(a+)+$",
      "(a|aa)+$",
      "(a)\\1+",
      "a".repeat(600),
    ]) {
      const re = grepRegExp({
        pattern,
        ignoreCase: false,
        fixed: false,
        basic: false,
        word: false,
      });
      expect(re).toBeInstanceOf(RegExp);
      expect(
        matchingLines(file, {
          pattern,
          ignoreCase: false,
          fixed: false,
          basic: false,
          word: false,
        }),
      ).toEqual([]);
    }
    expect(Date.now() - started).toBeLessThan(200);
    // An expired deadline exits immediately without scanning.
    expect(
      matchingLines(
        file,
        {
          pattern: "match_me",
          ignoreCase: false,
          fixed: false,
          basic: false,
          word: false,
        },
        0,
      ),
    ).toEqual([]);
    // Overlong lines (> 1000 chars) are skipped while normal lines match.
    expect(
      matchingLines(file, {
        pattern: "match_me",
        ignoreCase: false,
        fixed: false,
        basic: false,
        word: false,
      }),
    ).toEqual([3]);
  });
});

describe("rows for code the lines in view call", () => {
  const QUOTA: IndexedSymbol[] = [
    symbol("assertWithinRefundQuota", 1, 9, ["REQ-quota"]),
    symbol("fmt", 20, 22, ["REQ-short"]),
  ];
  const files: Record<string, IndexedSymbol[]> = {
    "src/quota.ts": QUOTA,
    "src/orgs.ts": ORGS,
  };
  const calledSummaries: Record<string, EntitySummary> = {
    "REQ-quota": {
      id: "REQ-quota",
      title: "Refunds per account are limited each day",
      status: "open",
      why: {
        recorded: true,
        text: "The limit bounds how much money one account can move out in a day. A later note follows.",
        from: "rationale",
      },
    },
    "REQ-closed": {
      id: "REQ-closed",
      title: "A closed rule",
      status: "superseded",
    },
  };
  const summarizeCalled = (id: string): EntitySummary =>
    calledSummaries[id] ?? summarize(id);

  const HANDLER = [
    'import { assertWithinRefundQuota } from "./quota";',
    "export async function refundHandler(user: string) {",
    "  assertWithinRefundQuota(user);",
    "  return fmt(user);",
    "}",
    "",
  ].join("\n");

  function workspace(): string {
    const root = tempDir();
    write(root, "src/handler.ts", HANDLER);
    write(
      root,
      "src/quota.ts",
      "export function assertWithinRefundQuota() {}\n",
    );
    write(root, "src/ledger.ts", "createLedger()\n");
    return root;
  }

  function input(root: string, stateDir?: string, sessionKey = "s") {
    return {
      workspaceRoot: root,
      files,
      isSource: () => true,
      summarize: summarizeCalled,
      stateDir,
      sessionKey,
    };
  }

  const handlerRead = (
    root: string,
    focus?: { start: number; end: number }[],
  ) => ({
    absolute: path.join(root, "src/handler.ts"),
    directory: false,
    ...(focus ? { focus } : {}),
  });

  test("a whole read of a file that calls a linked function names its requirement and why", () => {
    const root = workspace();
    const context = hookReadRows([handlerRead(root)], input(root));
    expect(context?.ids).toEqual(["REQ-quota"]);
    expect(context?.text).toContain(
      "- REQ-quota: Refunds per account are limited each day — via assertWithinRefundQuota (quota.ts); why: The limit bounds how much money one account can move out in a day",
    );
    expect(context?.text).not.toContain("A later note follows");
    // Short names (fmt) are not taken for a call.
    expect(context?.text).not.toContain("REQ-short");
    expect(context?.paths).toEqual(["src/handler.ts"]);
  });

  test("only the lines in view count, and a search counts its matched lines", () => {
    const root = workspace();
    expect(
      hookReadRows([handlerRead(root, [{ start: 4, end: 5 }])], input(root)),
    ).toBeUndefined();
    expect(
      hookReadRows([handlerRead(root, [{ start: 3, end: 3 }])], input(root))
        ?.ids,
    ).toEqual(["REQ-quota"]);
    const search = {
      absolute: path.join(root, "src/handler.ts"),
      directory: false,
      grep: {
        pattern: "return",
        ignoreCase: false,
        fixed: false,
        basic: false,
        word: false,
      },
    };
    expect(hookReadRows([search], input(root))).toBeUndefined();
    expect(
      hookReadRows(
        [{ ...search, grep: { ...search.grep, pattern: "assert" } }],
        input(root),
      )?.ids,
    ).toEqual(["REQ-quota"]);
  });

  test("a symbol the file defines, or one defined in several files, names nothing", () => {
    const root = workspace();
    const own = {
      ...input(root),
      files: {
        ...files,
        "src/handler.ts": [
          symbol("assertWithinRefundQuota", 1, 3, ["REQ-own"]),
        ],
      },
    };
    expect(hookReadRows([handlerRead(root)], own)?.ids).toEqual(["REQ-own"]);
    const twice = {
      ...input(root),
      files: {
        ...files,
        "src/other.ts": [
          symbol("assertWithinRefundQuota", 1, 3, ["REQ-other"]),
        ],
      },
    };
    expect(hookReadRows([handlerRead(root)], twice)).toBeUndefined();
  });

  test("a retired requirement of a called symbol names nothing", () => {
    const root = workspace();
    const retired = {
      ...input(root),
      files: {
        "src/quota.ts": [
          symbol("assertWithinRefundQuota", 1, 9, ["REQ-closed"]),
        ],
      },
    };
    expect(hookReadRows([handlerRead(root)], retired)).toBeUndefined();
  });

  test("a firm row of the focused symbol comes first, then the called one, then the other rows of code in view, three rows in all", () => {
    const view: ReadView = {
      relativePath: "src/orgs.ts",
      symbols: ORGS,
      focus: [{ start: 1, end: 20 }],
      called: [
        {
          name: "assertWithinRefundQuota",
          relativePath: "src/quota.ts",
          implements: ["REQ-quota"],
        },
      ],
    };
    const context = readContext({
      views: [view],
      summarize: summarizeCalled,
      stateDir: undefined,
      sessionKey: "s",
    });
    expect(context?.ids).toEqual(["REQ-cap", "REQ-quota", "REQ-name"]);
    const full = readContext({
      views: [
        { ...view, symbols: [...ORGS, symbol("extra", 1, 20, ["REQ-extra"])] },
      ],
      summarize: summarizeCalled,
      stateDir: undefined,
      sessionKey: "s",
    });
    expect(full?.ids).toHaveLength(3);
    expect(full?.ids.slice(0, 2)).toEqual(["REQ-cap", "REQ-quota"]);
  });

  test("a called row is shown once per session and counts against the session rows", () => {
    const root = workspace();
    const stateDir = tempDir();
    expect(
      hookReadRows([handlerRead(root)], input(root, stateDir))?.ids,
    ).toEqual(["REQ-quota"]);
    expect(
      hookReadRows([handlerRead(root)], input(root, stateDir)),
    ).toBeUndefined();
    const spent = tempDir();
    const ledger = path.join(
      spent,
      "read-rows",
      `${createHash("sha256").update("full").digest("hex").slice(0, 32)}.jsonl`,
    );
    fs.mkdirSync(path.dirname(ledger), { recursive: true });
    fs.writeFileSync(
      ledger,
      `${JSON.stringify({ rows: MAX_SESSION_ROWS, chars: 0 })}\n`,
    );
    expect(
      hookReadRows([handlerRead(root)], input(root, spent, "full")),
    ).toBeUndefined();
  });

  test("a row the lines in view reach is shown within the event limits even when the session's characters are spent", () => {
    const root = workspace();
    const stateDir = tempDir();
    const ledger = path.join(
      stateDir,
      "read-rows",
      `${createHash("sha256").update("k").digest("hex").slice(0, 32)}.jsonl`,
    );
    fs.mkdirSync(path.dirname(ledger), { recursive: true });
    fs.writeFileSync(
      ledger,
      `${JSON.stringify({ rows: 0, chars: MAX_SESSION_CHARS - 60 })}\n`,
    );
    expect(
      hookReadRows([handlerRead(root)], input(root, stateDir, "k"))?.ids,
    ).toEqual(["REQ-quota"]);
    expect(
      readContext({
        views: [
          { relativePath: "src/x.ts", symbols: [symbol("x", 1, 2, ["REQ-x"])] },
        ],
        summarize,
        stateDir,
        sessionKey: "k",
      })?.ids,
    ).toEqual(["REQ-x"]);
  });

  test("a called row too long for the event is dropped", () => {
    const long = (id: string): EntitySummary => ({
      id,
      title: "x".repeat(79),
      status: "open",
      why: { recorded: true, text: "y".repeat(400), from: "rationale" },
    });
    const view = (names: string[]): ReadView => ({
      relativePath: "src/h.ts",
      symbols: [],
      called: names.map((name) => ({
        name,
        relativePath: "src/q.ts",
        implements: [`REQ-${name}`],
      })),
    });
    const context = readContext({
      views: [view(["aaaaa", "bbbbb", "ccccc", "ddddd", "eeeee"])],
      summarize: long,
      stateDir: undefined,
      sessionKey: "s",
    });
    expect(context?.ids.length).toBeGreaterThan(0);
    expect(context?.ids.length).toBeLessThan(5);
    expect(context?.text.length).toBeLessThanOrEqual(MAX_EVENT_CHARS);
  });

  test("a search that qualifies too many requirements names no called rows either", () => {
    const many: IndexedSymbol[] = Array.from(
      { length: MAX_SEARCH_REQUIREMENTS + 1 },
      (_, index) =>
        symbol(`s${index}`, index + 1, index + 1, [`REQ-m${index}`]),
    );
    const context = readContext({
      views: [
        {
          relativePath: "src/m.ts",
          symbols: many,
          matches: many.map((_, index) => index + 1),
          called: [
            {
              name: "assertWithinRefundQuota",
              relativePath: "src/quota.ts",
              implements: ["REQ-quota"],
            },
          ],
        },
      ],
      summarize: summarizeCalled,
      stateDir: undefined,
      sessionKey: "s",
    });
    expect(context).toBeUndefined();
  });

  describe("settings of configuration symbols", () => {
    const CONFIG = [
      "export const orderLimits = {",
      "  maxRefundsPerDay: 5,",
      "  nested: { refundsPerDayWindow: 3, tiny: 1 },",
      "};",
      "",
    ].join("\n");
    const configFiles: Record<string, IndexedSymbol[]> = {
      "src/config/orders.ts": [symbol("orderLimits", 1, 4, ["REQ-quota"])],
    };
    const SERVICE = [
      "export function refund(user: string) {",
      "  const limit = config.orders.limits.maxRefundsPerDay;",
      "  return limit - tiny(user);",
      "}",
      "",
    ].join("\n");

    function project() {
      const root = tempDir();
      write(root, "src/config/orders.ts", CONFIG);
      write(root, "src/orders/deep/service.ts", SERVICE);
      write(root, "src/orders/deep/other.ts", "export const x = 1;\n");
      return root;
    }
    const input = (root: string, files = configFiles) => ({
      workspaceRoot: root,
      files,
      isSource: () => true,
      summarize: summarizeCalled,
      stateDir: undefined,
      sessionKey: "s",
    });
    const read = (root: string, file: string) => ({
      absolute: path.join(root, file),
      directory: false,
    });

    test("a nested file reading a setting through a property chain gets the requirement via the key and config path", () => {
      const root = project();
      const context = hookReadRows(
        [read(root, "src/orders/deep/service.ts")],
        input(root),
      );
      expect(context?.ids).toEqual(["REQ-quota"]);
      expect(context?.text).toContain("via maxRefundsPerDay (orders.ts)");
      expect(
        hookReadRows([read(root, "src/orders/deep/other.ts")], input(root)),
      ).toBeUndefined();
    });

    test("keys of a symbol with no line range come from the whole file, and nested keys count", () => {
      const root = project();
      write(
        root,
        "src/orders/deep/window.ts",
        "export const w = limits.refundsPerDayWindow;\n",
      );
      const whole = {
        "src/config/orders.ts": [
          {
            id: "SYM-c",
            title: "orderLimits",
            implements: ["REQ-quota"],
            coveredBy: [],
            executableFor: [],
          },
        ],
      };
      expect(
        hookReadRows(
          [read(root, "src/orders/deep/window.ts")],
          input(root, whole),
        )?.text,
      ).toContain("via refundsPerDayWindow (orders.ts)");
    });

    test("a key two configuration symbols define, or a key read in the configuration file itself, names nothing", () => {
      const root = project();
      const twice = {
        ...configFiles,
        "src/config/other.ts": [symbol("otherLimits", 1, 4, ["REQ-short"])],
      };
      write(
        root,
        "src/config/other.ts",
        "export const otherLimits = {\n  maxRefundsPerDay: 9,\n};\n\n\n",
      );
      expect(
        hookReadRows(
          [read(root, "src/orders/deep/service.ts")],
          input(root, twice),
        ),
      ).toBeUndefined();
      // The configuration file's own row is the in-view one, never "via".
      expect(
        hookReadRows([read(root, "src/config/orders.ts")], input(root))?.text,
      ).not.toContain("via ");
    });

    test("a long in-doubt called row and a setting-reached row both fit the event", () => {
      const root = project();
      write(
        root,
        "src/orders/deep/route.ts",
        [
          "export function route(user: string) {",
          "  assertWithinRefundQuota(user);",
          "  return config.orders.maxRefundsPerDay;",
          "}",
          "",
        ].join("\n"),
      );
      const files = {
        "src/quota.ts": [
          symbol("assertWithinRefundQuota", 1, 9, ["REQ-doubt"]),
        ],
        "src/config/orders.ts": [symbol("orderLimits", 1, 4, ["REQ-quota"])],
      };
      const summaries: Record<string, EntitySummary> = {
        "REQ-doubt": {
          id: "REQ-doubt",
          title: "Refund amounts are validated before any payout is created",
          status: "open",
          firmness: "firm",
          codeChanged: {
            anchor: "added",
            changes: [
              {
                commit: "947338e9",
                subject: "Rename the daily check to assertWithinRefundQuota",
                date: "2026-12-01T00:00:00Z",
                lines: [
                  "-  return countRefundsToday(account) < 5;",
                  `+  return countRefundsSent(account) < ${"x".repeat(200)};`,
                ],
                notes: ["NOTE-1", "NOTE-2"],
              },
            ],
          },
          why: {
            recorded: true,
            text: "A payout that skips validation moves money out of an account with no check at all, which cannot be taken back.",
            from: "rationale",
          },
        } as EntitySummary,
        "REQ-quota": summarizeCalled("REQ-quota"),
      };
      const context = hookReadRows([read(root, "src/orders/deep/route.ts")], {
        ...input(root, files),
        summarize: (id) => summaries[id] ?? summarize(id),
      });
      expect(context?.ids).toEqual(["REQ-quota", "REQ-doubt"]);
      expect(context?.text).toContain(
        "[firm, in doubt: 947338e9 changed countRefundsToday, account, countRefundsSent]",
      );
      expect(context?.text).not.toContain("changed:");
      expect(context?.text).not.toContain("NOTE-1");
      expect(context?.text).toContain("via maxRefundsPerDay (orders.ts)");
      expect(context?.text.length).toBeLessThanOrEqual(MAX_EVENT_CHARS);
    });
  });

  test("called rows are tried setting keys first, then calls, firm first inside a group, then by shared words, fewer sharing requirements, id", () => {
    const firm = (id: string): EntitySummary => ({
      id,
      title: id,
      status: "open",
      ...(id === "REQ-f" ? { firmness: "firm" as const } : {}),
    });
    const entry = (
      id: string,
      shared: number,
      setting = false,
      overlap = 0,
    ): ReturnType<typeof orderCalled>[number] => ({
      id,
      symbol: "s",
      relativePath: "p",
      firmFocus: false,
      via: "v",
      shared,
      setting,
      overlap,
    });
    expect(
      orderCalled(
        [
          entry("REQ-b", 1),
          entry("REQ-a", 3),
          entry("REQ-c", 1),
          entry("REQ-d", 1),
          entry("REQ-f", 5),
          entry("REQ-w", 4, true),
          entry("REQ-o", 4, false, 2),
          entry("REQ-g", 9, true),
        ],
        firm,
      ).map((candidate) => candidate.id),
    ).toEqual([
      "REQ-w",
      "REQ-g",
      "REQ-f",
      "REQ-o",
      "REQ-b",
      "REQ-c",
      "REQ-d",
      "REQ-a",
    ]);
  });

  describe("noise in called rows", () => {
    const CONFIG = [
      "export const billingLimits = {",
      "  maxRefundsPerDay: 5,",
      "  softDeleteRefunds: true,",
      "  refundWindowDays: 7,",
      "};",
      "",
    ].join("\n");
    const ROUTE = [
      "export async function route(user: string) {",
      "  const account = await getUser(user);",
      "  refundIdSchema.parse(user);",
      "  sendRefundEmail(account);",
      "  return config.billing.maxRefundsPerDay;",
      "}",
      "",
    ].join("\n");
    const files: Record<string, IndexedSymbol[]> = {
      "src/config/billing.ts": [
        symbol("billingLimits", 1, 5, ["REQ-cap", "REQ-soft", "REQ-window"]),
      ],
      "src/users.ts": [symbol("getUser", 1, 5, ["REQ-admin"])],
      "src/schemas.ts": [
        {
          ...symbol("refundIdSchema", 1, 2, ["REQ-schema"]),
          role: "type-shape",
        },
        symbol("paramsDto", 3, 4, ["REQ-dto"]),
      ],
      "src/mail.ts": [symbol("sendRefundEmail", 1, 5, ["REQ-mail"])],
    };
    const titles: Record<string, string> = {
      "REQ-cap": "Refunds per account are limited each day",
      "REQ-soft": "Deleted refund records are kept as soft deletes",
      "REQ-window": "A refund can be requested within 7 days",
      "REQ-admin": "The first registered user becomes an admin",
      "REQ-schema": "Identifiers are validated by a schema",
      "REQ-dto": "Parameters are typed",
      "REQ-mail": "A refund email is sent when a refund is issued",
    };
    const summarizeTitles = (id: string): EntitySummary => ({
      id,
      title: titles[id] ?? id,
      status: "open",
    });
    function project() {
      const root = tempDir();
      write(root, "src/route.ts", ROUTE);
      write(root, "src/config/billing.ts", CONFIG);
      return root;
    }
    const read = (root: string) => ({
      absolute: path.join(root, "src/route.ts"),
      directory: false,
    });
    const input = (root: string) => ({
      workspaceRoot: root,
      files,
      isSource: () => true,
      summarize: summarizeTitles,
      stateDir: undefined,
      sessionKey: "s",
    });

    test("the setting the handler reads comes first; schemas and mere references name nothing; an unrelated requirement of the key is left out", () => {
      const root = project();
      const context = hookReadRows([read(root)], input(root));
      expect(context?.ids).toEqual(["REQ-cap", "REQ-mail", "REQ-admin"]);
      expect(context?.text).toContain("via maxRefundsPerDay (billing.ts)");
      for (const left of ["REQ-schema", "REQ-dto", "REQ-soft", "REQ-window"])
        expect(context?.text).not.toContain(left);
    });

    test("a function only mentioned, not called, on the lines in view names nothing", () => {
      const root = project();
      write(root, "src/route.ts", "export const handlers = [getUser];\n");
      expect(hookReadRows([read(root)], input(root))).toBeUndefined();
    });

    test("a requirement already shown for code in view is not repeated as a called row", () => {
      const root = project();
      const own = {
        ...input(root),
        files: {
          ...files,
          "src/route.ts": [symbol("route", 1, 6, ["REQ-cap"])],
        },
      };
      const context = hookReadRows([read(root)], own);
      expect(
        context?.text.split("\n").filter((line) => line.includes("REQ-cap")),
      ).toHaveLength(1);
    });
  });

  test("a row too long for what is left is skipped and the next candidate is tried", () => {
    const summaries = (id: string): EntitySummary => ({
      id,
      title: id === "REQ-aaaaa" ? "t".repeat(79) : "short",
      status: "open",
      ...(id === "REQ-aaaaa"
        ? {
            firmness: "firm" as const,
            contradicted: { symbol: "s", sourceFile: "f", note: "n" },
          }
        : {}),
    });
    const context = readContext({
      views: [
        {
          relativePath: "src/h.ts",
          symbols: [],
          called: [
            {
              name: "aaaaa",
              relativePath: "src/q.ts",
              implements: ["REQ-aaaaa"],
            },
            {
              name: "bbbbb",
              relativePath: "src/q.ts",
              implements: ["REQ-bbbbb"],
            },
          ],
        },
      ],
      summarize: summaries,
      stateDir: undefined,
      sessionKey: "s",
    });
    expect(context?.ids).toEqual(["REQ-aaaaa", "REQ-bbbbb"]);
    expect(context?.text).toContain("[firm, contradicted]");
  });
});

describe("reasons and the row cap with called rows", () => {
  const LONG_WHY =
    "The limit bounds how much money one account can move out in a day. A later note follows that is not shown.";
  const summaries: Record<string, EntitySummary> = {
    "REQ-route-a": {
      id: "REQ-route-a",
      title:
        "A refund can be cancelled by a privileged member of the account while it is pending",
      status: "open",
      firmness: "firm",
      why: {
        recorded: true,
        text: "Cancelling is how a mistaken refund is stopped before the money leaves.",
        from: "rationale",
      },
    },
    "REQ-route-b": {
      id: "REQ-route-b",
      title:
        "A refund can be resent only when it is expired, cancelled or rejected",
      status: "open",
      firmness: "firm",
    },
    "REQ-cap": {
      id: "REQ-cap",
      title: "The default of the daily per-account refund cap",
      status: "open",
      firmness: "firm",
      why: { recorded: true, text: LONG_WHY, from: "rationale" },
    },
    "REQ-long": {
      id: "REQ-long",
      title: "Refunds per day are bounded",
      status: "open",
      why: {
        recorded: true,
        text: `${"word ".repeat(60)}end.`,
        from: "rationale",
      },
    },
  };
  const summarizeReasons = (id: string): EntitySummary =>
    summaries[id] ?? { id, title: id, status: "open" };
  const route: IndexedSymbol[] = [
    symbol("registerRoutes", 1, 20, ["REQ-route-a", "REQ-route-b"]),
  ];
  const reached = (name: string, kind: "call" | "setting") => ({
    name,
    kind,
    relativePath: "apps/server/src/modules/billing/billing.config.ts",
    implements: ["REQ-cap"],
  });

  test("two firm rows in view and a setting-reached cap make exactly three rows, the cap with its reason, within the event limit", () => {
    const context = readContext({
      views: [
        {
          relativePath: "src/route.ts",
          symbols: route,
          focus: [{ start: 1, end: 20 }],
          called: [reached("maxRefundsPerDay", "setting")],
        },
      ],
      summarize: summarizeReasons,
      stateDir: undefined,
      sessionKey: "s",
    });
    const rowLines = (context?.text ?? "")
      .split("\n")
      .filter((line) => line.startsWith("- REQ-"));
    expect(rowLines).toHaveLength(3);
    const cap = rowLines.find((line) => line.includes("REQ-cap")) as string;
    expect(cap).toContain("via maxRefundsPerDay (billing.config.ts)");
    expect(cap).toContain(
      "; why: The limit bounds how much money one account can move out in a day",
    );
    expect(cap).not.toContain("A later note");
    expect(cap).not.toContain("apps/server");
    // A row with a recorded reason ends with it; one without has none.
    expect(rowLines.find((line) => line.includes("REQ-route-a"))).toContain(
      "; why: Cancelling is how a mistaken refund is stopped",
    );
    expect(rowLines.find((line) => line.includes("REQ-route-b"))).not.toContain(
      "why:",
    );
    expect(context?.text.length).toBeLessThanOrEqual(MAX_EVENT_CHARS);
  });

  test("a reason is kept to at least 120 characters, cut on a word boundary when it has no clause, and a title near 60", () => {
    const context = readContext({
      views: [
        {
          relativePath: "src/x.ts",
          symbols: [symbol("x", 1, 9, ["REQ-long", "REQ-route-a"])],
          focus: [{ start: 2, end: 2 }],
        },
      ],
      summarize: summarizeReasons,
      stateDir: undefined,
      sessionKey: "s",
    });
    const long = (context?.text ?? "")
      .split("\n")
      .find((line) => line.includes("REQ-long")) as string;
    const why = long.slice(long.indexOf("; why: ") + 7);
    expect(why.length).toBeGreaterThanOrEqual(120);
    expect(why.length).toBeLessThanOrEqual(160);
    expect(why.endsWith("word…")).toBe(true);
    const titled = (context?.text ?? "")
      .split("\n")
      .find((line) => line.includes("REQ-route-a")) as string;
    expect(titled).toContain(
      "A refund can be cancelled by a privileged member of the",
    );
    expect(titled).not.toContain("account while it is pending");
  });

  test("a whole file takes at most five rows, called ones included, the reached ones first", () => {
    const many: IndexedSymbol[] = ["a", "b", "c"].map((name, index) =>
      symbol(name, index * 3 + 1, index * 3 + 3, [`REQ-own-${name}`]),
    );
    const context = readContext({
      views: [
        {
          relativePath: "src/route.ts",
          symbols: many,
          called: ["one", "two", "three", "four"].map((name) => ({
            name: `${name}Call`,
            kind: "call" as const,
            relativePath: "src/lib.ts",
            implements: [`REQ-call-${name}`],
          })),
        },
      ],
      summarize: summarizeReasons,
      stateDir: undefined,
      sessionKey: "s",
    });
    expect(context?.ids).toHaveLength(5);
    expect(
      context?.ids.slice(0, 4).every((id) => id.startsWith("REQ-call-")),
    ).toBe(true);
  });

  test("a whole-file read of a handler that implements two firm requirements lists the setting it reads first, with its reason", () => {
    const context = readContext({
      views: [
        {
          relativePath: "src/route.ts",
          symbols: route,
          called: [reached("maxRefundsPerDay", "setting")],
        },
      ],
      summarize: summarizeReasons,
      stateDir: undefined,
      sessionKey: "s",
    });
    expect(context?.ids).toEqual(["REQ-cap", "REQ-route-a", "REQ-route-b"]);
    expect(context?.text).toContain("; why: The limit bounds how much money");
  });

  test("a reason's purpose sentence is chosen over its backstory, else the first sentence", () => {
    expect(
      purposeSentence(
        "Last month somebody got into a customer's account and sent mail. The daily limit is there to bound how much money a single account can move out. Later notes follow.",
      ),
    ).toBe(
      "The daily limit is there to bound how much money a single account can move out",
    );
    expect(purposeSentence("First thing. Second thing.")).toBe("First thing");
    expect(purposeSentence("   ")).toBeUndefined();
    expect(purposeSentence("Needed so that totals match.")).toBe(
      "Needed so that totals match",
    );
  });

  test("a row's reason is the purpose sentence, not the backstory", () => {
    const context = readContext({
      views: [
        {
          relativePath: "src/x.ts",
          symbols: [symbol("x", 1, 9, ["REQ-purpose"])],
          focus: [{ start: 2, end: 2 }],
        },
      ],
      summarize: (id) => ({
        id,
        title: "Refunds are capped",
        status: "open",
        why: {
          recorded: true,
          text: "Last month somebody got into a customer's account and moved money out. The cap exists to bound what one account can move in a day.",
          from: "rationale",
        },
      }),
      stateDir: undefined,
      sessionKey: "s",
    });
    expect(context?.text).toContain(
      "; why: The cap exists to bound what one account can move in a day",
    );
    expect(context?.text).not.toContain("Last month");
  });

  test("a search that matches only one key of a configuration object attributes each requirement to its own key", () => {
    const root = tempDir();
    write(
      root,
      "src/config/billing.ts",
      [
        "export const billingLimits = {",
        "  maxRefundsPerDay: 5,",
        "  refundWindowDays: 7,",
        "};",
        "",
      ].join("\n"),
    );
    write(
      root,
      "src/route.ts",
      "export const window = config.billing.refundWindowDays;\n",
    );
    const titles: Record<string, string> = {
      "REQ-day": "Refunds per account are limited each day",
      "REQ-window": "A refund can be requested within 7 days",
    };
    const options = {
      workspaceRoot: root,
      files: {
        "src/config/billing.ts": [
          symbol("billingLimits", 1, 4, ["REQ-day", "REQ-window"]),
        ],
      },
      isSource: () => true,
      summarize: (id: string): EntitySummary => ({
        id,
        title: titles[id] ?? id,
        status: "open",
      }),
      stateDir: undefined,
      sessionKey: "s",
    };
    const grep = (pattern: string) => ({
      absolute: path.join(root, "src/route.ts"),
      directory: false,
      grep: {
        pattern,
        ignoreCase: false,
        fixed: false,
        basic: false,
        word: false,
      },
    });
    const searched = hookReadRows([grep("refundWindow")], options);
    expect(searched?.ids).toEqual(["REQ-window"]);
    expect(searched?.text).toContain("via refundWindowDays");
    expect(searched?.text).not.toContain("REQ-day");
    const ranged = hookReadRows(
      [
        {
          absolute: path.join(root, "src/route.ts"),
          directory: false,
          focus: [{ start: 1, end: 1 }],
        },
      ],
      options,
    );
    expect(ranged?.ids).toEqual(["REQ-window"]);
  });

  test("a row uses the purpose the summary carries when the cut reason lost it", () => {
    const context = readContext({
      views: [
        {
          relativePath: "src/x.ts",
          symbols: [symbol("x", 1, 9, ["REQ-p"])],
          focus: [{ start: 2, end: 2 }],
        },
      ],
      summarize: (id) => ({
        id,
        title: "Refunds are capped",
        status: "open",
        why: {
          recorded: true,
          text: "Last month somebody got into a customer's account and moved money out of it before anyone noticed.",
          purpose: "The cap exists to bound what one account can move in a day",
          from: "rationale",
        },
      }),
      stateDir: undefined,
      sessionKey: "s",
    });
    expect(context?.text).toContain(
      "; why: The cap exists to bound what one account can move in a day",
    );
  });

  test("each setting key is attached to the requirement it matches best, and each requirement to its own key", () => {
    const summaries2: Record<string, EntitySummary> = {
      "REQ-day": {
        id: "REQ-day",
        title: "Refunds per account are limited each day",
        status: "open",
      },
      "REQ-window": {
        id: "REQ-window",
        title: "A refund can be requested within 7 days",
        status: "open",
      },
    };
    const both = ["REQ-day", "REQ-window"];
    const context = readContext({
      views: [
        {
          relativePath: "src/route.ts",
          symbols: [],
          focus: [{ start: 1, end: 5 }],
          called: [
            {
              name: "maxRefundsPerDay",
              kind: "setting",
              relativePath: "src/config/billing.ts",
              implements: both,
            },
            {
              name: "refundWindowDays",
              kind: "setting",
              relativePath: "src/config/billing.ts",
              implements: both,
            },
          ],
        },
      ],
      summarize: (id) => summaries2[id] as EntitySummary,
      stateDir: undefined,
      sessionKey: "s",
    });
    const rowFor = (id: string) =>
      (context?.text ?? "")
        .split("\n")
        .find((line) => line.includes(id)) as string;
    expect(rowFor("REQ-day")).toContain("via maxRefundsPerDay");
    expect(rowFor("REQ-window")).toContain("via refundWindowDays");
  });

  test("a setting or call the lines in view reach is shown when the session's characters are spent, and an unseen one only once", () => {
    const stateDir = tempDir();
    const ledger = path.join(
      stateDir,
      "read-rows",
      `${createHash("sha256").update("k").digest("hex").slice(0, 32)}.jsonl`,
    );
    fs.mkdirSync(path.dirname(ledger), { recursive: true });
    fs.writeFileSync(
      ledger,
      `${JSON.stringify({ rows: 2, chars: MAX_SESSION_CHARS })}\n`,
    );
    const call = () =>
      readContext({
        views: [
          {
            relativePath: "src/route.ts",
            symbols: [],
            focus: [{ start: 1, end: 5 }],
            called: [reached("maxRefundsPerDay", "setting")],
          },
        ],
        summarize: summarizeReasons,
        stateDir,
        sessionKey: "k",
      });
    expect(call()?.ids).toEqual(["REQ-cap"]);
    expect(call()).toBeUndefined();
  });
});

describe("a doubt on a read row names the newest commit and a few changed names", () => {
  const doubted = (id: string): EntitySummary => ({
    id,
    title: "Refunds per account are limited each day",
    status: "open",
    firmness: "firm",
    codeChanged: {
      anchor: "added",
      changes: [
        {
          commit: "947338e9",
          subject: "Rename the daily check to assertWithinRefundQuota",
          date: "2026-12-01T00:00:00Z",
          notes: [],
          lines: [
            "+export function assertWithinRefundQuota(count) {",
            "+  return countRefundsSent(count) < limit;",
          ],
        },
      ],
    },
    why: {
      recorded: true,
      text: "The limit bounds how much money one account can move out in a day.",
      from: "rationale",
    },
  });

  test("a row of code in view shows the short doubt and still carries its reason", () => {
    const context = readContext({
      views: [
        {
          relativePath: "src/refunds.ts",
          symbols: [symbol("assertWithinRefundQuota", 1, 9, ["REQ-limit"])],
          focus: [{ start: 2, end: 2 }],
        },
      ],
      summarize: doubted,
      stateDir: undefined,
      sessionKey: "s",
    });
    const row = (context?.text ?? "")
      .split("\n")
      .find((line) => line.includes("REQ-limit")) as string;
    expect(row).toContain(
      "[firm, in doubt: 947338e9 changed assertWithinRefundQuota, count, countRefundsSent]",
    );
    expect(row).not.toContain("Check the code");
    expect(row).toContain("; why: The limit bounds how much money");
  });

  test("a called row shows the same short doubt", () => {
    const context = readContext({
      views: [
        {
          relativePath: "src/route.ts",
          symbols: [],
          focus: [{ start: 1, end: 3 }],
          called: [
            {
              name: "assertWithinRefundQuota",
              relativePath: "src/refunds.ts",
              implements: ["REQ-limit"],
            },
          ],
        },
      ],
      summarize: doubted,
      stateDir: undefined,
      sessionKey: "s",
    });
    expect(context?.text).toContain(
      "[firm, in doubt: 947338e9 changed assertWithinRefundQuota, count, countRefundsSent]",
    );
    expect(context?.text).toContain("; why: The limit bounds");
  });

  test("a contradicted requirement is marked contradicted on a row", () => {
    const context = readContext({
      views: [
        {
          relativePath: "src/refunds.ts",
          symbols: [symbol("assertWithinRefundQuota", 1, 9, ["REQ-limit"])],
          focus: [{ start: 2, end: 2 }],
        },
      ],
      summarize: (id) => ({
        ...doubted(id),
        contradicted: { symbol: "s", sourceFile: "f", note: "n" },
      }),
      stateDir: undefined,
      sessionKey: "s",
    });
    expect(context?.text).toContain("[firm, contradicted]");
  });
});

describe("a row's reason keeps its room", () => {
  const WHY =
    "The limit exists to bound how much money one account can move out in a day so that a single burst of refunds cannot drain the float that pays every other customer and it is checked on every refund";
  const CONDITION =
    "Counting per account across all stores was kept for now, since no account uses more than one store, and the limit is revisited when that changes";
  const STORY =
    "Last quarter a burst of refunds from one account drained the float and the bank flagged us, which is why the limit exists at all.";
  const summaries = (id: string): EntitySummary => ({
    id,
    title: `Refunds per account per day are capped for ${id}`,
    status: "open",
    firmness: "firm",
    why: { recorded: true, text: WHY, from: "rationale" },
    restsOn: [STORY, CONDITION],
  });
  const read = (ids: string[]) =>
    readContext({
      views: [
        {
          relativePath: "src/refunds.ts",
          symbols: [symbol("refund", 1, 9, ids)],
          focus: [{ start: 2, end: 2 }],
        },
      ],
      summarize: summaries,
      stateDir: undefined,
      sessionKey: "s",
    });
  const whyOf = (text: string, id: string): string => {
    const line = text.split("\n").find((l) => l.includes(`- ${id}`)) as string;
    return line.slice(line.indexOf("; why: ") + 7);
  };

  test("the third row is dropped before the first row's reason is cut", () => {
    const context = read(["REQ-1", "REQ-2", "REQ-3"]);
    expect(context?.ids).toEqual(["REQ-1", "REQ-2"]);
    expect(context?.text.length).toBeLessThanOrEqual(MAX_EVENT_CHARS);
    for (const id of ["REQ-1", "REQ-2"]) {
      const why = whyOf(context?.text ?? "", id);
      expect(why.length).toBeGreaterThanOrEqual(120);
    }
  });

  test("a row shows the condition it rests on whole, not the story", () => {
    const text = read(["REQ-1"])?.text ?? "";
    expect(read(["REQ-1", "REQ-2", "REQ-3"])?.text).toContain("kept for now");
    expect(text).toContain(JSON.stringify(CONDITION));
    expect(text).not.toContain("Last quarter");
  });

  test("the condition clause of an assumption is never clipped away, however many rows share the event", () => {
    const WORKSPACES =
      "Nobody on the team is in more than one workspace, so counting per user across all their workspaces is fine for now.";
    const LONGER = `${WORKSPACES.slice(0, -1)}, and teams that share one account would be counted once, which is why the count is per user.`;
    const run = (ids: string[], condition: string) =>
      readContext({
        views: [
          {
            relativePath: "src/exports.ts",
            symbols: [symbol("exportRows", 1, 9, ids)],
            focus: [{ start: 2, end: 2 }],
          },
        ],
        summarize: (id) => ({
          id,
          title: `Exports are counted per user and never per account or per workspace, for ${id}, which is the rule that billing relies on`,
          status: "open",
          firmness: "firm",
          why: { recorded: true, text: WHY, from: "rationale" },
          restsOn: [condition, "Billing runs nightly after the exports."],
        }),
        stateDir: undefined,
        sessionKey: "s",
      });
    for (const condition of [WORKSPACES, LONGER])
      for (const ids of [
        ["REQ-1"],
        ["REQ-1", "REQ-2"],
        ["REQ-1", "REQ-2", "REQ-3"],
      ]) {
        const text = run(ids, condition)?.text ?? "";
        for (const row of text
          .split("\n")
          .filter((l) => l.startsWith("- REQ-")))
          expect(row).toContain(JSON.stringify(condition));
      }
  });

  test("a row names what a closed predecessor rested on that it does not hold, before a longer reason", () => {
    const closed =
      "The pallets still on the dock are left untouched: only three, and they are staff test pallets.";
    const context = readContext({
      views: [
        {
          relativePath: "src/refunds.ts",
          symbols: [symbol("refund", 1, 9, ["REQ-1"])],
          focus: [{ start: 2, end: 2 }],
        },
      ],
      summarize: (id) => ({
        id,
        title: "Refunds are capped per account per day",
        status: "open",
        firmness: "firm",
        why: { recorded: true, text: WHY, from: "rationale" },
        stillRestedOn: [{ from: "REQ-old", items: [closed] }],
      }),
      stateDir: undefined,
      sessionKey: "s",
    });
    const row = (context?.text ?? "")
      .split("\n")
      .find((line) => line.startsWith("- REQ-1")) as string;
    expect(row).toContain(
      `(still rested on by REQ-old (closed): ${JSON.stringify(closed)})`,
    );
    expect(row.indexOf("still rested on")).toBeLessThan(row.indexOf("; why: "));
  });

  test("a short purpose sentence is kept whole", () => {
    const context = readContext({
      views: [
        {
          relativePath: "src/refunds.ts",
          symbols: [symbol("refund", 1, 9, ["REQ-1"])],
          focus: [{ start: 2, end: 2 }],
        },
      ],
      summarize: (id) => ({
        id,
        title: "Refunds are capped",
        status: "open",
        why: {
          recorded: true,
          text: "Keeps a burst from draining the float.",
          from: "rationale",
        },
      }),
      stateDir: undefined,
      sessionKey: "s",
    });
    expect(context?.text).toContain(
      "; why: Keeps a burst from draining the float",
    );
  });
});

describe("a firm requirement with no recorded reason asks for the person's", () => {
  const ASK = (ids: string) =>
    `No reason is recorded for ${ids}. If the person has given one, record it as why (kb_upsert or kb_record), in their words.`;
  const WHY =
    "The limit exists to bound how much money one account can move out in a day so that a single burst of refunds cannot drain the float that pays every other customer and it is checked on every refund";
  const CONDITION =
    "Counting per account across all stores was kept for now, since no account uses more than one store, and the limit is revisited when that changes";
  const read = (
    by: (id: string) => EntitySummary,
    ids: string[],
  ): ReturnType<typeof readContext> =>
    readContext({
      views: [
        {
          relativePath: "src/refunds.ts",
          symbols: [symbol("refund", 1, 9, ids)],
          focus: [{ start: 2, end: 2 }],
        },
      ],
      summarize: by,
      stateDir: undefined,
      sessionKey: "s",
    });

  test("one line after the rows names the firm requirements without a reason, before the hint", () => {
    const lines = (
      read(
        (id) => ({
          id,
          title: `Rule ${id}`,
          status: "open",
          firmness: id === "REQ-default" ? "default" : "firm",
          why:
            id === "REQ-said"
              ? { recorded: true, text: "Audit.", from: "rationale" }
              : { recorded: false },
        }),
        ["REQ-a", "REQ-said", "REQ-default"],
      )?.text ?? ""
    ).split("\n");
    expect(lines).toHaveLength(6);
    expect(lines[4]).toBe(ASK("REQ-a"));
    expect(lines[5]).toBe(HINT);
  });

  test("a reason that is unknown, recorded, or on a default requirement asks nothing", () => {
    const text = (summary: Partial<EntitySummary>) =>
      read(
        (id) => ({ id, title: "Rule", status: "open", ...summary }),
        ["REQ-a"],
      )?.text ?? "";
    expect(text({ firmness: "firm" })).not.toContain("No reason");
    expect(
      text({
        firmness: "firm",
        why: { recorded: true, text: "Audit.", from: "rationale" },
      }),
    ).not.toContain("No reason");
    expect(text({ why: { recorded: false } })).not.toContain("No reason");
  });

  test("the ask keeps its room when the rows would fill the event", () => {
    const context = read(
      (id) =>
        id === "REQ-1"
          ? {
              id,
              title: `Rule ${id} ${"y".repeat(80)}`,
              status: "open",
              firmness: "firm",
              why: { recorded: false },
            }
          : {
              id,
              title: `Refunds capped for ${id} ${"x".repeat(50)}`,
              status: "open",
              firmness: "firm",
              why: { recorded: true, text: WHY, from: "rationale" },
              restsOn: [CONDITION],
            },
      ["REQ-1", "REQ-2", "REQ-3"],
    );
    expect(context?.ids).toEqual(["REQ-2", "REQ-3", "REQ-1"]);
    expect(context?.text.split("\n").at(-1)).toBe(ASK("REQ-1"));
    expect(context?.text.length).toBeLessThanOrEqual(MAX_EVENT_CHARS);
  });

  test("a requirement of a called function or a consumer is asked about too", () => {
    const context = readContext({
      views: [
        {
          relativePath: "src/refunds.ts",
          symbols: [symbol("refund", 1, 9, ["REQ-own"])],
          focus: [{ start: 2, end: 2 }],
        },
      ],
      summarize: (id) => ({
        id,
        title: `Rule ${id}`,
        status: "open",
        firmness: "firm",
        why: { recorded: false },
      }),
      downstream: [
        {
          id: "REQ-consumer",
          symbol: "caller",
          relativePath: "src/caller.ts",
          tier: "direct",
          of: "refund",
        },
      ],
      stateDir: undefined,
      sessionKey: "s",
    });
    expect(context?.ids).toEqual(["REQ-own", "REQ-consumer"]);
    expect(context?.text).toContain(ASK("REQ-own, REQ-consumer"));
  });
});
