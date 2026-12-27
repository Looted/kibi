#!/usr/bin/env node
// guard.test.ts — unit tests for the Vibe decision guard (src/guard.ts):
// the rule note, the firm-requirement notice after an edit, the rule-capture
// template and the missing-git-hooks note, over throwaway workspaces.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";

import {
  firmEditCode,
  firmEditReceiptPath,
  firmEditStatementHash,
  readRequirementStatement,
  serializeFirmEditReceipt,
} from "@getkibi/agent-core/firm-edit-review";

import {
  afterEditInput,
  firmEditAfterNotice,
  firmEditBeforeReason,
  isEditTool,
  isReadTool,
  kbSchemaGate,
  pluginOfferSessionNote,
  postEditNote,
  promptNote,
  readRowsNote,
  searchReplaceEdits,
  sessionStartNote,
  sessionStateDir,
  toolReads,
} from "../src/guard.ts";

const RULE_PROMPT =
  "Invoices must never be deleted, because auditors need the full history.";

function workspace() {
  const root = mkdtempSync(join(tmpdir(), "kibi-vibe-guard-"));
  const state = mkdtempSync(join(tmpdir(), "kibi-vibe-guard-state-"));
  mkdirSync(join(root, ".kb", "requirements"), { recursive: true });
  mkdirSync(join(root, "src"), { recursive: true });
  writeFileSync(join(root, ".kb", "manifest.json"), "{}");
  writeFileSync(
    join(root, ".kb", "requirements", "REQ-keep-invoices.md"),
    "---\nid: REQ-keep-invoices\ntitle: Invoices are never deleted\nstatus: open\nfirmness: firm\n---\n",
  );
  writeFileSync(
    join(root, ".kb", "symbols.yaml"),
    [
      "symbols:",
      "  - id: SYM-delete-invoice",
      "    title: deleteInvoice",
      "    sourceFile: src/invoices.ts",
      "    status: active",
      "    relationships:",
      "      - type: implements",
      "        target: REQ-keep-invoices",
      "",
    ].join("\n"),
  );
  writeFileSync(
    join(root, "src", "invoices.ts"),
    "export function deleteInvoice() {\n  throw new Error('kept');\n}\n",
  );
  const env = { KIBI_VIBE_STATE_DIR: state };
  return {
    root,
    env,
    cleanup() {
      rmSync(root, { recursive: true, force: true });
      rmSync(state, { recursive: true, force: true });
    },
  };
}

function edit(root: string, file: string, extra: Record<string, unknown> = {}) {
  return {
    hook_event_name: "post_tool",
    session_id: "s1",
    cwd: root,
    tool_name: "edit",
    tool_input: { file_path: file, ...extra },
    tool_status: "success",
  };
}

test("isEditTool accepts Vibe's file-writing tools with or without a prefix", () => {
  assert.equal(isEditTool("edit"), true);
  assert.equal(isEditTool("file_system.write_file"), true);
  assert.equal(isEditTool("search_replace"), true);
  assert.equal(isEditTool("read_file"), false);
  assert.equal(isEditTool(undefined), false);
});

test("sessionStateDir keys state by workspace and hashed session", () => {
  const a = sessionStateDir("/w/a", "s1", { KIBI_VIBE_STATE_DIR: "/state" });
  const b = sessionStateDir("/w/b", "s1", { KIBI_VIBE_STATE_DIR: "/state" });
  assert.notEqual(a, b);
  assert.ok(a.startsWith("/state/"));
  assert.ok(!a.includes("s1"));
  assert.ok(sessionStateDir("/w/a", "  ", {}).endsWith("unattributed"));
  assert.ok(sessionStateDir("/w/a", undefined, {}).includes("kibi-vibe-"));
});

test("firmEditAfterNotice names one or several rules and asks to undo a break", () => {
  const one = firmEditAfterNotice("deleteInvoice in src/invoices.ts", [
    { id: "REQ-a", title: "Keep invoices" },
  ]);
  assert.match(
    one,
    /implements a firm requirement, a rule the person set: REQ-a: Keep invoices\./,
  );
  assert.match(
    one,
    /keep it only if you recommend the change and record it as an assumption/,
  );
  const many = firmEditAfterNotice("src/x.ts", [
    { id: "REQ-a" },
    { id: "REQ-b", title: "B" },
    { id: "REQ-c" },
  ]);
  assert.match(
    many,
    /firm requirements, a rule the person set: REQ-a; REQ-b: B \(\+1 more\)\./,
  );
  assert.match(many, /does not keep those rules/);
  assert.doesNotMatch(one, /kb_review_firm_edit input/);
  const withInput = firmEditAfterNotice("src/x.ts", [{ id: "REQ-a" }], "INPUT");
  assert.ok(withInput.endsWith("approve it.\nINPUT"));
});

