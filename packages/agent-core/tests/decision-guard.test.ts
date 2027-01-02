import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  codeContradictionPath,
  serializeCodeContradiction,
} from "../src/code-contradictions";
import { clearCodeChangeMemo } from "../src/code-drift";
import {
  type DecisionSession,
  RECORD_FOLLOW_UP_LINE,
  SIGNOFF_LATEST_JSON,
  captureReminder,
  claimCaptureReminder,
  claimDecisionFlag,
  claimGuardedChangeNotice,
  claimRuleCaptureTemplate,
  claimSignoffReminder,
  confirmFirmEdits,
  firmEditAfterNotice,
  firmEditNotice,
  firmRequirementsTouched,
  firmReviewInput,
  hasDecisionFlag,
  holdRuleNote,
  isDeadImplementsComment,
  isRequirementUpsert,
  markDecisionFlag,
  recordRequest,
  removesOnlyDeadImplementsComments,
  removesTrailingDeadImplementsComment,
  requestWords,
  ruleCaptureTemplate,
  rulePromptNote,
  sessionRulePhrase,
  sessionRuleReason,
  settleFirmRequirements,
  settledFirmRequirements,
  signoffReminder,
  startDecisionSession,
  statedReason,
  statedRule,
  takeRuleNote,
  unheldRuleNote,
  unlocatedSymbols,
} from "../src/decision-guard";
import {
  firmEditStatementHash,
  firmEditStatementVersion,
} from "../src/firm-edit-review";
import type { EntitySummary, IndexedSymbol } from "../src/knowledge-index";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0))
    fs.rmSync(dir, { recursive: true, force: true });
});

function session(sessionId: string | undefined = "session-a"): DecisionSession {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-guard-"));
  dirs.push(stateDir);
  return { stateDir, sessionId };
}

const noState: DecisionSession = { stateDir: undefined, sessionId: "s" };

function symbol(
  id: string,
  line: number,
  endLine: number,
  implementsIds: string[],
): IndexedSymbol {
  return {
    id,
    title: id,
    line,
    endLine,
    implements: implementsIds,
    coveredBy: [],
    executableFor: [],
  };
}

const summaries: Record<string, EntitySummary> = {
  "REQ-firm": { id: "REQ-firm", title: "Firm rule", firmness: "firm" },
  "REQ-default": { id: "REQ-default", firmness: "default" },
  "REQ-retired": {
    id: "REQ-retired",
    status: "deprecated",
    firmness: "firm",
  },
  "REQ-other-firm": { id: "REQ-other-firm", firmness: "firm" },
};
const summarize = (id: string): EntitySummary => summaries[id] ?? { id };

describe("confirmFirmEdits", () => {
  test("is on unless the operator turns it off", () => {
    expect(confirmFirmEdits({})).toBe(true);
    expect(confirmFirmEdits({ KIBI_CONFIRM_FIRM_EDITS: "1" })).toBe(true);
    for (const off of ["0", "false", " OFF ", "False"])
      expect(confirmFirmEdits({ KIBI_CONFIRM_FIRM_EDITS: off })).toBe(false);
  });
});

