import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  CODE_CONTRADICTIONS_DIR,
  CODE_CONTRADICTION_VERSION,
  type CodeContradiction,
  codeContradictionPath,
  openCodeContradictions,
  openWorkspaceContradictions,
  parseCodeContradiction,
  readCodeContradictions,
  serializeCodeContradiction,
  workspaceCodeContradictions,
} from "../src/code-contradictions";
import {
  firmEditReceiptPath,
  firmEditStatementHash,
} from "../src/firm-edit-review";
import { readEntitySummary } from "../src/knowledge-index";
import { describeEntity } from "../src/snippets";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0))
    fs.rmSync(dir, { recursive: true, force: true });
});

const STATEMENT = "A default value stays in place.";

function record(overrides: Partial<CodeContradiction> = {}): CodeContradiction {
  return {
    version: CODE_CONTRADICTION_VERSION,
    requirementId: "REQ-a",
    sourceFile: "src/a.ts",
    symbol: "config",
    note: "default: undefined",
    statementHash: firmEditStatementHash(STATEMENT),
    codeHash: "sha256:abc",
    startLine: 1,
    endLine: 3,
    recordedAt: "2026-12-02T10:00:00.000Z",
    ...overrides,
  };
}

function workspace(front = "firmness: firm"): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-contradiction-"));
  dirs.push(root);
  fs.mkdirSync(path.join(root, ".kb", "requirements"), { recursive: true });
  fs.writeFileSync(
    path.join(root, ".kb", "requirements", "REQ-a.md"),
    `---\nid: REQ-a\ntitle: Default stays\nstatus: open\n${front}\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
  );
  return root;
}

function write(root: string, value: CodeContradiction | string): string {
  const relative =
    typeof value === "string"
      ? `${CODE_CONTRADICTIONS_DIR}/REQ-a/broken.json`
      : (codeContradictionPath(
          value.requirementId,
          value.sourceFile,
          value.symbol,
        ) as string);
  const absolute = path.join(root, relative);
  fs.mkdirSync(path.dirname(absolute), { recursive: true });
  fs.writeFileSync(
    absolute,
    typeof value === "string" ? value : serializeCodeContradiction(value),
  );
  return relative;
}

describe("code contradiction records", () => {
  test("live beside the receipts, named like them, under their own directory", () => {
    const at = codeContradictionPath("REQ-a", "src/a.ts", "config") as string;
    expect(at.startsWith(`${CODE_CONTRADICTIONS_DIR}/REQ-a/config--`)).toBe(
      true,
    );
    expect(at.slice(CODE_CONTRADICTIONS_DIR.length)).toBe(
      (firmEditReceiptPath("REQ-a", "src/a.ts", "config") as string).slice(
        ".kb/firm-edit-reviews".length,
      ),
    );
    expect(codeContradictionPath("not-a-req", "src/a.ts", "x")).toBeUndefined();
  });

  test("round-trip through their file text, with or without a confirmation", () => {
    const open = record();
    expect(parseCodeContradiction(serializeCodeContradiction(open))).toEqual(
      open,
    );
    expect(serializeCodeContradiction(open)).not.toContain("confirmed");
    expect(serializeCodeContradiction(open).endsWith("}\n")).toBe(true);
    const confirmed = record({
      confirmed: { quote: "Keep it.", recordedAt: "2026-12-03" },
    });
    expect(
      parseCodeContradiction(serializeCodeContradiction(confirmed)),
    ).toEqual(confirmed);
    const answered = record({
      confirmed: {
        quote: "Keep it.",
        conflictQuestion: "abc1234 did this; should the rule win?",
        recordedAt: "2026-12-03",
      },
    });
    expect(
      parseCodeContradiction(serializeCodeContradiction(answered)),
    ).toEqual(answered);
  });

  test("anything that is not one parses as nothing", () => {
    const good = JSON.parse(serializeCodeContradiction(record()));
    const broken: unknown[] = [
      undefined,
      "not json",
      "null",
      "7",
      { ...good, version: 2 },
      { ...good, requirementId: "" },
      { ...good, requirementId: "FACT-a" },
      { ...good, sourceFile: 3 },
      { ...good, symbol: "" },
      { ...good, note: "" },
      { ...good, statementHash: "" },
      { ...good, codeHash: "" },
      { ...good, startLine: 1.5 },
      { ...good, endLine: "3" },
      { ...good, recordedAt: 1 },
      { ...good, confirmed: "yes" },
      { ...good, confirmed: null },
      { ...good, confirmed: { quote: "", recordedAt: "x" } },
      { ...good, confirmed: { quote: "q", recordedAt: 1 } },
      {
        ...good,
        confirmed: { quote: "q", conflictQuestion: 1, recordedAt: "x" },
      },
    ];
    for (const value of broken)
      expect(
        parseCodeContradiction(
          typeof value === "string" || value === undefined
            ? value
            : JSON.stringify(value),
        ),
      ).toBeUndefined();
  });

  test("are open only against the statement they were recorded for, until confirmed", () => {
    const open = record();
    const confirmed = record({
      symbol: "other",
      confirmed: { quote: "Keep it.", recordedAt: "x" },
    });
    const otherRequirement = record({ requirementId: "REQ-b" });
    const all = [open, confirmed, otherRequirement];
    expect(openCodeContradictions(all, "REQ-a", STATEMENT)).toEqual([open]);
    expect(
      openCodeContradictions(all, "REQ-a", `  ${STATEMENT.replace(" ", "\n")}`),
    ).toEqual([open]);
    expect(openCodeContradictions(all, "REQ-a", "Another statement.")).toEqual(
      [],
    );
  });

  test("are read from the workspace, skipping files that are not one of its own", () => {
    const root = workspace();
    expect(readCodeContradictions(root, "REQ-a")).toEqual([]);
    expect(workspaceCodeContradictions(root)).toEqual([]);
    expect(openWorkspaceContradictions(root, "REQ-a")).toEqual([]);
    const second = record({ symbol: "zeta" });
    write(root, second);
    write(root, record());
    write(root, "{}");
    // A record filed under another requirement's directory is not its own.
    const stray = path.join(root, CODE_CONTRADICTIONS_DIR, "REQ-a", "x.json");
    fs.writeFileSync(
      stray,
      serializeCodeContradiction(record({ requirementId: "REQ-b" })),
    );
    fs.writeFileSync(
      path.join(root, CODE_CONTRADICTIONS_DIR, "REQ-a", "x.txt"),
      "",
    );
    // An entry that cannot be read as a file is skipped.
    fs.mkdirSync(path.join(root, CODE_CONTRADICTIONS_DIR, "REQ-a", "y.json"));
    const read = readCodeContradictions(root, "REQ-a");
    expect(read.map((entry) => entry.symbol).sort()).toEqual([
      "config",
      "zeta",
    ]);
    expect(readCodeContradictions(root, "../etc")).toEqual([]);
    expect(workspaceCodeContradictions(root)).toHaveLength(2);
    expect(openWorkspaceContradictions(root, "REQ-a")).toHaveLength(2);
    // A requirement whose document is gone has no statement to judge.
    fs.rmSync(path.join(root, ".kb", "requirements", "REQ-a.md"));
    expect(openWorkspaceContradictions(root, "REQ-a")).toEqual([]);
  });

  test("put a current firm requirement in doubt where the hooks show it", () => {
    const root = workspace();
    expect(readEntitySummary(root, "REQ-a").contradicted).toBeUndefined();
    write(root, record());
    const summary = readEntitySummary(root, "REQ-a");
    expect(summary.contradicted).toEqual({
      symbol: "config",
      sourceFile: "src/a.ts",
      note: "default: undefined",
    });
    expect(describeEntity(summary)).toBe(
      "REQ-a [firm, but the code contradicts it: ask the person which holds]: Default stays",
    );
    expect(describeEntity({ ...summary, contradicted: undefined })).toBe(
      "REQ-a [firm: ask before changing]: Default stays",
    );
  });

  test("leave a requirement that is not current and firm alone", () => {
    for (const front of [
      "firmness: default",
      "firmness: firm\nstatus: deprecated",
    ]) {
      const root = workspace(front);
      write(root, record());
      expect(readEntitySummary(root, "REQ-a").contradicted).toBeUndefined();
    }
  });
});