test("afterEditInput reads each replacement as the text to locate", () => {
  assert.deepEqual(
    afterEditInput({
      old_string: "a",
      new_string: "b",
      replace_all: true,
      edits: [{ newString: "c", replaceAll: true }, null],
    }),
    {
      old_string: "b",
      replace_all: true,
      edits: [
        { old_string: "c", replace_all: true },
        { old_string: undefined, replace_all: undefined },
      ],
    },
  );
  assert.deepEqual(afterEditInput("x"), {
    old_string: undefined,
    replace_all: undefined,
    edits: [],
  });
});

test("promptNote gives the rule note with the stated reason, and nothing otherwise", () => {
  const ws = workspace();
  try {
    const payload = { session_id: "s1", cwd: ws.root };
    assert.equal(promptNote(ws.root, payload, ws.env), undefined);
    assert.equal(
      promptNote(
        ws.root,
        { ...payload, prompt: "What does this file do?" },
        ws.env,
      ),
      undefined,
    );
    const note = promptNote(
      ws.root,
      { ...payload, prompt: RULE_PROMPT },
      ws.env,
    );
    assert.match(String(note), /reads as a rule or decision/);
    assert.match(String(note), /why field/);
  } finally {
    ws.cleanup();
  }
});

test("postEditNote warns once about a firm requirement, then gives the capture template", () => {
  const ws = workspace();
  try {
    promptNote(
      ws.root,
      { session_id: "s1", cwd: ws.root, prompt: RULE_PROMPT },
      ws.env,
    );
    const first = postEditNote(
      ws.root,
      edit(ws.root, "src/invoices.ts", {
        new_string: "throw new Error('kept');",
      }),
      ws.env,
    );
    assert.match(
      String(first),
      /this edit changed deleteInvoice in src\/invoices\.ts/,
    );
    assert.match(
      String(first),
      /REQ-keep-invoices: Invoices are never deleted/,
    );
    assert.match(String(first), /kb_record/);
    // The requirement's whole statement, with the version a keeps review carries.
    assert.match(
      String(first),
      /- REQ-keep-invoices \[statement version [0-9a-f]{8}\]: Invoices are never deleted/,
    );
    // The requirement is settled and the template claimed for this session.
    assert.equal(
      postEditNote(
        ws.root,
        edit(ws.root, join(ws.root, "src/invoices.ts")),
        ws.env,
      ),
      undefined,
    );
  } finally {
    ws.cleanup();
  }
});

test("firmEditBeforeReason also names the firm requirements of code that imports the file, once", () => {
  const ws = workspace();
  writeFileSync(
    join(ws.root, "src", "billing.ts"),
    "import { deleteInvoice } from './invoices.js';\nexport const bill = deleteInvoice;\n",
  );
  writeFileSync(
    join(ws.root, ".kb", "requirements", "REQ-bill-ledger.md"),
    "---\nid: REQ-bill-ledger\ntitle: Billing keeps a ledger of deleted invoices\nstatus: open\nfirmness: firm\n---\n",
  );
  writeFileSync(
    join(ws.root, ".kb", "symbols.yaml"),
    `${readFileSync(join(ws.root, ".kb", "symbols.yaml"), "utf8")}  - id: SYM-bill\n    title: bill\n    sourceFile: src/billing.ts\n    status: active\n    relationships:\n      - type: implements\n        target: REQ-bill-ledger\n`,
  );
  const pre = (sessionId: string) => ({
    hook_event_name: "pre_tool",
    session_id: sessionId,
    cwd: ws.root,
    tool_name: "edit",
    tool_input: {
      file_path: "src/invoices.ts",
      old_string: "throw new Error('kept');",
      new_string: "return;",
    },
  });
  try {
    assert.match(
      String(firmEditBeforeReason(ws.root, pre("s1"), ws.env)),
      /Downstream consumers with firm requirements:\n- REQ-bill-ledger \[firm: ask before changing\]: Billing keeps a ledger of deleted invoices — used by bill \(src\/billing\.ts\)/,
    );
    // Held again, the same requirement is not named twice in the session.
    assert.doesNotMatch(
      String(firmEditBeforeReason(ws.root, pre("s1"), ws.env)),
      /REQ-bill-ledger/,
    );
  } finally {
    ws.cleanup();
  }
});