describe("dead implements comments", () => {
  test("only a line that is nothing but an implements comment counts", () => {
    for (const line of [
      "// implements REQ-a",
      "  # implements REQ-A-1, REQ-b_2",
      "% implements: REQ-a",
      " * implements REQ-a",
      "/* implements REQ-a */",
      "-- Implements REQ-a",
    ]) {
      expect(isDeadImplementsComment(line)).toBe(true);
    }
    for (const line of [
      "",
      "// this class implements Runnable",
      "total += 1; // implements REQ-a",
      "// implements REQ-a and more",
      "implements REQ-a",
      "// covered_by TEST-a",
    ]) {
      expect(isDeadImplementsComment(line)).toBe(false);
    }
  });

  test("each comment marker, spacing and id list form is read exactly", () => {
    for (const line of [
      "/// implements REQ-a",
      "## implements REQ-a",
      "%% implements REQ-a",
      "/** implements REQ-a */",
      "/* implements REQ-a */  ",
      "//implements REQ-a",
      "// implements : REQ-a",
      "// implements:REQ-a",
      "// implements  REQ-a",
      "// implements REQ-a , REQ-b",
      "// implements REQ-a,REQ-b",
      "// implements REQ-a, REQ-b",
    ]) {
      expect(isDeadImplementsComment(line)).toBe(true);
    }
  });

  test("a trailing comment is read with the same markers and forms", () => {
    const cut = removesTrailingDeadImplementsComment;
    for (const comment of [
      "/// implements REQ-a",
      "## implements REQ-a",
      "%% implements REQ-a",
      "/** implements REQ-a */",
      "/* implements REQ-a */  ",
      "//implements REQ-a",
      "// implements : REQ-a",
      "// implements:REQ-a",
      "// implements  REQ-a",
      "// implements REQ-ab",
      "// implements REQ-a , REQ-b",
      "// implements REQ-a,REQ-b",
      "// implements REQ-a, REQ-b",
      "// implements REQ-a, REQ-bc",
    ]) {
      expect(cut(`f(); ${comment}`, "f();")).toBe(true);
    }
    // The comment must start the cut text and end the line.
    expect(cut("f(); y // implements REQ-a", "f();")).toBe(false);
    expect(cut("f(); // implements REQ-a x", "f();")).toBe(false);
  });

  test("an edit that only deletes such comments is recognized", () => {
    const only = (input: unknown) =>
      removesOnlyDeadImplementsComments("/nonexistent", input);
    expect(
      only({
        old_string: "# implements REQ-a\ndef f():\n    # implements REQ-b\n",
        new_string: "def f():\n",
      }),
    ).toBe(true);
    expect(
      only({
        edits: [
          { oldString: "// implements REQ-a\nfn();", newString: "fn();" },
          { old_string: "x\n// implements REQ-b", new_string: "x" },
        ],
      }),
    ).toBe(true);
    // Nothing removed, code changed, code removed, or a comment added.
    expect(only({ old_string: "fn();", new_string: "fn();" })).toBe(false);
    expect(
      only({ old_string: "// implements REQ-a\nfn();", new_string: "fn2();" }),
    ).toBe(false);
    expect(
      only({ old_string: "// implements REQ-a\nfn();", new_string: "" }),
    ).toBe(false);
    expect(
      only({ old_string: "fn();", new_string: "// implements REQ-a\nfn();" }),
    ).toBe(false);
    expect(
      only({
        edits: [
          { old_string: "// implements REQ-a\nfn();", new_string: "fn();" },
          { old_string: "a", new_string: "b" },
        ],
      }),
    ).toBe(false);
    // A code line dropped, or a line added after the kept code.
    expect(only({ old_string: "a\nb", new_string: "a" })).toBe(false);
    expect(
      only({ old_string: "// implements REQ-a\nx\ny", new_string: "y" }),
    ).toBe(false);
    expect(
      only({ old_string: "// implements REQ-a\nx", new_string: "x\ny" }),
    ).toBe(false);
    // A half or malformed edit beside a good one spoils the whole call.
    const good = { old_string: "// implements REQ-b\nx", new_string: "x" };
    expect(only({ edits: [good] })).toBe(true);
    expect(only({ edits: [{ old_string: "// implements REQ-a" }, good] })).toBe(
      false,
    );
    expect(only({ edits: [{ new_string: "x" }, good] })).toBe(false);
    expect(only({ edits: [{ old_string: 5, new_string: "x" }, good] })).toBe(
      false,
    );
    // Half an edit, no edit at all, or a shell command.
    expect(only({ old_string: "// implements REQ-a" })).toBe(false);
    expect(only({})).toBe(false);
    expect(only(undefined)).toBe(false);
    expect(only({ command: "sed -i /implements/d a.py" })).toBe(false);
  });

  test("a trailing comment cut off a code line is recognized", () => {
    const cut = removesTrailingDeadImplementsComment;
    expect(cut("total += 1; // implements REQ-a", "total += 1;")).toBe(true);
    expect(cut("total += 1;// implements REQ-a", "total += 1;")).toBe(true);
    expect(cut("x = f()  # implements: REQ-a, REQ-b", "x = f()")).toBe(true);
    expect(cut("go(). % implements REQ-a", "go(). ")).toBe(true);
    expect(cut('s = "a" /* implements REQ-a */', 's = "a"')).toBe(true);
    // The code changed, the cut is no implements comment, the comment sits
    // inside a string, the marker touches the code, or no code is left.
    expect(cut("total += 1; // implements REQ-a", "total += 2;")).toBe(false);
    expect(cut("total += 1; // keep REQ-a", "total += 1;")).toBe(false);
    expect(cut('s = "a // implements REQ-a"', 's = "a')).toBe(false);
    expect(cut("s = 'a # implements REQ-a'", "s = 'a")).toBe(false);
    expect(cut("x#implements REQ-a", "x")).toBe(false);
    expect(cut("// implements REQ-a", "")).toBe(false);
    expect(cut("  // implements REQ-a", "")).toBe(false);
    // A quote the kept code leaves open makes the cut text part of a string;
    // an escaped quote does not count.
    expect(cut('s = "a // implements REQ-a', 's = "a')).toBe(false);
    expect(cut("s = `a // implements REQ-a", "s = `a")).toBe(false);
    expect(cut('s = "a\\"b"; // implements REQ-a', 's = "a\\"b";')).toBe(true);
    expect(
      removesOnlyDeadImplementsComments("/nonexistent", {
        old_string: "a();\nb(); // implements REQ-a\n// implements REQ-b\nc();",
        new_string: "a();\nb();\nc();",
      }),
    ).toBe(true);
    expect(
      removesOnlyDeadImplementsComments("/nonexistent", {
        old_string: 'b("x // implements REQ-a")',
        new_string: 'b("x',
      }),
    ).toBe(false);
  });

  test("a whole-file write is compared with the file on disk", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-guard-"));
    dirs.push(dir);
    const file = path.join(dir, "a.py");
    fs.writeFileSync(file, "# implements REQ-a\ndef f():\n    return 1\n");
    expect(
      removesOnlyDeadImplementsComments(file, {
        content: "def f():\n    return 1\n",
      }),
    ).toBe(true);
    expect(
      removesOnlyDeadImplementsComments(file, {
        content: "def f():\n    return 2\n",
      }),
    ).toBe(false);
    expect(
      removesOnlyDeadImplementsComments(path.join(dir, "missing.py"), {
        content: "x",
      }),
    ).toBe(false);
    // No content, or content that is not text, says nothing about the file.
    expect(removesOnlyDeadImplementsComments(file, {})).toBe(false);
    expect(removesOnlyDeadImplementsComments(file, { content: 5 })).toBe(false);
  });

  test("a whole-file write of a file over 2 MiB is not compared", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-guard-"));
    dirs.push(dir);
    const file = path.join(dir, "big.ts");
    const header = "// implements REQ-a\n";
    const limit = 2 * 1024 * 1024;
    const body = (size: number) => "x".repeat(size - header.length - 1);
    fs.writeFileSync(file, `${header}${body(limit)}\n`);
    expect(
      removesOnlyDeadImplementsComments(file, { content: `${body(limit)}\n` }),
    ).toBe(true);
    fs.writeFileSync(file, `${header}${body(limit + 1)}\n`);
    expect(
      removesOnlyDeadImplementsComments(file, {
        content: `${body(limit + 1)}\n`,
      }),
    ).toBe(false);
  });

  describe("apply_patch envelopes", () => {
    const base = path.join(os.tmpdir(), "kibi-guard-patch");
    const file = path.join(base, "src", "a.ts");
    const envelope = (...lines: string[]) =>
      ["*** Begin Patch", ...lines, "*** End Patch"].join("\n");
    const only = (patch: string, key = "command", at: string | null = base) =>
      removesOnlyDeadImplementsComments(
        file,
        { [key]: patch },
        at ?? undefined,
      );

    test("a section header is a whole line of its own", () => {
      // Header text inside an added line is content, not a new section.
      expect(
        only(
          envelope(
            "*** Update File: src/a.ts",
            "@@",
            "-// implements REQ-a",
            "+x *** Delete File: src/b.ts",
          ),
        ),
      ).toBe(false);
      // A path that runs past a line separator is no header.
      expect(
        only(
          envelope(
            "*** Update File: src/a.ts\u2028x",
            "@@",
            "-// implements REQ-a",
          ),
        ),
      ).toBe(false);
    });

    test("a section that only removes implements comments is recognized", () => {
      const patch = envelope(
        "*** Update File: src/a.ts",
        "@@ export function f() {",
        "-// implements REQ-a",
        " export function f() {",
        "-  // implements REQ-b, REQ-c",
        "   return 1;",
        "*** End of File",
      );
      expect(only(patch)).toBe(true);
      // Blank lines in a hunk, and whitespace around the envelope and its
      // markers and headers.
      expect(
        only(
          envelope(
            "*** Update File: src/a.ts",
            "@@",
            "-// implements REQ-a",
            "",
            " export const a = 1;",
          ),
        ),
      ).toBe(true);
      expect(
        only(
          [
            "",
            "*** Begin Patch  ",
            "  *** Update File: src/a.ts ",
            "@@",
            "-// implements REQ-a",
            "  *** End Patch",
            "",
          ].join("\n"),
        ),
      ).toBe(true);
      // Every field a host carries a patch in, and an absolute header path.
      for (const key of ["patch", "input", "patchText"]) {
        expect(only(patch, key)).toBe(true);
      }
      expect(
        only(
          envelope(
            `*** Update File: ${file}`,
            "@@",
            "-// implements REQ-a",
            " export const a = 1;",
          ),
        ),
      ).toBe(true);
    });

    test("a code line replaced by itself without its trailing comment counts", () => {
      expect(
        only(
          envelope(
            "*** Update File: src/a.ts",
            "@@",
            "-export const f = () => 1; // implements REQ-a",
            "+export const f = () => 1;",
            "-// implements REQ-b",
          ),
        ),
      ).toBe(true);
      // A replacement that also changes the code, or an added line alone.
      expect(
        only(
          envelope(
            "*** Update File: src/a.ts",
            "-export const f = () => 1; // implements REQ-a",
            "+export const f = () => 2;",
          ),
        ),
      ).toBe(false);
      expect(
        only(
          envelope(
            "*** Update File: src/a.ts",
            "-export const s = 'x // implements REQ-a';",
            "+export const s = 'x",
          ),
        ),
      ).toBe(false);
      expect(
        only(
          envelope(
            "*** Update File: src/a.ts",
            "-export const f = () => 1; // implements REQ-a",
          ),
        ),
      ).toBe(false);
      // The stripped line must be added back, not kept as context.
      expect(
        only(
          envelope(
            "*** Update File: src/a.ts",
            "-export const f = () => 1; // implements REQ-a",
            " export const f = () => 1;",
          ),
        ),
      ).toBe(false);
    });

    test("a section that also changes code, adds a line or removes nothing is not", () => {
      expect(
        only(
          envelope(
            "*** Update File: src/a.ts",
            "@@",
            "-// implements REQ-a",
            "-export const a = 1;",
            "+export const a = 2;",
          ),
        ),
      ).toBe(false);
      expect(
        only(
          envelope(
            "*** Update File: src/a.ts",
            "@@",
            "-// implements REQ-a",
            "+// implements REQ-b",
          ),
        ),
      ).toBe(false);
      expect(
        only(
          envelope("*** Update File: src/a.ts", "@@", " export const a = 1;"),
        ),
      ).toBe(false);
      // A code line deleted beside a comment.
      expect(
        only(
          envelope(
            "*** Update File: src/a.ts",
            "@@",
            "-// implements REQ-a",
            "-export const a = 1;",
          ),
        ),
      ).toBe(false);
    });

    test("adding, deleting or moving the file is not", () => {
      expect(
        only(envelope("*** Add File: src/a.ts", "+// implements REQ-a")),
      ).toBe(false);
      expect(only(envelope("*** Delete File: src/a.ts"))).toBe(false);
      expect(
        only(envelope("*** Delete File: src/a.ts", "-// implements REQ-a")),
      ).toBe(false);
      expect(
        only(
          envelope(
            "*** Update File: src/a.ts",
            "*** Move to: src/b.ts",
            "@@",
            "-// implements REQ-a",
          ),
        ),
      ).toBe(false);
    });

    test("in a multi-file patch only the section for the file counts", () => {
      const patch = envelope(
        "*** Update File: src/a.ts",
        "@@",
        "-// implements REQ-a",
        " export const a = 1;",
        "*** Update File: src/other.ts",
        "@@",
        "-export const b = 1;",
        "+export const b = 2;",
        "*** Add File: src/new.ts",
        "+export const c = 3;",
      );
      expect(only(patch)).toBe(true);
      expect(
        removesOnlyDeadImplementsComments(
          path.join(base, "src", "other.ts"),
          { command: patch },
          base,
        ),
      ).toBe(false);
      // A patch that does not name the file says nothing about it.
      expect(
        removesOnlyDeadImplementsComments(
          path.join(base, "src", "unnamed.ts"),
          { command: patch },
          base,
        ),
      ).toBe(false);
      // Without a base to resolve paths against, every section must qualify.
      expect(only(patch, "command", null)).toBe(false);
      expect(
        only(
          envelope("*** Update File: src/a.ts", "@@", "-// implements REQ-a"),
          "command",
          null,
        ),
      ).toBe(true);
    });

    test("anything that is not one well-formed envelope is not", () => {
      const section = [
        "*** Update File: src/a.ts",
        "@@",
        "-// implements REQ-a",
      ];
      expect(only(section.join("\n"))).toBe(false);
      expect(only(["*** Begin Patch", ...section].join("\n"))).toBe(false);
      expect(only(envelope("-// implements REQ-a"))).toBe(false);
      expect(only(envelope())).toBe(false);
      expect(only(envelope(...section, "garbage line"))).toBe(false);
      // Text outside the markers, or before the first file header.
      expect(only(["garbage", ...section, "*** End Patch"].join("\n"))).toBe(
        false,
      );
      expect(only(["*** Begin Patch", ...section, "garbage"].join("\n"))).toBe(
        false,
      );
      expect(only(envelope("-// implements REQ-b", ...section))).toBe(false);
      expect(only(`apply_patch <<'EOF'\n${envelope(...section)}\nEOF`)).toBe(
        false,
      );
      // A patch beside replacement fields or content is no shape a host sends.
      expect(
        removesOnlyDeadImplementsComments(
          file,
          { command: envelope(...section), content: "" },
          base,
        ),
      ).toBe(false);
      expect(
        removesOnlyDeadImplementsComments(
          file,
          {
            command: envelope(...section),
            old_string: "// implements REQ-a\n",
            new_string: "",
          },
          base,
        ),
      ).toBe(false);
    });
  });

  test("a comment-only edit touches no firm requirement", () => {
    expect(
      firmRequirementsTouched({
        symbols: [symbol("SYM-a", 1, 9, ["REQ-firm"])],
        focus: undefined,
        wholeFile: true,
        summarize,
        commentOnly: true,
      }),
    ).toEqual({ ids: [], symbol: undefined, targets: [] });
  });
});

describe("unlocatedSymbols", () => {
  const named = (title: string, line?: number, endLine?: number) => ({
    ...symbol(`SYM-${title}`, 1, 1, ["REQ-firm"]),
    title,
    line,
    endLine,
  });
  const content = [
    "// header",
    "export const MAX = 3;",
    "export function retry(n: number) {",
    "  return n < MAX;",
    "}",
    "class Box {",
    "  @dec()",
    "  open() {}",
    "}",
  ].join("\n");

  test("a symbol without coordinates is unlocated", () => {
    const loose = named("limits.json");
    expect(unlocatedSymbols([loose], undefined)).toEqual([loose]);
    expect(unlocatedSymbols([named("retry", 3, 5)], undefined)).toEqual([]);
  });

  test("coordinates that no longer name the symbol in the file are unlocated", () => {
    const fresh = [
      named("retry", 3, 5),
      named("MAX", 2, 2),
      named("Box.open", 7, 8),
      // A description, or a record spanning the whole file, is judged by
      // its range only.
      named("retry helpers suite", 4, 4),
      named("whole", 1, 9),
    ];
    expect(unlocatedSymbols(fresh, content)).toEqual([]);
    const shifted = named("retry", 1, 2);
    const past = named("MAX", 2, 12);
    const elsewhere = named("Box.open", 2, 3);
    expect(unlocatedSymbols([shifted, past, elsewhere], content)).toEqual([
      shifted,
      past,
      elsewhere,
    ]);
    // The name is looked for in the first few lines only.
    const long = `${"x\n".repeat(7)}`;
    expect(
      unlocatedSymbols([named("late", 2, 9)], `${long}late\nmore\n`),
    ).toEqual([named("late", 2, 9)]);
  });
});

describe("firmRequirementsTouched", () => {
  test("an edit of a file whose firm symbol is unlocated asks about it", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-guard-"));
    const file = path.join(dir, "calc.ts");
    fs.writeFileSync(file, "// a\n// b\nexport function retry() {}\n");
    const stale = {
      ...symbol("SYM-retry", 1, 1, ["REQ-firm"]),
      title: "retry",
    };
    const located = { ...stale, line: 3, endLine: 3 };
    const touched = (target: IndexedSymbol, absolutePath?: string) =>
      firmRequirementsTouched({
        symbols: [target],
        focus: [{ start: 2, end: 2 }],
        wholeFile: false,
        summarize,
        absolutePath,
      }).ids;
    // Line 2 is outside retry, but the coordinates are stale.
    expect(touched(stale, file)).toEqual(["REQ-firm"]);
    expect(touched(located, file)).toEqual([]);
    // Unread, only a missing line counts as unlocated.
    expect(touched(stale)).toEqual([]);
    expect(touched({ ...stale, line: undefined })).toEqual(["REQ-firm"]);
    expect(touched(stale, path.join(dir, "gone.ts"))).toEqual([]);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const symbols = [
    symbol("SYM-outer", 1, 40, ["REQ-default", "REQ-other-firm"]),
    symbol("SYM-inner", 10, 12, ["REQ-firm", "REQ-retired"]),
  ];

  test("keeps only current firm requirements of the symbols the edit lands in", () => {
    const result = firmRequirementsTouched({
      symbols,
      focus: [{ start: 11, end: 11 }],
      wholeFile: false,
      summarize,
    });
    // The innermost symbol is reported as the edit location.
    expect(result.symbol?.id).toBe("SYM-inner");
    expect(result.ids.sort()).toEqual(["REQ-firm", "REQ-other-firm"]);
  });

  test("a closed requirement a current one supersedes is not asked about", () => {
    const summaries: Record<string, EntitySummary> = {
      "REQ-old": {
        id: "REQ-old",
        firmness: "firm",
        status: "closed",
        supersededBy: "REQ-new",
      },
      "REQ-done": { id: "REQ-done", firmness: "firm", status: "closed" },
    };
    const result = firmRequirementsTouched({
      symbols: [symbol("SYM-a", 1, 9, ["REQ-old", "REQ-done"])],
      focus: undefined,
      wholeFile: true,
      summarize: (id) => summaries[id] ?? { id },
    });
    expect(result.ids).toEqual(["REQ-done"]);
  });

  test("an edit outside every symbol or with no known location touches nothing", () => {
    for (const focus of [undefined, [], [{ start: 90, end: 95 }]]) {
      const result = firmRequirementsTouched({
        symbols,
        focus,
        wholeFile: false,
        summarize,
      });
      expect(result).toEqual({ ids: [], symbol: undefined, targets: [] });
    }
  });

  test("a whole-file write covers every symbol and skips confirmed ids", () => {
    const result = firmRequirementsTouched({
      symbols,
      focus: undefined,
      wholeFile: true,
      summarize,
      confirmed: new Set(["REQ-other-firm"]),
    });
    expect(result).toEqual({
      ids: ["REQ-firm"],
      symbol: undefined,
      targets: [
        {
          requirementId: "REQ-firm",
          symbol: "SYM-inner",
          line: 10,
          endLine: 12,
        },
      ],
    });
  });

  test("targets name each touched symbol of each requirement once", () => {
    const result = firmRequirementsTouched({
      symbols: [
        ...symbols,
        symbol("SYM-inner", 30, 32, ["REQ-firm"]),
        symbol("SYM-twin", 33, 35, ["REQ-firm"]),
      ],
      focus: undefined,
      wholeFile: true,
      summarize,
    });
    expect(result.targets).toEqual([
      {
        requirementId: "REQ-other-firm",
        symbol: "SYM-outer",
        line: 1,
        endLine: 40,
      },
      { requirementId: "REQ-firm", symbol: "SYM-inner", line: 10, endLine: 12 },
      { requirementId: "REQ-firm", symbol: "SYM-twin", line: 33, endLine: 35 },
    ]);
  });

  test("a symbol without known lines is a target without a span", () => {
    const result = firmRequirementsTouched({
      symbols: [
        { ...symbol("SYM-nolines", 1, 2, ["REQ-firm"]), line: undefined },
      ],
      focus: undefined,
      wholeFile: true,
      summarize,
    });
    expect(result.targets).toEqual([
      { requirementId: "REQ-firm", symbol: "SYM-nolines" },
    ]);
  });
});

describe("firmReviewInput", () => {
  test("is undefined when no symbol needs a review", () => {
    expect(firmReviewInput("src/a.ts", [])).toBeUndefined();
  });

  test("fills every field but the verdict, the note and the statement version", () => {
    expect(
      firmReviewInput("src/a.ts", [
        { requirementId: "REQ-a", symbol: "remove" },
      ]),
    ).toBe(
      'kb_review_firm_edit input for this edit, after it is made (choose the verdict and write the note yourself; a keeps or contradicted entry carries the statementVersion of its requirement\'s statement): {"reviews":[{"requirementId":"REQ-a","sourceFile":"src/a.ts","symbol":"remove","verdict":"<keeps, changes or contradicted>","note":"<why the edit keeps or changes the rule, or what in the code contradicts it>","statementVersion":"<for keeps or contradicted: the version shown beside REQ-a\'s statement>"}]}',
    );
  });

  function requirementsRoot(statements: Record<string, string>): string {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-guard-root-"));
    dirs.push(root);
    fs.mkdirSync(path.join(root, ".kb", "requirements"), { recursive: true });
    for (const [id, statement] of Object.entries(statements))
      fs.writeFileSync(
        path.join(root, ".kb", "requirements", `${id}.md`),
        `---\nid: ${id}\nsemantic_text: ${statement}\n---\n\n${statement}\n`,
      );
    return root;
  }

  test("quotes each requirement's full statement with its version before the input", () => {
    const long = `A default value, please-change-me, stays in place and itself satisfies the rule; ${"and more words ".repeat(20).trim()}.`;
    const root = requirementsRoot({
      "REQ-a": "Only admins delete.",
      "REQ-b": long,
    });
    const text = firmReviewInput(
      "src/a.ts",
      [
        { requirementId: "REQ-a", symbol: "remove" },
        { requirementId: "REQ-a", symbol: "purge" },
        { requirementId: "REQ-b", symbol: "remove" },
        { requirementId: "REQ-missing", symbol: "remove" },
      ],
      root,
    ) as string;
    const lines = text.split("\n");
    expect(lines[0]).toBe(
      'What the firm requirements say now. "keeps" means the code after this edit does all of it, every part, not only that the edit left the rule\'s code alone:',
    );
    expect(lines[1]).toBe(
      `- REQ-a [statement version ${firmEditStatementVersion("Only admins delete.")}]: Only admins delete.`,
    );
    // The whole statement, never cut.
    expect(lines[2]).toBe(
      `- REQ-b [statement version ${firmEditStatementVersion(long)}]: ${long}`,
    );
    expect(lines[3]).toBe(
      'If the code before this edit already says otherwise, the record may be stale (a later change may have replaced it on purpose: look for a changeset, changelog entry or test that says why) or the code may have drifted, and only the person can say which: calling it "drift" is the person\'s call, never yours. "keeps" is wrong whenever the code before this edit did not already do what the statement says, even if this edit makes it agree. Do not change the code to match the record or cite the record as support: record verdict "contradicted" for that symbol, then tell the person which part the code contradicts and what says otherwise, and ask which holds. Do not stop to wait for the answer: pick the side you recommend (keep the code, or make the requested change), record it with kb_review_firm_edit verdict "assumption" (side keep_code or make_change, conflictQuestion: your question, note: your recommendation, leave rollback out: Kibi works out how to undo your work), carry on, and end your final message with the question. Prefer keeping the code when the change would undo a security or data-safety choice. If this edit makes part of it false, the verdict is "changes": add side "make_change" and conflictQuestion to record it as an assumption the person settles before the pull request.',
    );
    expect(lines[4]).toStartWith("kb_review_firm_edit input for this edit");
    expect(lines).toHaveLength(5);
  });

  test("marks a requirement already recorded as contradicted by the code", () => {
    const statement = "A default value stays in place.";
    const root = requirementsRoot({ "REQ-a": statement });
    const mark = codeContradictionPath("REQ-a", "src/a.ts", "remove") as string;
    fs.mkdirSync(path.dirname(path.join(root, mark)), { recursive: true });
    fs.writeFileSync(
      path.join(root, mark),
      serializeCodeContradiction({
        version: 1,
        requirementId: "REQ-a",
        sourceFile: "src/a.ts",
        symbol: "remove",
        note: "The config  has no\ndefault.",
        statementHash: firmEditStatementHash(statement),
        codeHash: "sha256:x",
        startLine: 1,
        endLine: 1,
        recordedAt: "2026-12-02T00:00:00.000Z",
      }),
    );
    const lines = (
      firmReviewInput(
        "src/a.ts",
        [{ requirementId: "REQ-a", symbol: "remove" }],
        root,
      ) as string
    ).split("\n");
    // The doubt leads, before what "keeps" means.
    expect(lines[0]).toStartWith(
      'First: REQ-a is in doubt (see below). Read the code as it is now and the change named there before deciding. If the code before this edit already says otherwise, the verdict is "contradicted", not "keeps", even when this edit agrees with the record',
    );
    expect(lines[1]).toStartWith('What the firm requirement says now. "keeps"');
    expect(lines[2]).toBe(
      `- REQ-a [statement version ${firmEditStatementVersion(statement)}] (in doubt: recorded as contradicted by remove in src/a.ts: The config has no default.): ${statement}`,
    );
  });

  describe("code history of a requirement that is not in doubt", () => {
    const REDIRECT_STATEMENT = "Webhook deliveries follow redirects.";
    const gitEnv = (date: string) => ({
      ...process.env,
      GIT_AUTHOR_NAME: "t",
      GIT_AUTHOR_EMAIL: "t@t",
      GIT_COMMITTER_NAME: "t",
      GIT_COMMITTER_EMAIL: "t@t",
      GIT_AUTHOR_DATE: date,
      GIT_COMMITTER_DATE: date,
    });
    function run(root: string, date: string, ...args: string[]): string {
      return execFileSync("git", args, {
        cwd: root,
        encoding: "utf8",
        env: gitEnv(date),
      });
    }
    function write(root: string, file: string, text: string): void {
      fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      fs.writeFileSync(path.join(root, file), text);
    }
    function commitAll(root: string, message: string, date: string): string {
      run(root, date, "add", "-A");
      run(root, date, "commit", "-q", "-m", message);
      return run(root, date, "rev-parse", "--short", "HEAD").trim();
    }
    /** Code is committed first, then the firm requirement linked to it. */
    function history(): { root: string; codeSha: string } {
      clearCodeChangeMemo();
      const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-guard-git-"));
      dirs.push(root);
      run(root, "2026-01-01T00:00:00Z", "init", "-q", "-b", "main");
      write(root, "src/hook.ts", "export const follow = false;\n");
      const codeSha = commitAll(
        root,
        "feat(webhooks): don't follow redirects",
        "2026-01-01T00:00:00Z",
      );
      write(
        root,
        ".kb/requirements/REQ-a.md",
        `---\nid: REQ-a\nstatus: active\nfirmness: firm\nsemantic_text: ${REDIRECT_STATEMENT}\n---\n\n${REDIRECT_STATEMENT}\n`,
      );
      write(
        root,
        ".kb/symbols.yaml",
        "symbols:\n  - id: SYM-hook\n    title: follow\n    sourceFile: src/hook.ts\n    relationships:\n      - type: implements\n        target: REQ-a\n",
      );
      write(
        root,
        ".kb/symbol-coordinates.yaml",
        "coordinates:\n  SYM-hook:\n    sourceFile: src/hook.ts\n    sourceLine: 1\n    sourceEndLine: 1\n",
      );
      commitAll(
        root,
        "chore(kb): record the webhook rule",
        "2026-02-01T00:00:00Z",
      );
      return { root, codeSha };
    }
    const lines = (root: string): string[] =>
      (
        firmReviewInput(
          "src/hook.ts",
          [{ requirementId: "REQ-a", symbol: "follow" }],
          root,
        ) as string
      ).split("\n");

    test("states when the file last changed, before the requirement was recorded", () => {
      const { root, codeSha } = history();
      const out = lines(root);
      expect(out[0]).toStartWith("What the firm requirement says now.");
      expect(out[2]).toBe(
        `  Code history: src/hook.ts last changed in ${codeSha} "feat(webhooks): don't follow redirects" (2026-01-01), before REQ-a was recorded (2026-02-01); no commit has changed the file since. So the code has not drifted from REQ-a: its current behaviour predates the record and was made by ${codeSha}. Only the person can say which holds, and the request that prompted this edit does not settle it: it was made without knowing about this conflict. Your question names ${codeSha} and what it does. Do not stop to wait for the answer: pick the side you recommend (keep the code, or make the requested change), record it with kb_review_firm_edit verdict "assumption" (side keep_code or make_change, conflictQuestion: your question, note: your recommendation, leave rollback out: Kibi works out how to undo your work), carry on, and end your final message with the question. Prefer keeping the code when the change would undo a security or data-safety choice. A holds verdict here needs conflictQuestion (your question, naming ${codeSha}) and requestQuote (their reply to it).`,
      );
      expect(out[1]).toContain("- REQ-a [statement version");
      expect(out[1]).not.toContain("in doubt");
      expect(out[2]).toContain("Your question names");
      expect(out.join("\n")).not.toContain("recorded ahead");
    });

    test("cites the commit that introduced the behaviour and names a later formatting commit as the last touch", () => {
      clearCodeChangeMemo();
      const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-guard-fmt-"));
      dirs.push(root);
      run(root, "2026-01-01T00:00:00Z", "init", "-q", "-b", "main");
      write(root, "src/hook.ts", "export const follow = false;\n");
      const codeSha = commitAll(
        root,
        "feat(webhooks): don't follow redirects",
        "2026-01-01T00:00:00Z",
      );
      write(root, "src/hook.ts", "export const follow = false\n");
      const fmtSha = commitAll(root, "style: format", "2026-01-15T00:00:00Z");
      write(
        root,
        ".kb/requirements/REQ-a.md",
        `---\nid: REQ-a\nstatus: active\nfirmness: firm\nsemantic_text: ${REDIRECT_STATEMENT}\n---\n\n${REDIRECT_STATEMENT}\n`,
      );
      commitAll(root, "chore(kb): record the rule", "2026-02-01T00:00:00Z");
      expect(lines(root)[2]).toContain(
        `last changed in ${codeSha} "feat(webhooks): don't follow redirects" (2026-01-01) (last touched by ${fmtSha} "style: format", formatting or another change), before REQ-a was recorded`,
      );
    });

    test("cites the commit that touched the edited lines, not the file's latest commit", () => {
      clearCodeChangeMemo();
      const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-guard-span-"));
      dirs.push(root);
      run(root, "2026-01-01T00:00:00Z", "init", "-q", "-b", "main");
      write(
        root,
        "src/hook.ts",
        "export function a() {\n  return 1;\n}\nexport function b() {\n  return 2;\n}\n",
      );
      const spanSha = commitAll(
        root,
        "feat(webhooks): don't follow redirects",
        "2026-01-01T00:00:00Z",
      );
      write(
        root,
        "src/hook.ts",
        "export function a() {\n  return 1;\n}\nexport function b() {\n  return 3;\n}\n",
      );
      const laterSha = commitAll(
        root,
        "refactor: tidy b",
        "2026-01-15T00:00:00Z",
      );
      write(
        root,
        ".kb/requirements/REQ-a.md",
        `---\nid: REQ-a\nstatus: active\nfirmness: firm\nsemantic_text: ${REDIRECT_STATEMENT}\n---\n\n${REDIRECT_STATEMENT}\n`,
      );
      commitAll(root, "chore(kb): record the rule", "2026-02-01T00:00:00Z");
      clearCodeChangeMemo();
      const text = (span: { line?: number; endLine?: number }): string =>
        firmReviewInput(
          "src/hook.ts",
          [{ requirementId: "REQ-a", symbol: "a", ...span }],
          root,
        ) as string;
      const onSpan = text({ line: 1, endLine: 3 });
      expect(onSpan).toContain(
        `src/hook.ts (the edited lines) last changed in ${spanSha} "feat(webhooks): don't follow redirects" (2026-01-01)`,
      );
      expect(onSpan).not.toContain(laterSha);
      // A span git cannot follow, or none, falls back to the file's last commit.
      for (const span of [{ line: 40, endLine: 50 }, {}]) {
        const fallback = text(span);
        expect(fallback).toContain(
          `src/hook.ts last changed in ${laterSha} "refactor: tidy b" (2026-01-15)`,
        );
        expect(fallback).not.toContain("(the edited lines)");
      }
    });

    test("keeps the in-doubt lead and omits the history when the code changed after the record", () => {
      const { root } = history();
      write(root, "src/hook.ts", "export const follow = true;\n");
      commitAll(
        root,
        "fix(webhooks): follow redirects again",
        "2026-03-01T00:00:00Z",
      );
      clearCodeChangeMemo();
      const out = lines(root);
      expect(out[0]).toStartWith("First: REQ-a is in doubt");
      expect(out.join("\n")).toContain("(in doubt: its code changed");
      expect(out.join("\n")).not.toContain("Code history:");
    });

    test("omits the history for a file with no commits", () => {
      const { root } = history();
      const out = firmReviewInput(
        "src/untracked.ts",
        [{ requirementId: "REQ-a", symbol: "follow" }],
        root,
      ) as string;
      expect(out).not.toContain("Code history:");
    });

    test("omits the history without Git and does not throw", () => {
      const root = requirementsRoot({ "REQ-a": REDIRECT_STATEMENT });
      clearCodeChangeMemo();
      let out = "";
      expect(() => {
        out = firmReviewInput(
          "src/hook.ts",
          [{ requirementId: "REQ-a", symbol: "follow" }],
          root,
        ) as string;
      }).not.toThrow();
      expect(out).toContain("- REQ-a [statement version");
      expect(out).not.toContain("Code history:");
    });
  });

  test("names one requirement in the singular and skips statements it cannot read", () => {
    const root = requirementsRoot({ "REQ-a": "Only admins delete." });
    expect(
      (
        firmReviewInput(
          "src/a.ts",
          [{ requirementId: "REQ-a", symbol: "remove" }],
          root,
        ) as string
      ).split("\n")[0],
    ).toStartWith('What the firm requirement says now. "keeps"');
    const unread = firmReviewInput(
      "src/a.ts",
      [{ requirementId: "REQ-missing", symbol: "remove" }],
      root,
    ) as string;
    expect(unread).toStartWith("kb_review_firm_edit input for this edit");
  });

  test("quotes at most four statements", () => {
    const ids = ["REQ-a", "REQ-b", "REQ-c", "REQ-d", "REQ-e"];
    const root = requirementsRoot(
      Object.fromEntries(ids.map((id) => [id, `Rule ${id}.`])),
    );
    const text = firmReviewInput(
      "src/a.ts",
      ids.map((id) => ({ requirementId: id, symbol: "remove" })),
      root,
    ) as string;
    expect(text).toContain("Rule REQ-d.");
    expect(text).not.toContain("Rule REQ-e.");
  });

  test("spells out exactly four entries without a count", () => {
    const targets = ["a", "b", "c", "d"].map((name) => ({
      requirementId: "REQ-a",
      symbol: name,
    }));
    const text = firmReviewInput("src/a.ts", targets) as string;
    expect(text).not.toContain("more symbols");
    const input = JSON.parse(text.slice(text.indexOf("{")));
    expect(
      input.reviews.map((review: { symbol: string }) => review.symbol),
    ).toEqual(["a", "b", "c", "d"]);
  });

  test("spells out four entries and counts the rest", () => {
    const targets = ["a", "b", "c", "d", "e", "f"].map((name) => ({
      requirementId: "REQ-a",
      symbol: name,
    }));
    const text = firmReviewInput("src/a.ts", targets) as string;
    expect(text).toContain("(+2 more symbols: add an entry for each): ");
    const input = JSON.parse(text.slice(text.indexOf("{")));
    expect(
      input.reviews.map((review: { symbol: string }) => review.symbol),
    ).toEqual(["a", "b", "c", "d"]);
  });
});

describe("firm edit texts", () => {
  const firm: EntitySummary = { id: "REQ-a", title: "Only admins delete" };
  const untitled: EntitySummary = { id: "REQ-b" };
  const third: EntitySummary = { id: "REQ-c", title: "Third" };

  test("notice asks for the reason a firm requirement lacks, only when none is recorded", () => {
    const unrecorded = { ...firm, why: { recorded: false } as const };
    const recorded = {
      ...third,
      why: { recorded: true, text: "Audit.", from: "rationale" } as const,
    };
    const notice = firmEditNotice("src/a.ts", [unrecorded, recorded]);
    expect(notice).toEndWith(
      "\nNo reason is recorded for REQ-a. If the person has given one, record it as why (kb_upsert or kb_record), in their words.",
    );
    expect(notice).not.toContain("REQ-a, ");
    expect(firmEditNotice("src/a.ts", [recorded])).not.toContain(
      "No reason is recorded",
    );
    expect(firmEditNotice("src/a.ts", [firm])).not.toContain(
      "No reason is recorded",
    );
  });

  test("notice for hosts that cannot ask tells the agent to record an assumption", () => {
    expect(firmEditNotice("src/a.ts", [firm])).toBe(
      [
        "Kibi: this edit changes src/a.ts, which implements a firm requirement, a rule the person set: REQ-a: Only admins delete.",
        'Unless the edit keeps the rule, make the change you recommend and record it as an assumption (kb_review_firm_edit): the person settles it before the pull request, and it is rolled back if they decline. Change the requirement with kb_upsert in this change only when they say so. After the edit, record your verdict for each edited symbol with kb_review_firm_edit ("keeps" or "changes"; CLI: kibi review-firm-edit). kibi check --staged blocks the commit until each has a current keeps receipt, unless an open assumption covers that requirement and symbol. A receipt is your own judgment: record it without asking the person to approve it.',
      ].join("\n"),
    );
    const held = firmEditNotice("src/a.ts", [firm, untitled], "INPUT", true);
    expect(held).toStartWith(
      "Kibi: this edit changes src/a.ts, which implements firm requirements",
    );
    expect(held).toContain("This edit was held and has not been applied.");
    expect(held).toContain("kb_review_firm_edit");
    expect(firmEditNotice("src/a.ts", [firm], undefined, true)).toContain(
      "Make the same edit again and it goes through.",
    );
    expect(firmEditNotice("src/a.ts", [firm])).not.toContain("held");
    expect(firmEditNotice("src/a.ts", [firm], "INPUT")).toEndWith(
      "approve it.\nINPUT",
    );
    const many = firmEditNotice("src/a.ts", [firm, untitled, third]);
    expect(many).toContain(
      "implements firm requirements, a rule the person set: REQ-a: Only admins delete; REQ-b (+1 more).",
    );
    expect(many).toContain("Unless the edit keeps the rule");
  });
});

describe("statedRule and notes", () => {
  test("rules about errors, quoted policies and rules after a bug report are found", () => {
    for (const rule of [
      "Error messages must never include the stack trace.",
      "Error responses must use RFC 7807 from now on.",
      "ValidationError must always carry the field name.",
      "Exception: admins must still be able to export.",
      "At login (and signup) users must accept the terms.",
      "Deploys are frozen and I must approve each release.",
      "Our policy is 'API keys must never be logged', apply it here.",
    ])
      expect(statedRule(rule)).toBe("must");
    expect(
      statedRule(
        "Fix the bug where guests can post; from now on only admins are allowed.",
      ),
    ).toBe("from now on");
    expect(
      statedRule(
        "The error that users see is ugly, and going forward all errors must be localized.",
      ),
    ).toBe("going forward");
    // Pasted output, a named phrase, the speaker's own situation and a bug
    // report's own clause stay silent.
    for (const silent of [
      "TypeError: x must be a string",
      "Error: value must be positive",
      "java.lang.IllegalStateException: id must not be null",
      "WARNING [db] pool size must be raised",
      "    at run (src/a.ts:3:7) must",
      "I have to leave soon, fix the build.",
      "Fix the bug where users have to click twice.",
      "The flag 'is required' is shown twice.",
    ])
      expect(statedRule(silent)).toBeUndefined();
  });

  test("finds the phrase that makes a request read as a rule", () => {
    expect(statedRule("From now on, only admins may delete")).toBe(
      "from now on",
    );
    expect(statedRule("Users mustn't see drafts")).toBe("mustn't");
    expect(statedRule("A title is required here")).toBe("is required");
    expect(statedRule("Please rename the helper")).toBeUndefined();
  });

  test("leaves bug reports, pasted errors, hindsight and named phrases alone", () => {
    for (const prompt of [
      "Fix the bug where users have to click twice to submit the form",
      "There is an issue when a title is required twice",
      "I have to leave soon, just rename foo to bar",
      "Here is the error:\n    Error: value is required\nplease fix",
      "TypeError: x is required\n    at run (src/a.ts:1:1)",
      "warning: field is required\nplease look",
      "We should never have shipped this. Revert commit abc.",
      "Refactor utils.ts. It should always have been a class.",
      "Run the tests and tell me which ones are required to pass CI",
      "Check whether tokens are required here",
      "What does 'is not allowed' mean in this error message: `operation is not allowed`",
    ]) {
      expect([prompt, statedRule(prompt)]).toEqual([prompt, undefined]);
    }
  });

  test("still finds a rule after such a frame or in other clauses", () => {
    for (const [prompt, phrase] of [
      ["Users have to verify their email before login.", "have to"],
      ["Add a check which must run before deploy.", "must"],
      ["Here's how it should work: tokens must expire after an hour.", "must"],
      ['The PM said "tokens must expire after an hour".', "must"],
      ["We should never log keys.", "should never"],
      ["Fix the crash; from now on uploads must be under 10MB.", "from now on"],
      ["Fix the bug where it crashes. Uploads must be under 10MB.", "must"],
    ] as const) {
      expect([prompt, statedRule(prompt)]).toEqual([prompt, phrase]);
    }
  });

  test("reads never and always as a rule only when they instruct", () => {
    expect(statedRule("Never log keys.")).toBe("never");
    expect(statedRule("Always require 2FA")).toBe("always");
    expect(statedRule("Add an expiry, and never log keys")).toBe("never");
    expect(statedRule("Make sure we never log keys")).toBe("never");
    expect(statedRule("Ensure the job always retries")).toBe("always");
    expect(statedRule("Please always ask first")).toBe("always");
    expect(statedRule("Can you make sure we never log tokens?")).toBe("never");
    // A description of today's behavior states a fact, not a rule.
    expect(
      statedRule("API keys currently never expire. Add a 90-day expiry."),
    ).toBeUndefined();
    expect(statedRule("The job always retries twice.")).toBeUndefined();
    expect(statedRule("Users never see drafts")).toBeUndefined();
  });

  test("reads rules written as lists, with emphasis or after asking phrases", () => {
    expect(statedRule("- Never log API keys")).toBe("never");
    expect(statedRule("* Always require 2FA for admins")).toBe("always");
    expect(statedRule("+ never log keys")).toBe("never");
    expect(statedRule("1. Never log keys")).toBe("never");
    expect(statedRule("2) always hash")).toBe("always");
    expect(statedRule("## Never log keys")).toBe("never");
    expect(statedRule("**Never** log API keys.")).toBe("never");
    expect(statedRule("_Always_ hash passwords")).toBe("always");
    expect(
      statedRule(
        "Rules:\n- never store passwords in plain text\n- always hash with argon2",
      ),
    ).toBe("never");
    expect(statedRule("Also never log keys")).toBe("never");
    expect(statedRule("Let's always require a review")).toBe("always");
    expect(statedRule("Let us never skip review")).toBe("never");
    expect(statedRule("We never want to log API keys.")).toBe("never");
    expect(statedRule("You always need to sign commits")).toBe("always");
    expect(statedRule("Remember to always validate the input")).toBe("always");
    expect(statedRule("You need to always check the tenant id")).toBe("always");
    expect(statedRule("Be sure to never skip it")).toBe("never");
    expect(statedRule("Users may never see other tenants' data.")).toBe(
      "never",
    );
    expect(statedRule("Guests can never delete")).toBe("never");
    expect(statedRule("Always have a backup")).toBe("always");
    expect(statedRule("Never pass secrets in URLs")).toBe("never");
    // A describing clause does not hide a later instructing one.
    expect(statedRule("It always crashes, so never deploy on Friday")).toBe(
      "never",
    );
  });

  test("does not read descriptions or idioms as rules", () => {
    expect(
      statedRule(
        "Tokens currently never expire, and always have been stored in redis.",
      ),
    ).toBeUndefined();
    expect(
      statedRule("The cache is, as far as I can tell, never invalidated."),
    ).toBeUndefined();
    expect(statedRule("It never works (always crashes)")).toBeUndefined();
    expect(statedRule("e.g. never-ending loops happen here")).toBeUndefined();
    expect(statedRule("Never-ending loops")).toBeUndefined();
    expect(statedRule("Users may never-ever")).toBeUndefined();
    expect(
      statedRule("Never mind, ignore my last message and just fix the typo."),
    ).toBeUndefined();
    expect(statedRule("Thanks. Always a pleasure!")).toBeUndefined();
    expect(statedRule("Fine, always the same")).toBeUndefined();
    expect(statedRule("and never an error")).toBeUndefined();
    expect(statedRule("but always was slow")).toBeUndefined();
    expect(statedRule("so never were they")).toBeUndefined();
    expect(statedRule("then always is fine")).toBeUndefined();
    expect(statedRule("but never are they")).toBeUndefined();
    expect(statedRule("(always am late)")).toBeUndefined();
    expect(statedRule("; never did it")).toBeUndefined();
    expect(statedRule(": always does it")).toBeUndefined();
    expect(statedRule(", never has it")).toBeUndefined();
    expect(statedRule(", never had it")).toBeUndefined();
    expect(statedRule(", always been so")).toBeUndefined();
    expect(statedRule("We never wanted to")).toBeUndefined();
  });

  test("ignores fenced, indented and quoted text and questions asking to be told", () => {
    expect(statedRule("~~~\nmust never\n~~~\nfix the typo")).toBeUndefined();
    expect(statedRule("~~~\nmust never")).toBeUndefined();
    expect(
      statedRule("    assert x, 'must be set'\nfix the typo"),
    ).toBeUndefined();
    expect(statedRule("Fix it:\n\n\tmust()\n")).toBeUndefined();
    expect(
      statedRule("Fix it:\n\n    a()\n    must()\nthen go"),
    ).toBeUndefined();
    // An indented line that continues a paragraph is not code.
    expect(statedRule("Fix it\n    and never log keys")).toBe("never");
    expect(
      statedRule("> you must never log keys\nwhat did the reviewer mean"),
    ).toBeUndefined();
    expect(statedRule("  > never log keys")).toBeUndefined();
    expect(
      statedRule("Could you tell me why this must be so?"),
    ).toBeUndefined();
    expect(statedRule("Can you explain why it must retry?")).toBeUndefined();
    expect(statedRule("Please would you show why it must?")).toBeUndefined();
    expect(statedRule("Can you make sure it must retry?")).toBe("must");
  });

  test("ignores questions and code", () => {
    expect(statedRule("Should we always lint?")).toBeUndefined();
    expect(statedRule("Does it always fail?")).toBeUndefined();
    expect(statedRule("Why must it retry?")).toBeUndefined();
    expect(statedRule("Run `must-gather` and fix it")).toBeUndefined();
    expect(statedRule("Fix this:\n```\nnever();\n```")).toBeUndefined();
    // The rule in a later sentence still counts.
    expect(statedRule("Does it retry? It must not retry.")).toBe("must not");
    // Clause starts and request phrasing, spacing included.
    expect(statedRule("Add expiry;never log keys")).toBe("never");
    expect(statedRule("Add an expiry, never log keys")).toBe("never");
    expect(statedRule("Ensure  that the old keys never leak")).toBe("never");
    expect(statedRule("Ensure  the keys never leak")).toBe("never");
    expect(statedRule("Ensure the keys  never leak")).toBe("never");
    expect(statedRule("Add expiry and  never log keys")).toBe("never");
    expect(
      statedRule("Ensure that the old stale keys never leak"),
    ).toBeUndefined();
    expect(
      statedRule("Honestly, could we make sure keys never leak?"),
    ).toBeUndefined();
    expect(statedRule("Please  can you make sure we never log tokens?")).toBe(
      "never",
    );
    expect(statedRule("Can  you make sure we never log tokens?")).toBe("never");
    // Sentences split at a stop with a space after it and at a line break.
    expect(statedRule("Do it. Never log keys.")).toBe("never");
    expect(statedRule("Do it.Never log keys")).toBeUndefined();
    expect(statedRule("Rename it\n never log keys")).toBe("never");
    // Code is replaced by a space and an unclosed fence runs to the end.
    expect(statedRule("Do it.`x`Never log keys")).toBe("never");
    expect(statedRule("Fix this:\n```\nnever();")).toBeUndefined();
  });

  test("prompt note quotes the phrase and capture reminder mentions the rule", () => {
    expect(rulePromptNote("never")).toBe(
      [
        'Kibi: this request reads as a rule or decision (it says "never").',
        "A rule the person states is project knowledge: kb_search shows whether a recorded requirement already says something about it (changing a firm one is a question for the person first), and a new rule is recorded with kb_record (the statement, the person's reason, saidBy user and the code that enforces it; a changed one with kb_upsert) as part of this change, not after it.",
      ].join("\n"),
    );
    expect(captureReminder("never")).toBe(
      [
        'Kibi: the person\'s request said "never", this session changed source files, and nothing was recorded in the knowledge base.',
        'Record the rule behind "never" with kb_record (statement, why, who said it and the code that implements it) before the work is reported done, or say in the final report why "never" is not a rule. kb_record returns every step left before kb_check passes (nextActions) and every approval only the person can give (approvalsNeeded) at once: do the steps in this change, and put all the approvals to the person in one question, not one per check result.',
      ].join("\n"),
    );
    expect(captureReminder("never")).not.toContain("when there was none");
    expect(captureReminder(undefined)).toBe(
      [
        "Kibi: this session changed source files and recorded nothing in the knowledge base.",
        "A decision the person stated or this change made (a rule, a limit, a default, who may do what) is recorded with kb_record (statement, why, who said it and the code that implements it) before the work is reported done; when there was none, the final report says so in one line. kb_record returns every step left before kb_check passes (nextActions) and every approval only the person can give (approvalsNeeded) at once: do the steps in this change, and put all the approvals to the person in one question, not one per check result.",
      ].join("\n"),
    );
  });

  test("the capture template quotes the phrase and is one kb_record input", () => {
    const [intro, payload, ...rest] = ruleCaptureTemplate("must").split("\n");
    expect(rest).toEqual([
      "kb_record returns every step left before kb_check passes (nextActions) and every approval only the person can give (approvalsNeeded) at once: do the steps in this change, and put all the approvals to the person in one question, not one per check result.",
      "Facts, decisions and other modeling go through kb_upsert.",
    ]);
    expect(intro).toBe(
      'Kibi: the request said "must" and this session now changes source files. Record that rule in this change with one kb_record call (without MCP: kibi record --input -); fill in this template:',
    );
    expect(JSON.parse(payload as string)).toEqual({
      statement: "<the rule as one shall or must sentence>",
      why: "<why the person wants it, in their words; 'Reason not stated' if they gave none>",
      saidBy: "user",
      quote: "<the person's words, quoted>",
      code: [
        { file: "<file you changed>", symbol: "<function that enforces it>" },
      ],
    });
  });

  test("a stated reason is asked for in why by the note and the template", () => {
    const ask =
      'The request gives its reason ("because longer ones get skipped"): put that reason in the why field, in the person\'s words.';
    expect(rulePromptNote("must", "because longer ones get skipped")).toBe(
      `${rulePromptNote("must")}\n${ask}`,
    );
    const [, payload, line, followUp, last] = ruleCaptureTemplate(
      "must",
      "because longer ones get skipped",
    ).split("\n");
    expect(JSON.parse(payload as string).why).toBe(
      "<the person's reason, in their words>",
    );
    expect(line).toBe(ask);
    expect(followUp).toBe(RECORD_FOLLOW_UP_LINE);
    expect(last).toBe(
      "Facts, decisions and other modeling go through kb_upsert.",
    );
  });
});

describe("statedReason", () => {
  test("reads a because or so that clause in or right after the rule sentence", () => {
    expect(
      statedReason(
        "Snippets must never show more than seven lines, because longer ones get skipped.",
      ),
    ).toBe("because longer ones get skipped");
    expect(
      statedReason("Uploads must stay under 10 MB so that the proxy keeps up!"),
    ).toBe("so that the proxy keeps up");
    expect(
      statedReason("From now on, sign every release. Because audits need it."),
    ).toBe("Because audits need it");
    // A question keeps its mark; only a closing . or ! is dropped.
    expect(
      statedReason(
        "Can you make sure we never log tokens, because why risk it?",
      ),
    ).toBe("because why risk it?");
    // The reason must be near the rule: two sentences on is another topic.
    expect(
      statedReason(
        "Uploads must stay small. Thanks. It broke because of load.",
      ),
    ).toBeUndefined();
    // Before the rule sentence, a reason is about something else.
    expect(
      statedReason("It broke because of load. Uploads must stay small."),
    ).toBeUndefined();
    expect(statedReason("Please fix this because it broke")).toBeUndefined();
    expect(statedReason("Uploads must stay small")).toBeUndefined();
    expect(statedReason("Ensure the job always retries because")).toBe(
      "because",
    );
    // "becausewe" is no marker word.
    expect(statedReason("Keys must rotate becausewe say so")).toBeUndefined();
  });

  test("cuts a long reason to 200 characters", () => {
    const reason = statedReason(
      `Keys must rotate because ${"x".repeat(300)} end.`,
    ) as string;
    expect(reason).toHaveLength(200);
    expect(reason.startsWith("because xxx")).toBe(true);
    expect(reason.endsWith("x…")).toBe(true);
    expect(statedReason(`Keys must rotate because ${"y".repeat(191)}`)).toBe(
      `because ${"y".repeat(191)}`,
    );
    // Exactly 200 characters is kept whole.
    expect(statedReason(`Keys must rotate because ${"y".repeat(192)}`)).toBe(
      `because ${"y".repeat(192)}`,
    );
    // A cut that lands after a space drops the space before the ellipsis.
    expect(
      statedReason(
        `Keys must rotate because ${"x".repeat(190)} ${"z".repeat(50)}`,
      ),
    ).toBe(`because ${"x".repeat(190)}…`);
  });

  test("drops only the closing marks of the reason", () => {
    expect(statedReason("Keys must rotate because v1.2 leaks them!!")).toBe(
      "because v1.2 leaks them",
    );
    expect(statedReason(undefined)).toBeUndefined();
  });
});

describe("session markers", () => {
  test("flags are scoped to the session id", () => {
    const a = session("one");
    const b: DecisionSession = { stateDir: a.stateDir, sessionId: "two" };
    expect(hasDecisionFlag(a, "source-edited")).toBe(false);
    markDecisionFlag(a, "source-edited");
    expect(hasDecisionFlag(a, "source-edited")).toBe(true);
    expect(hasDecisionFlag(b, "source-edited")).toBe(false);
  });

  test("a blank session id shares the unattributed bucket", () => {
    const a = session("  ");
    const b: DecisionSession = { stateDir: a.stateDir, sessionId: undefined };
    markDecisionFlag(a, "kb-recorded");
    expect(hasDecisionFlag(b, "kb-recorded")).toBe(true);
  });

  test("claiming succeeds once and never without a state directory", () => {
    const s = session();
    expect(claimDecisionFlag(s, "capture-asked")).toBe(true);
    expect(claimDecisionFlag(s, "capture-asked")).toBe(false);
    expect(claimDecisionFlag(noState, "capture-asked")).toBe(false);
    expect(
      claimGuardedChangeNotice(s, {
        kind: "level",
        path: "package.json",
        from: "test",
        to: "remember",
      }),
    ).toBe(true);
    expect(
      claimGuardedChangeNotice(s, {
        kind: "level",
        path: "package.json",
        from: "test",
        to: "remember",
      }),
    ).toBe(false);
    expect(
      claimGuardedChangeNotice(s, {
        kind: "evidence",
        requirementId: "REQ-a",
        from: "tested",
        to: "asserted",
      }),
    ).toBe(true);
    expect(
      claimGuardedChangeNotice(noState, {
        kind: "evidence",
        requirementId: "REQ-a",
        from: "tested",
        to: "asserted",
      }),
    ).toBe(false);
    markDecisionFlag(noState, "source-edited");
    expect(hasDecisionFlag(noState, "source-edited")).toBe(false);
  });

  test("capture reminder needs a source edit, no KB write, and is asked once", () => {
    const idle = session();
    expect(claimCaptureReminder(idle)).toBe(false);

    const recorded = session();
    markDecisionFlag(recorded, "source-edited");
    markDecisionFlag(recorded, "kb-recorded");
    expect(claimCaptureReminder(recorded)).toBe(false);

    const unrecorded = session();
    markDecisionFlag(unrecorded, "source-edited");
    expect(claimCaptureReminder(unrecorded)).toBe(true);
    expect(claimCaptureReminder(unrecorded)).toBe(false);
  });

  test("a requirement write is a kb_upsert of type req that is not a dry run", () => {
    expect(isRequirementUpsert({ type: "req", id: "REQ-a" })).toBe(true);
    expect(
      isRequirementUpsert({ arguments: { type: "req", id: "REQ-a" } }),
    ).toBe(true);
    expect(isRequirementUpsert({ type: "req", dryRun: true })).toBe(false);
    expect(isRequirementUpsert({ type: "symbol" })).toBe(false);
    // kb_record's code is kb_upsert's implementedBy.
    const link = [{ file: "src/a.ts", symbol: "f" }];
    expect(isRequirementUpsert({ type: "req", id: "REQ-a", code: link })).toBe(
      false,
    );
    expect(isRequirementUpsert({ type: "req", id: "REQ-a", code: [] })).toBe(
      true,
    );
    expect(isRequirementUpsert(undefined)).toBe(false);
    // A kb_record input always writes a requirement, unless a dry run.
    const recorded = { statement: "Keys rotate.", saidBy: "user" };
    expect(isRequirementUpsert(recorded)).toBe(true);
    expect(isRequirementUpsert({ arguments: recorded })).toBe(true);
    expect(isRequirementUpsert({ ...recorded, dryRun: true })).toBe(false);
    expect(isRequirementUpsert({ statement: "Keys rotate." })).toBe(false);
    expect(isRequirementUpsert({ saidBy: "user" })).toBe(false);
    expect(isRequirementUpsert({ statement: 1, saidBy: "user" })).toBe(false);
    // semantic_text is kb_record's statement under kb_upsert's name.
    expect(
      isRequirementUpsert({ semantic_text: "Keys rotate.", saidBy: "user" }),
    ).toBe(true);
    // A from names a replacement, which needs its to and a statement.
    expect(isRequirementUpsert({ ...recorded, from: "REQ-a" })).toBe(false);
    expect(
      isRequirementUpsert({
        from: "REQ-a",
        to: "REQ-b",
        approvedPlanHash: "b".repeat(64),
      }),
    ).toBe(false);
  });

  test("an applied supersede is a requirement write, a plan or dry run is not", () => {
    const hash = "b".repeat(64);
    const supersede = {
      from: "REQ-a",
      to: "REQ-b",
      statement: "Keys rotate daily.",
      why: "The person asked for daily rotation after the incident review.",
    };
    expect(isRequirementUpsert({ ...supersede, approvedPlanHash: hash })).toBe(
      true,
    );
    expect(
      isRequirementUpsert({
        arguments: { ...supersede, approvedPlanHash: hash },
      }),
    ).toBe(true);
    expect(isRequirementUpsert(supersede)).toBe(false);
    expect(
      isRequirementUpsert({
        ...supersede,
        approvedPlanHash: hash,
        dryRun: true,
      }),
    ).toBe(false);
    expect(isRequirementUpsert({ from: "REQ-a", approvedPlanHash: hash })).toBe(
      false,
    );
    // Without a from there is no replacement to apply.
    const { from: _, ...unnamed } = supersede;
    expect(isRequirementUpsert({ ...unnamed, approvedPlanHash: hash })).toBe(
      false,
    );
    // Through the CLI: a file or piped input counts, inline JSON counts only
    // with its plan hash, and a dry run never does.
    expect(
      isRequirementUpsert({
        command: "npx --no-install kibi supersede --input sup.json",
      }),
    ).toBe(true);
    expect(
      isRequirementUpsert({
        command: `printf '%s\\n' '{"from":"REQ-a","approvedPlanHash":"${hash}"}' | npx --no-install kibi supersede --input -`,
      }),
    ).toBe(true);
    expect(
      isRequirementUpsert({
        command: `printf '%s\\n' '{"from":"REQ-a"}' | npx --no-install kibi supersede --input -`,
      }),
    ).toBe(false);
    expect(
      isRequirementUpsert({
        command: "kibi supersede --input sup.json --dry-run",
      }),
    ).toBe(false);
    // Symbol-link-only upserts attach implementedBy without changing requirement text.
    expect(
      isRequirementUpsert({
        type: "req",
        id: "REQ-a",
        properties: { title: "Title", status: "open" },
        implementedBy: [{ sourceFile: "src/a.ts", symbol: "fn" }],
      }),
    ).toBe(false);
    expect(
      isRequirementUpsert({
        type: "req",
        id: "REQ-a",
        body: "Updated statement.",
        implementedBy: [{ sourceFile: "src/a.ts", symbol: "fn" }],
      }),
    ).toBe(true);
    expect(
      isRequirementUpsert({
        command: `printf '%s\\n' '{"type":"req","id":"REQ-a","properties":{"title":"T","status":"open"},"implementedBy":[{"sourceFile":"src/a.ts","symbol":"fn"}]}' | npx --no-install kibi upsert --input -`,
      }),
    ).toBe(false);
    // Unparseable inline JSON is treated conservatively as a requirement write.
    expect(
      isRequirementUpsert({
        command: `printf '%s\\n' '{"type":"req", invalid}' | npx --no-install kibi upsert --input -`,
      }),
    ).toBe(true);
  });

  test("signoff reminder needs a requirement write newer than the last view, once", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-guard-root-"));
    dirs.push(root);
    const idle = session();
    expect(claimSignoffReminder(idle, root)).toBe(false);

    const shown = session();
    markDecisionFlag(shown, "requirement-recorded");
    const latest = path.join(root, SIGNOFF_LATEST_JSON);
    fs.mkdirSync(path.dirname(latest), { recursive: true });
    fs.writeFileSync(latest, "{}");
    const later = new Date(Date.now() + 60_000);
    fs.utimesSync(latest, later, later);
    expect(claimSignoffReminder(shown, root)).toBe(false);

    const unshown = session();
    markDecisionFlag(unshown, "requirement-recorded");
    const earlier = new Date(Date.now() - 60_000);
    fs.utimesSync(latest, earlier, earlier);
    expect(claimSignoffReminder(unshown, root)).toBe(true);
    expect(claimSignoffReminder(unshown, root)).toBe(false);
    expect(signoffReminder()).toContain("run `kibi signoff`");
  });

  test("marker writes are best effort when the state directory is unusable", () => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-guard-file-"));
    dirs.push(parent);
    const blocker = path.join(parent, "not-a-dir");
    fs.writeFileSync(blocker, "");
    const broken: DecisionSession = { stateDir: blocker, sessionId: "s" };
    expect(() => markDecisionFlag(broken, "source-edited")).not.toThrow();
    expect(claimDecisionFlag(broken, "capture-asked")).toBe(false);
    expect(settleFirmRequirements(broken, ["REQ-a"])).toBe(false);
    expect(() => holdRuleNote(broken, "never")).not.toThrow();
    expect(recordRequest(broken, "never log tokens")).toBe("never");
    expect(sessionRulePhrase(broken)).toBe(undefined);
    expect(claimRuleCaptureTemplate(broken)).toBe(undefined);
    expect(sessionRulePhrase(noState)).toBe(undefined);
    expect(requestWords(broken)).toEqual([]);
  });
});