test("firmEditBeforeReason holds an edit of a firm requirement's code before it lands", () => {
  const ws = workspace();
  const pre = (input: Record<string, unknown>) => ({
    hook_event_name: "pre_tool",
    session_id: "s1",
    cwd: ws.root,
    tool_name: "edit",
    tool_input: {
      file_path: "src/invoices.ts",
      old_string: "throw new Error('kept');",
      new_string: "return;",
      ...input,
    },
  });
  try {
    const reason = firmEditBeforeReason(ws.root, pre({}), ws.env);
    assert.match(
      String(reason),
      /Kibi held this edit of deleteInvoice in src\/invoices\.ts/,
    );
    assert.match(
      String(reason),
      /REQ-keep-invoices: Invoices are never deleted/,
    );
    assert.match(
      String(reason),
      /record verdict "keeps"[\s\S]*retry the same edit/,
    );
    assert.match(String(reason), /"contradicted"/);
    assert.match(
      String(reason),
      /- REQ-keep-invoices \[statement version [0-9a-f]{8}\]/,
    );
    // Without a keeps receipt the retry is held again.
    assert.match(
      String(firmEditBeforeReason(ws.root, pre({}), ws.env)),
      /Kibi held this edit/,
    );
    // Reads, .kb files and a turned-off guard pass.
    assert.equal(
      firmEditBeforeReason(
        ws.root,
        { ...pre({}), tool_name: "read_file" },
        ws.env,
      ),
      undefined,
    );
    assert.equal(
      firmEditBeforeReason(
        ws.root,
        pre({ file_path: ".kb/symbols.yaml" }),
        ws.env,
      ),
      undefined,
    );
    assert.equal(
      firmEditBeforeReason(ws.root, pre({}), {
        ...ws.env,
        KIBI_CONFIRM_FIRM_EDITS: "0",
      }),
      undefined,
    );
  } finally {
    ws.cleanup();
  }
});

test("a review lets the retry through when other clauses stand between the reviewed ones", () => {
  const ws = workspace();
  try {
    const source = "count(1).\nother(a).\ncount(9).\n";
    writeFileSync(
      join(ws.root, ".kb", "symbols.yaml"),
      "symbols:\n  - id: SYM-count\n    title: count/1\n    sourceFile: src/rules.pl\n    status: active\n    relationships:\n      - type: implements\n        target: REQ-keep-invoices\n",
    );
    writeFileSync(join(ws.root, "src", "rules.pl"), source);
    const call = () =>
      firmEditBeforeReason(
        ws.root,
        {
          hook_event_name: "pre_tool",
          session_id: "s1",
          cwd: ws.root,
          tool_name: "edit",
          tool_input: {
            file_path: "src/rules.pl",
            old_string: "count(1).",
            new_string: "count(2).",
          },
        },
        ws.env,
      );
    assert.match(String(call()), /Kibi held this edit of count\/1/);
    const code = firmEditCode(source, 1, 3, { except: new Set([2]) });
    const statement = readRequirementStatement(ws.root, "REQ-keep-invoices");
    const receiptFile = join(
      ws.root,
      String(
        firmEditReceiptPath("REQ-keep-invoices", "src/rules.pl", "count/1"),
      ),
    );
    mkdirSync(dirname(receiptFile), { recursive: true });
    writeFileSync(
      receiptFile,
      serializeFirmEditReceipt({
        version: 1,
        requirementId: "REQ-keep-invoices",
        sourceFile: "src/rules.pl",
        symbol: "count/1",
        verdict: "keeps",
        note: "n",
        statementHash: firmEditStatementHash(String(statement)),
        codeHash: String(code?.hash),
        codeLines: Number(code?.lines),
        codeBlocks: [...(code?.blocks ?? [])],
        startLine: 1,
        endLine: 3,
        recordedAt: new Date(Date.now() + 1000).toISOString(),
      }),
    );
    assert.equal(call(), undefined);
  } finally {
    ws.cleanup();
  }
});

test("firmEditBeforeReason leads with the doubt, not with keeps, when the requirement is in doubt", async () => {
  const ws = workspace();
  try {
    const {
      codeContradictionPath,
      serializeCodeContradiction,
      CODE_CONTRADICTION_VERSION,
    } = await import("@getkibi/agent-core/code-contradictions");
    const { firmEditStatementHash, readRequirementStatement } = await import(
      "@getkibi/agent-core/firm-edit-review"
    );
    const statement = String(
      readRequirementStatement(ws.root, "REQ-keep-invoices"),
    );
    const file = join(
      ws.root,
      String(
        codeContradictionPath(
          "REQ-keep-invoices",
          "src/invoices.ts",
          "deleteInvoice",
        ),
      ),
    );
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(
      file,
      serializeCodeContradiction({
        version: CODE_CONTRADICTION_VERSION,
        requirementId: "REQ-keep-invoices",
        sourceFile: "src/invoices.ts",
        symbol: "deleteInvoice",
        note: "deleteInvoice already deletes",
        statementHash: firmEditStatementHash(statement),
        codeHash: "sha256:abc",
        startLine: 1,
        endLine: 3,
        recordedAt: "2026-12-03T10:00:00.000Z",
      }),
    );
    const reason = String(
      firmEditBeforeReason(
        ws.root,
        {
          hook_event_name: "pre_tool",
          session_id: "doubt",
          cwd: ws.root,
          tool_name: "edit",
          tool_input: {
            file_path: "src/invoices.ts",
            old_string: "throw new Error('kept');",
            new_string: "return;",
          },
        },
        ws.env,
      ),
    );
    assert.match(
      reason,
      /REQ-keep-invoices is in doubt: the code was recorded as contradicting it/,
    );
    assert.match(
      reason,
      /record verdict "contradicted" \(not "keeps", even when this edit agrees with the record\)/,
    );
    // "keeps" comes only after the doubt.
    assert.ok(
      reason.indexOf('"contradicted"') < reason.indexOf('record "keeps"'),
    );
  } finally {
    ws.cleanup();
  }
});