describe("rule capture template", () => {
  test("is given once, only after a source edit of a rule session with nothing recorded", () => {
    const plain = session("plain");
    recordRequest(plain, "Please add retry logic");
    markDecisionFlag(plain, "source-edited");
    expect(claimRuleCaptureTemplate(plain)).toBe(undefined);

    const rule = session("rule");
    recordRequest(rule, "Uploads must stay under 10 MB");
    expect(claimRuleCaptureTemplate(rule)).toBe(undefined);
    markDecisionFlag(rule, "source-edited");
    expect(claimRuleCaptureTemplate(rule)).toBe(ruleCaptureTemplate("must"));
    expect(claimRuleCaptureTemplate(rule)).toBe(undefined);

    const reasoned = session("reasoned");
    recordRequest(
      reasoned,
      "Uploads must stay small because the proxy is slow",
    );
    markDecisionFlag(reasoned, "source-edited");
    expect(claimRuleCaptureTemplate(reasoned)).toBe(
      ruleCaptureTemplate("must", "because the proxy is slow"),
    );

    const recorded = session("recorded");
    recordRequest(recorded, "Uploads must stay under 10 MB");
    markDecisionFlag(recorded, "source-edited");
    markDecisionFlag(recorded, "kb-recorded");
    expect(claimRuleCaptureTemplate(recorded)).toBe(undefined);
    // Recording first does not use up the template's one claim.
    expect(hasDecisionFlag(recorded, "capture-template")).toBe(false);
  });

  test("a host that delivers it before the edit passes an edit of a source file", () => {
    const rule = session("pre-edit");
    recordRequest(rule, "Uploads must stay under 10 MB");
    expect(claimRuleCaptureTemplate(rule, false)).toBe(undefined);
    expect(claimRuleCaptureTemplate(rule, true)).toBe(
      ruleCaptureTemplate("must"),
    );
    expect(claimRuleCaptureTemplate(rule, true)).toBe(undefined);
  });
});