test("postEditNote stays quiet for reads, outside paths, .kb files and when turned off", () => {
  const ws = workspace();
  try {
    assert.equal(
      postEditNote(
        ws.root,
        { ...edit(ws.root, "src/invoices.ts"), tool_name: "read_file" },
        ws.env,
      ),
      undefined,
    );
    assert.equal(
      postEditNote(ws.root, edit(ws.root, "/elsewhere/a.ts"), ws.env),
      undefined,
    );
    assert.equal(
      postEditNote(ws.root, edit(ws.root, ws.root), ws.env),
      undefined,
    );
    assert.equal(
      postEditNote(ws.root, edit(ws.root, ".kb/symbols.yaml"), ws.env),
      undefined,
    );
    assert.equal(
      postEditNote(
        ws.root,
        { ...edit(ws.root, "src/invoices.ts"), cwd: undefined },
        {
          ...ws.env,
          KIBI_CONFIRM_FIRM_EDITS: "0",
        },
      ),
      undefined,
    );
    // A file no requirement governs gets no notice.
    writeFileSync(join(ws.root, "src", "free.ts"), "export const x = 1;\n");
    assert.equal(
      postEditNote(ws.root, edit(ws.root, "src/free.ts"), ws.env),
      undefined,
    );
  } finally {
    ws.cleanup();
  }
});

test("searchReplaceEdits reads SEARCH/REPLACE blocks as replacements", () => {
  assert.deepEqual(
    searchReplaceEdits({
      file_path: "a",
      content:
        "<<<<<<< SEARCH\none\n=======\nuno\n>>>>>>> REPLACE\n<<<<<<< SEARCH\ntwo\n=======\ndos\n>>>>>>> REPLACE",
    }),
    {
      edits: [
        { old_string: "one", new_string: "uno" },
        { old_string: "two", new_string: "dos" },
      ],
    },
  );
  assert.deepEqual(searchReplaceEdits({ content: "plain" }), {
    content: "plain",
  });
  assert.equal(searchReplaceEdits("x"), "x");
});

test("postEditNote tells the agent once that a level change is the person's decision the commit gate holds", () => {
  const ws = workspace();
  try {
    const pkg = (level: string) =>
      `${JSON.stringify({ name: "app", kibi: { level } }, null, 2)}\n`;
    writeFileSync(join(ws.root, "package.json"), pkg("remember"));
    const change = edit(ws.root, "package.json", {
      old_string: '"level": "test"',
      new_string: '"level": "remember"',
    });
    const note = postEditNote(ws.root, change, ws.env);
    assert.ok(
      note?.startsWith(
        "Kibi: this change changes the Kibi level from test to remember (package.json). That is the person's decision, not yours: nobody is asked now, but kibi check --staged blocks the commit until they approve it at signoff, unless an open assumption records this exact change.",
      ),
    );
    assert.equal(postEditNote(ws.root, change, ws.env), undefined);
    // A whole-file write has no earlier text and outside Git no commit, so
    // nothing tells what the level was.
    assert.equal(
      postEditNote(
        ws.root,
        {
          ...edit(ws.root, "package.json", { content: pkg("remember") }),
          session_id: "s2",
          tool_name: "write_file",
        },
        ws.env,
      ),
      undefined,
    );
  } finally {
    ws.cleanup();
  }
});

test("postEditNote notices a settings file the last commit did not have", () => {
  const ws = workspace();
  try {
    const git = (...args: string[]) =>
      execFileSync("git", args, { cwd: ws.root, stdio: "ignore" });
    git("init", "-q");
    git("add", ".");
    git(
      "-c",
      "user.name=t",
      "-c",
      "user.email=t@example.invalid",
      "commit",
      "-qm",
      "init",
    );
    const content = JSON.stringify({ level: "remember" });
    writeFileSync(join(ws.root, ".kb", "setup.json"), content);
    const note = postEditNote(
      ws.root,
      {
        ...edit(ws.root, ".kb/setup.json", { content }),
        tool_name: "write_file",
      },
      ws.env,
    );
    assert.match(
      String(note),
      /changes the Kibi level from test to remember \(\.kb\/setup\.json\)/,
    );
  } finally {
    ws.cleanup();
  }
});