describe("sessions without an id", () => {
  const HOUR = 60 * 60 * 1000;

  /** Set every marker of the session to `time` (ms). */
  function age(s: DecisionSession, time: number) {
    const key = createHash("sha256")
      .update(s.sessionId?.trim() || "unattributed")
      .digest("hex")
      .slice(0, 32);
    const dir = path.join(s.stateDir as string, "decision-guard", key);
    for (const name of fs.readdirSync(dir)) {
      const when = new Date(time);
      fs.utimesSync(path.join(dir, name), when, when);
    }
  }

  test("a new session without an id starts without the last one's markers", () => {
    const first = session("");
    recordRequest(first, "Never log keys");
    markDecisionFlag(first, "source-edited");
    claimDecisionFlag(first, "capture-asked");
    const journal = path.join(first.stateDir as string, "host.jsonl");
    fs.writeFileSync(journal, "{}");
    // A resume keeps them.
    expect(
      startDecisionSession(first, "resume", { hostFiles: [journal] }),
    ).toBe(false);
    expect(hasDecisionFlag(first, "capture-asked")).toBe(true);
    expect(
      startDecisionSession(first, "startup", { hostFiles: [journal] }),
    ).toBe(true);
    expect(hasDecisionFlag(first, "capture-asked")).toBe(false);
    expect(fs.existsSync(journal)).toBe(false);
    expect(sessionRulePhrase(first)).toBe(undefined);
    expect(claimCaptureReminder(first)).toBe(false);
  });

  test("a new session with an id keeps the markers of the unattributed one", () => {
    const anonymous = session("");
    markDecisionFlag(anonymous, "source-edited");
    expect(
      startDecisionSession(
        { stateDir: anonymous.stateDir, sessionId: "named" },
        "startup",
      ),
    ).toBe(false);
    expect(hasDecisionFlag(anonymous, "source-edited")).toBe(true);
  });

  test("a prompt after two idle hours starts the unattributed session afresh", () => {
    const now = Date.now();
    const idle = session("");
    markDecisionFlag(idle, "source-edited");
    claimDecisionFlag(idle, "capture-asked");
    age(idle, now - 2 * HOUR + 60_000);
    recordRequest(idle, "Rename the helper", now);
    expect(hasDecisionFlag(idle, "capture-asked")).toBe(true);
    age(idle, now - 2 * HOUR - 60_000);
    recordRequest(idle, "Rename the helper", now);
    expect(hasDecisionFlag(idle, "capture-asked")).toBe(false);
    // The new prompt's words are kept.
    expect(requestWords(idle)).toContain("helper");

    // A recent host file counts as activity; once dropped, it goes too.
    markDecisionFlag(idle, "source-edited");
    age(idle, now - 3 * HOUR);
    const journal = path.join(idle.stateDir as string, "host.jsonl");
    fs.writeFileSync(journal, "{}");
    const options = { now, hostFiles: [journal] };
    expect(startDecisionSession(idle, "prompt", options)).toBe(false);
    expect(hasDecisionFlag(idle, "source-edited")).toBe(true);
    const old = new Date(now - 3 * HOUR);
    fs.utimesSync(journal, old, old);
    expect(startDecisionSession(idle, "prompt", options)).toBe(true);
    expect(hasDecisionFlag(idle, "source-edited")).toBe(false);
    expect(fs.existsSync(journal)).toBe(false);

    // An attributed session is never expired by idleness.
    const named = session("named");
    markDecisionFlag(named, "source-edited");
    age(named, now - 3 * HOUR);
    expect(startDecisionSession(named, "prompt", { now })).toBe(false);
    expect(hasDecisionFlag(named, "source-edited")).toBe(true);
    // No state directory, or no markers yet: nothing to expire.
    expect(
      startDecisionSession({ stateDir: undefined, sessionId: "" }, "prompt"),
    ).toBe(false);
    expect(startDecisionSession(session(""), "prompt")).toBe(false);
    const missing = session("");
    expect(
      startDecisionSession(missing, "prompt", {
        hostFiles: [path.join(missing.stateDir as string, "none.jsonl")],
      }),
    ).toBe(false);
  });

  test("session start removes markers of sessions untouched for a week", () => {
    const now = Date.now();
    const WEEK = 7 * 24 * HOUR;
    const stale = session("stale");
    markDecisionFlag(stale, "source-edited");
    const fresh: DecisionSession = {
      stateDir: stale.stateDir,
      sessionId: "fresh",
    };
    age(stale, now - WEEK - 60_000);
    markDecisionFlag(fresh, "source-edited");
    const empty = path.join(stale.stateDir as string, "decision-guard", "x");
    fs.mkdirSync(empty);
    const current: DecisionSession = {
      stateDir: stale.stateDir,
      sessionId: "current",
    };
    markDecisionFlag(current, "kb-recorded");
    age(current, now - WEEK - 60_000);
    startDecisionSession(current, "startup", { now });
    expect(hasDecisionFlag(stale, "source-edited")).toBe(false);
    expect(hasDecisionFlag(fresh, "source-edited")).toBe(true);
    expect(fs.existsSync(empty)).toBe(false);
    // The starting session's own markers stay.
    expect(hasDecisionFlag(current, "kb-recorded")).toBe(true);
    // A resume prunes too.
    age(fresh, now - WEEK - 60_000);
    startDecisionSession(current, "resume", { now });
    expect(hasDecisionFlag(fresh, "source-edited")).toBe(false);
    // Nothing to do without a state directory or before any marker.
    expect(startDecisionSession(noState, "startup")).toBe(false);
    expect(startDecisionSession(session("first"), "startup")).toBe(false);
  });

  test("files that cannot be removed are left in place", () => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-guard-file-"));
    dirs.push(parent);
    const blocker = path.join(parent, "not-a-dir");
    fs.writeFileSync(blocker, "");
    const broken: DecisionSession = { stateDir: blocker, sessionId: "" };
    // A host file under a file cannot be removed: no error.
    expect(
      startDecisionSession(broken, "startup", {
        hostFiles: [path.join(blocker, "journal")],
      }),
    ).toBe(true);
  });
});

describe("request memory", () => {
  test("records topic words and marks rule prompts", () => {
    const s = session();
    expect(
      recordRequest(s, "Please add retry logic to the upload worker"),
    ).toBe(undefined);
    expect(hasDecisionFlag(s, "rule-prompt")).toBe(false);
    const words = requestWords(s);
    expect(words).toContain("retry");
    expect(words).toContain("upload");
    expect(words).not.toContain("please");

    expect(sessionRulePhrase(s)).toBe(undefined);
    expect(recordRequest(s, "Uploads must never exceed 10 MB")).toBe("must");
    expect(hasDecisionFlag(s, "rule-prompt")).toBe(true);
    expect(sessionRulePhrase(s)).toBe("must");
    expect(requestWords(s)).toEqual(["upload", "exceed"]);
    // A later prompt without a rule keeps the session's rule phrase.
    recordRequest(s, "Please add retry logic");
    expect(sessionRulePhrase(s)).toBe("must");
    expect(sessionRuleReason(s)).toBe(undefined);
    recordRequest(s, "Keys must rotate because audits ask");
    expect(sessionRuleReason(s)).toBe("because audits ask");
    // The latest rule prompt's reason stands, even when it gives none.
    recordRequest(s, "Keys must rotate");
    expect(sessionRuleReason(s)).toBe(undefined);
    expect(sessionRuleReason(noState)).toBe(undefined);
  });

  test("request words ignore missing, corrupt or non-array state", () => {
    expect(requestWords(noState)).toEqual([]);
    const s = session();
    expect(requestWords(s)).toEqual([]);
    recordRequest(s, "seed words");
    const file = fs
      .readdirSync(path.join(s.stateDir as string, "decision-guard"), {
        recursive: true,
        encoding: "utf8",
      })
      .find((entry) => entry.endsWith("request-words.json")) as string;
    const full = path.join(s.stateDir as string, "decision-guard", file);
    fs.writeFileSync(full, "{not json");
    expect(requestWords(s)).toEqual([]);
    fs.writeFileSync(full, JSON.stringify({ words: ["x"] }));
    expect(requestWords(s)).toEqual([]);
    fs.writeFileSync(full, JSON.stringify(["kept", 3, null]));
    expect(requestWords(s)).toEqual(["kept"]);
  });
});