test("postEditNote compares a whole-file write with the last commit", () => {
  const ws = workspace();
  try {
    const file = join(ws.root, ".kb", "requirements", "REQ-floor.md");
    const doc = (evidence: string) =>
      `---\nid: REQ-floor\ntitle: Floor\nstatus: open\nrequired_evidence: ${evidence}\n---\n`;
    writeFileSync(file, doc("tested"));
    const git = (...args: string[]) =>
      execFileSync("git", args, { cwd: ws.root, stdio: "ignore" });
    git("init", "-q");
    git("add", ".");
    git(
      "-c",
      "user.name=t",
      "-c",
      "user.email=t@example.invalid",
      "commit",
      "-qm",
      "init",
    );
    writeFileSync(file, doc("asserted"));
    const note = postEditNote(
      ws.root,
      {
        ...edit(ws.root, ".kb/requirements/REQ-floor.md", {
          content: doc("asserted"),
        }),
        tool_name: "write_file",
      },
      ws.env,
    );
    assert.match(
      note ?? "",
      /lowers the evidence REQ-floor must reach from tested to asserted/,
    );
    // A kb_upsert that lowered the floor is compared with the commit too.
    const upsert = (input: Record<string, unknown>) => ({
      ...edit(ws.root, "x"),
      session_id: "s3",
      tool_name: "kibi_kb_upsert",
      tool_input: input,
    });
    assert.match(
      postEditNote(
        ws.root,
        upsert({ id: "REQ-floor", properties: {} }),
        ws.env,
      ) ?? "",
      /kibi check --staged blocks the commit until they approve it at signoff/,
    );
    assert.match(
      postEditNote(
        ws.root,
        {
          ...upsert({ id: "REQ-floor", properties: {} }),
          tool_name: "mcp_kibi.kb_upsert",
          session_id: "s3b",
        },
        ws.env,
      ) ?? "",
      /kibi check --staged blocks the commit until they approve it at signoff/,
    );
    assert.match(
      postEditNote(
        ws.root,
        {
          session_id: "s3c",
          tool_name: "bash",
          tool_input: { command: "kibi init --level remember" },
        },
        ws.env,
      ) ?? "",
      /changes the Kibi level/,
    );
    assert.equal(
      postEditNote(
        ws.root,
        { ...upsert({ id: "REQ-floor", dryRun: true }), session_id: "s4" },
        ws.env,
      ),
      undefined,
    );
    assert.equal(
      postEditNote(ws.root, { ...upsert({}), session_id: "s5" }, ws.env),
      undefined,
    );
    // A search_replace is turned back through its blocks, not the commit.
    writeFileSync(file, doc("asserted"));
    assert.match(
      postEditNote(
        ws.root,
        {
          ...edit(ws.root, ".kb/requirements/REQ-floor.md", {
            content:
              "<<<<<<< SEARCH\nrequired_evidence: proved\n=======\nrequired_evidence: asserted\n>>>>>>> REPLACE",
          }),
          session_id: "s6",
          tool_name: "search_replace",
        },
        ws.env,
      ) ?? "",
      /from proved to asserted/,
    );
  } finally {
    ws.cleanup();
  }
});

test("sessionStartNote advises Git outside a repository and names missing git hooks inside one", () => {
  const ws = workspace();
  try {
    const payload = { session_id: "s1", cwd: ws.root };
    assert.match(
      String(sessionStartNote(ws.root, payload, ws.env)),
      /^No Git repository: Kibi is working without version control/,
    );
    execFileSync("git", ["init", "-q"], { cwd: ws.root });
    assert.match(String(sessionStartNote(ws.root, payload, ws.env)), /hook/i);
  } finally {
    ws.cleanup();
  }
});

test("guardNote runs a note only in a Kibi workspace and fails open", async () => {
  const { guardNote, joinParts } = await import("../bin/hooks/kibi-common.mjs");
  const ws = workspace();
  try {
    assert.equal(
      guardNote(() => "note", ws.root, {}),
      "note",
    );
    assert.equal(
      guardNote(() => "", ws.root, {}),
      undefined,
    );
    assert.equal(
      guardNote(
        () => {
          throw new Error("boom");
        },
        ws.root,
        {},
      ),
      undefined,
    );
    assert.equal(
      guardNote(() => "note", join(ws.root, "src"), {}),
      undefined,
    );
    assert.equal(joinParts(["a", undefined, "", "b"]), "a\n\nb");
    assert.equal(joinParts([undefined]), "");
  } finally {
    ws.cleanup();
  }
});

function read(
  root: string,
  toolName: string,
  toolInput: Record<string, unknown>,
  sessionId = "r1",
) {
  return {
    hook_event_name: "post_tool",
    session_id: sessionId,
    cwd: root,
    tool_name: toolName,
    tool_input: toolInput,
    tool_status: "success",
  };
}

test("isReadTool accepts read_file, grep and bash, with or without a prefix", () => {
  assert.equal(isReadTool("read_file"), true);
  assert.equal(isReadTool("file_system.grep"), true);
  assert.equal(isReadTool("bash"), true);
  assert.equal(isReadTool("edit"), false);
  assert.equal(isReadTool(undefined), false);
});

test("toolReads reads each tool's file, window, pattern or command", () => {
  const root = "/w";
  assert.deepEqual(toolReads("read_file", { path: "src/a.ts" }, root), [
    { absolute: "/w/src/a.ts", directory: false },
  ]);
  assert.deepEqual(
    toolReads("read_file", { path: "a.ts", offset: 9, limit: 5 }, root),
    [
      {
        absolute: "/w/a.ts",
        directory: false,
        focus: [{ start: 10, end: 14 }],
      },
    ],
  );
  assert.deepEqual(toolReads("read_file", { path: "a.ts", offset: 4 }, root), [
    {
      absolute: "/w/a.ts",
      directory: false,
      focus: [{ start: 5, end: Number.MAX_SAFE_INTEGER }],
    },
  ]);
  assert.deepEqual(toolReads("read_file", {}, root), []);
  assert.deepEqual(
    toolReads("grep", { pattern: "x", path: "/nowhere" }, root),
    [],
  );
  assert.deepEqual(toolReads(undefined, { command: "ls" }, root), []);
});

test("readRowsNote names the requirements of the code in view once per session", () => {
  const ws = workspace();
  try {
    const first =
      readRowsNote(
        ws.root,
        read(ws.root, "read_file", { path: "src/invoices.ts" }),
        ws.env,
      ) ?? "";
    assert.match(first, /^Kibi requirements linked to the code in view:/);
    assert.match(first, /REQ-keep-invoices \[firm: ask before changing\]/);
    assert.equal(
      readRowsNote(
        ws.root,
        read(ws.root, "bash", { command: "cat src/invoices.ts" }),
        ws.env,
      ),
      undefined,
    );
    assert.equal(
      readRowsNote(
        ws.root,
        read(ws.root, "edit", { path: "src/invoices.ts" }),
        ws.env,
      ),
      undefined,
    );
    assert.equal(
      readRowsNote(ws.root, read(ws.root, "grep", { pattern: "" }), ws.env),
      undefined,
    );
    const {
      session_id: _id,
      cwd: _cwd,
      ...unattributed
    } = read(ws.root, "file_system.grep", { pattern: "deleteInvoice" });
    // Without coordinates a match cannot be placed in a symbol: no row.
    assert.equal(readRowsNote(ws.root, unattributed), undefined);
  } finally {
    ws.cleanup();
  }
});

test("postEditNote catches post-tool kibi init --level and kb_delete ids", () => {
  const ws = workspace();
  try {
    writeFileSync(
      join(ws.root, "package.json"),
      JSON.stringify({ name: "app", kibi: { level: "test" } }, null, 2),
    );
    const reqPath = join(ws.root, ".kb/requirements/REQ-del.md");
    writeFileSync(
      reqPath,
      "---\nid: REQ-del\ntitle: Del\nstatus: open\nrequired_evidence: tested\n---\nBody.\n",
    );
    execFileSync("git", ["init", "-q"], { cwd: ws.root });
    execFileSync("git", ["add", "."], { cwd: ws.root });
    execFileSync(
      "git",
      [
        "-c",
        "user.name=t",
        "-c",
        "user.email=t@example.com",
        "commit",
        "-qm",
        "init",
      ],
      { cwd: ws.root },
    );
    // Simulate bash having already run `kibi init --level remember`
    writeFileSync(
      join(ws.root, "package.json"),
      JSON.stringify({ name: "app", kibi: { level: "remember" } }, null, 2),
    );
    const levelNote = postEditNote(
      ws.root,
      {
        hook_event_name: "post_tool",
        session_id: "s-lvl",
        cwd: ws.root,
        tool_name: "bash",
        tool_input: { command: "kibi init --level remember" },
        tool_status: "success",
      },
      ws.env,
    );
    assert.match(levelNote ?? "", /from test to remember/);

    // The same change made by a shell edit, beside a file of another folder.
    const sedNote = postEditNote(
      ws.root,
      {
        hook_event_name: "post_tool",
        session_id: "s-sed",
        cwd: ws.root,
        tool_name: "bash",
        tool_input: {
          command:
            "sed -i s/test/remember/ /elsewhere/package.json package.json",
        },
        tool_status: "success",
      },
      ws.env,
    );
    assert.match(sedNote ?? "", /from test to remember \(package\.json\)/);

    // Simulate kb_delete({ ids: ["REQ-del"] }) having already removed the file
    rmSync(reqPath);
    const delNote = postEditNote(
      ws.root,
      {
        hook_event_name: "post_tool",
        session_id: "s-del",
        cwd: ws.root,
        tool_name: "mcp_kibi.kb_delete",
        tool_input: { ids: ["REQ-del"] },
        tool_status: "success",
      },
      ws.env,
    );
    assert.match(delNote ?? "", /REQ-del/);
  } finally {
    ws.cleanup();
  }
});