describe("settled firm requirements", () => {
  test("accumulate without duplicates", () => {
    const s = session();
    expect([...settledFirmRequirements(s)]).toEqual([]);
    expect(settleFirmRequirements(s, ["REQ-a", "REQ-b"])).toBe(true);
    settleFirmRequirements(s, ["REQ-b", "REQ-c"]);
    expect([...settledFirmRequirements(s)].sort()).toEqual([
      "REQ-a",
      "REQ-b",
      "REQ-c",
    ]);
    expect(settleFirmRequirements(noState, ["REQ-a"])).toBe(false);
    expect([...settledFirmRequirements(noState)]).toEqual([]);
  });
});

describe("held rule notes", () => {
  test("are delivered once", () => {
    const s = session();
    expect(takeRuleNote(s)).toBeUndefined();
    holdRuleNote(s, "from now on");
    expect(takeRuleNote(s)).toBe(rulePromptNote("from now on"));
    holdRuleNote(s, "must", "so that we can audit");
    expect(takeRuleNote(s)).toBe(
      rulePromptNote("must", "so that we can audit"),
    );
    expect(takeRuleNote(s)).toBeUndefined();
    holdRuleNote(noState, "never");
    expect(takeRuleNote(noState)).toBeUndefined();
  });
});

describe("the notice after an edit of firm code", () => {
  const review =
    'If the edit does not keep that rule, keep it only if you recommend the change and record it as an assumption (kb_review_firm_edit), else undo it: the person settles it before the pull request. Change the requirement with kb_upsert in this change only when they say so. Record your verdict for each edited symbol with kb_review_firm_edit ("keeps" or "changes"; CLI: kibi review-firm-edit). kibi check --staged blocks the commit until each has a current keeps receipt, unless an open assumption covers that requirement and symbol. A receipt is your own judgment: record it without asking the person to approve it.';

  test("names one requirement, with or without its title", () => {
    expect(firmEditAfterNotice("src/a.ts", [{ id: "REQ-a" }])).toBe(
      `Kibi: this edit changed src/a.ts, which implements a firm requirement, a rule the person set: REQ-a.\n${review}`,
    );
  });

  test("names two of several and counts the rest, then the review input", () => {
    const requirements = [
      { id: "REQ-a", title: "A" },
      { id: "REQ-b", title: "B" },
      { id: "REQ-c" },
    ];
    expect(firmEditAfterNotice("src/a.ts", requirements, "INPUT")).toBe(
      `Kibi: this edit changed src/a.ts, which implements firm requirements, a rule the person set: REQ-a: A; REQ-b: B (+1 more).\n${review.replace("that rule,", "those rules,")}\nINPUT`,
    );
  });
});

describe("the note of a rule no commit holds yet", () => {
  test("says writing it is the work", () => {
    expect(unheldRuleNote("REQ-x")).toBe(
      " Where the code does not yet do what REQ-x says because writing it is the change the person asked for, that is this change's work, not a contradiction: make the change and record keeps.",
    );
  });
});