test("postEditNote catches a kb_supersede that lowered the floor of the requirement it wrote", () => {
  const ws = workspace();
  try {
    const newPath = join(ws.root, ".kb/requirements/REQ-new.md");
    writeFileSync(
      join(ws.root, ".kb/requirements/REQ-old.md"),
      "---\nid: REQ-old\ntitle: Old\nstatus: open\nrequired_evidence: tested\n---\nBody.\n",
    );
    writeFileSync(
      newPath,
      "---\nid: REQ-new\ntitle: New\nstatus: open\nrequired_evidence: tested\n---\nBody.\n",
    );
    execFileSync("git", ["init", "-q"], { cwd: ws.root });
    execFileSync("git", ["add", "."], { cwd: ws.root });
    execFileSync(
      "git",
      [
        "-c",
        "user.name=t",
        "-c",
        "user.email=t@example.com",
        "commit",
        "-qm",
        "init",
      ],
      { cwd: ws.root },
    );
    // Simulate an applied kb_supersede (it carries the approved plan hash)
    // from REQ-old to REQ-new having written
    // REQ-new with a lower floor.
    writeFileSync(
      newPath,
      "---\nid: REQ-new\ntitle: New\nstatus: open\nrequired_evidence: unverified\n---\nBody.\n",
    );
    const note = postEditNote(
      ws.root,
      {
        hook_event_name: "post_tool",
        session_id: "s-sup",
        cwd: ws.root,
        tool_name: "mcp_kibi.kb_supersede",
        tool_input: {
          from: "REQ-old",
          to: " REQ-new ",
          approvedPlanHash: "sha256:plan",
        },
        tool_status: "success",
      },
      ws.env,
    );
    assert.match(note ?? "", /REQ-new/);
  } finally {
    ws.cleanup();
  }
});

test("kbSchemaGate refuses a KB from a newer Kibi and keeps the session's notice state", () => {
  const ws = workspace();
  try {
    const payload = { session_id: "gate-1", cwd: ws.root };
    assert.deepEqual(kbSchemaGate(ws.root, "session-start", payload, ws.env), {
      refused: false,
    });
    writeFileSync(
      join(ws.root, ".kb", "manifest.json"),
      JSON.stringify({ manifestVersion: 1, schemaVersion: 24 }),
    );
    const start = kbSchemaGate(ws.root, "session-start", payload, ws.env);
    assert.equal(start.refused, true);
    assert.match(
      String(start.notice),
      /^This knowledge base uses Kibi schema 24, /,
    );
    // The start event said it: the first prompt of that session does not.
    assert.deepEqual(kbSchemaGate(ws.root, "prompt", payload, ws.env), {
      refused: true,
      notice: null,
    });
    assert.deepEqual(kbSchemaGate(ws.root, "other", payload, ws.env), {
      refused: true,
      notice: null,
    });
  } finally {
    ws.cleanup();
  }
});

test("kbRefused and kbSchemaNotice ask the hook's gate and fail open", async () => {
  const { kbRefused, kbSchemaNotice } = await import(
    "../bin/hooks/kibi-common.mjs"
  );
  const ws = workspace();
  try {
    const payload = { session_id: "common-1", cwd: ws.root };
    assert.equal(kbRefused(ws.root, payload, kbSchemaGate), false);
    assert.deepEqual(
      kbSchemaNotice("session-start", ws.root, payload, kbSchemaGate),
      { refused: false, notice: undefined },
    );
    writeFileSync(
      join(ws.root, ".kb", "manifest.json"),
      JSON.stringify({ manifestVersion: 1, schemaVersion: 24 }),
    );
    assert.equal(kbRefused(ws.root, payload, kbSchemaGate), true);
    const start = kbSchemaNotice(
      "session-start",
      ws.root,
      payload,
      kbSchemaGate,
    );
    assert.equal(start.refused, true);
    assert.match(
      String(start.notice),
      /^This knowledge base uses Kibi schema 24, /,
    );
    assert.deepEqual(kbSchemaNotice("other", ws.root, payload, kbSchemaGate), {
      refused: true,
      notice: undefined,
    });
    const broken = () => {
      throw new Error("boom");
    };
    assert.equal(kbRefused(ws.root, payload, broken), false);
    assert.deepEqual(kbSchemaNotice("prompt", ws.root, payload, broken), {
      refused: false,
      notice: undefined,
    });
  } finally {
    ws.cleanup();
  }
});

test("an edit in a nested checkout is not an edit of this workspace", () => {
  const ws = workspace();
  try {
    const nested = join(ws.root, ".worktrees", "branch-b");
    mkdirSync(join(nested, "src"), { recursive: true });
    writeFileSync(join(nested, ".git"), "gitdir: elsewhere\n");
    writeFileSync(join(nested, "src", "a.ts"), "export const a = 1;\n");
    promptNote(
      ws.root,
      { session_id: "s1", cwd: ws.root, prompt: RULE_PROMPT },
      ws.env,
    );
    // The rule-capture template waits for the first edit this workspace owns.
    assert.equal(
      postEditNote(ws.root, edit(ws.root, join(nested, "src", "a.ts")), ws.env),
      undefined,
    );
    assert.match(
      postEditNote(ws.root, edit(ws.root, "src/other.ts"), ws.env) ?? "",
      /kb_upsert|kb_record/,
    );
  } finally {
    ws.cleanup();
  }
});

test("firmEditBeforeReason lets the retry through once an assumption is recorded after the hold", async () => {
  const ws = workspace();
  try {
    const { assumptionPath, serializeAssumption } = await import(
      "@getkibi/agent-core/assumptions"
    );
    const { firmEditStatementHash, readRequirementStatement } = await import(
      "@getkibi/agent-core/firm-edit-review"
    );
    const statementHash = firmEditStatementHash(
      String(readRequirementStatement(ws.root, "REQ-keep-invoices")),
    );
    const pre = (session: string) => ({
      hook_event_name: "pre_tool",
      session_id: session,
      cwd: ws.root,
      tool_name: "edit",
      tool_input: {
        file_path: "src/invoices.ts",
        old_string: "throw new Error('kept');",
        new_string: "return;",
      },
    });
    const assume = (symbol: string, recordedAt: Date) => {
      const file = join(
        ws.root,
        String(
          assumptionPath(
            "REQ-keep-invoices",
            "code_contradiction",
            "src/invoices.ts",
            symbol,
          ),
        ),
      );
      mkdirSync(join(file, ".."), { recursive: true });
      writeFileSync(
        file,
        serializeAssumption({
          version: 1,
          kind: "code_contradiction",
          requirementId: "REQ-keep-invoices",
          statementHash,
          question: "Should invoices be deletable?",
          recommendation: "Allow it.",
          rollback: [],
          recordedAt: recordedAt.toISOString(),
          sourceFile: "src/invoices.ts",
          symbol,
          behaviourCommit: "abc1234",
          side: "make_change",
        }),
      );
    };
    // An assumption from before the hold does not answer it.
    assume("deleteInvoice", new Date(Date.now() - 60_000));
    assert.match(
      String(firmEditBeforeReason(ws.root, pre("assumed"), ws.env)),
      /a keeps receipt or an assumption recorded after this lets that retry through/,
    );
    assert.match(
      String(firmEditBeforeReason(ws.root, pre("assumed"), ws.env)),
      /Kibi held this edit/,
    );
    // Nor does one about another symbol.
    assume("otherInvoice", new Date(Date.now() + 1_000));
    assert.match(
      String(firmEditBeforeReason(ws.root, pre("assumed"), ws.env)),
      /Kibi held this edit/,
    );
    assume("deleteInvoice", new Date(Date.now() + 1_000));
    assert.equal(
      firmEditBeforeReason(ws.root, pre("assumed"), ws.env),
      undefined,
    );
    // A session that was not asked is still asked.
    assert.match(
      String(firmEditBeforeReason(ws.root, pre("later"), ws.env)),
      /Kibi held this edit/,
    );
  } finally {
    ws.cleanup();
  }
});

test("the session offer names a plugin that fits, once per release", () => {
  const ws = workspace();
  try {
    execFileSync("git", ["init", "-q"], { cwd: ws.root });
    writeFileSync(join(ws.root, "src", "Button.tsx"), "");
    execFileSync("git", ["add", "."], { cwd: ws.root });
    assert.match(
      String(pluginOfferSessionNote(ws.root)),
      /\n- @getkibi\/plugin-ui \(/,
    );
    assert.equal(pluginOfferSessionNote(ws.root), null);
  } finally {
    ws.cleanup();
  }
});
