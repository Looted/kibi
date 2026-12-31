import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  FIRM_EDIT_RECEIPT_VERSION,
  type FirmEditCode,
  firmEditCode,
  firmEditReceiptPath,
  firmEditStatementHash,
  serializeFirmEditReceipt,
} from "@getkibi/agent-core/firm-edit-review";
import { guardedChangeNotice } from "@getkibi/agent-core/level-guard";
import {
  CONFIRM_FIRM_EDITS_ENV,
  guardedChangeWarn,
  runHook,
} from "../src/hook-runner";
import { sessionDir, workspaceDataDir } from "../src/session-state";
import { captureReminder } from "../src/snippets";
import {
  COORDINATES_YAML,
  type Fixture,
  SYMBOLS_YAML,
  cleanupTempDirs,
  createKibiWorkspace,
  write,
} from "./fixture";

afterEach(cleanupTempDirs);

const NO_FIRM_CONFIRM = { [CONFIRM_FIRM_EDITS_ENV]: "0" };
const ROW = "- REQ-checkout-rounding";

function session(
  fixture: Fixture,
  sessionId = "s1",
  env: NodeJS.ProcessEnv = NO_FIRM_CONFIRM,
) {
  const call = (payload: Record<string, unknown>) =>
    runHook(
      {
        session_id: sessionId,
        cwd: fixture.root,
        // Claude Code names every tool call.
        tool_use_id: "toolu_test",
        ...payload,
      },
      { pluginData: fixture.pluginData, env },
    );
  const pre = (
    toolName: string,
    toolInput: Record<string, unknown>,
    extra: Record<string, unknown> = {},
  ) =>
    call({
      hook_event_name: "PreToolUse",
      tool_name: toolName,
      tool_input: toolInput,
      ...extra,
    });
  const post = (toolName: string, toolInput: Record<string, unknown>) =>
    call({
      hook_event_name: "PostToolUse",
      tool_name: toolName,
      tool_input: toolInput,
    });
  const stop = (extra: Record<string, unknown> = {}) =>
    call({ hook_event_name: "Stop", stop_hook_active: false, ...extra });
  return { call, pre, post, stop };
}

const textOf = (output: {
  hookSpecificOutput?: { additionalContext?: string };
}) => output.hookSpecificOutput?.additionalContext;

/** The decisions a diagnostic run recorded, in order. */
function usageRows(fixture: Fixture): Record<string, unknown>[] {
  const logPath = path.join(fixture.root, ".kb", "usage.log");
  if (!fs.existsSync(logPath)) return [];
  return fs
    .readFileSync(logPath, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as Record<string, unknown>);
}

/** A workspace with a package.json and a requirement carrying an evidence floor. */
function guardedWorkspace() {
  const fixture = createKibiWorkspace();
  write(fixture.root, "package.json", `${JSON.stringify({ name: "app" })}\n`);
  write(
    fixture.root,
    ".kb/requirements/REQ-floor.md",
    "---\nid: REQ-floor\ntitle: Floor\nstatus: open\nrequired_evidence: tested\norigin:\n  kind: agent\n---\nBody.\n",
  );
  return fixture;
}

describe("Claude level and evidence confirmations by tool", () => {
  test.each(["echo $(date)#x; ", "cat <(date)#x; "])(
    "a # inside a word hides nothing after it: %s",
    async (prefix) => {
      const { pre } = session(guardedWorkspace(), "hash");
      const change = await pre("Bash", {
        command: `${prefix}sed -i s/test/remember/ package.json`,
      });
      expect(textOf(change)).toContain("changes the Kibi level");
      const write = await pre("Bash", {
        command: `${prefix}rm .kb/requirements/REQ-floor.md`,
      });
      expect(textOf(write)).toContain(
        "lowers the evidence REQ-floor must reach",
      );
    },
  );

  test("each kind of change is told apart in the decision's action, and a floor names its requirement", async () => {
    const fixture = guardedWorkspace();
    const { pre } = session(fixture, "ask", {
      ...NO_FIRM_CONFIRM,
      KIBI_DIAGNOSTIC_MODE: "1",
    });
    const level = await pre("Write", {
      file_path: "package.json",
      content: JSON.stringify({ name: "app", kibi: { level: "remember" } }),
    });
    // The call goes through: nobody is asked, the agent is warned.
    expect(level.hookSpecificOutput?.permissionDecision).toBeUndefined();
    expect(level.hookSpecificOutput?.permissionDecisionReason).toBeUndefined();
    expect(level.hookSpecificOutput).toMatchObject({
      hookEventName: "PreToolUse",
    });
    expect(textOf(level)).toContain(
      "this change changes the Kibi level from test to remember (package.json)",
    );
    expect(textOf(level)).toContain(
      "nobody is asked now, but kibi check --staged blocks the commit until they approve it at signoff",
    );
    const evidence = await pre("Edit", {
      file_path: ".kb/requirements/REQ-floor.md",
      old_string: "required_evidence: tested",
      new_string: "required_evidence: asserted",
    });
    expect(evidence.hookSpecificOutput?.permissionDecision).toBeUndefined();
    expect(textOf(evidence)).toContain("from tested to asserted");
    expect(textOf(evidence)).toContain("REQ-floor");
    expect(textOf(evidence)).not.toContain("the Kibi level");
    const shell = await pre("Bash", {
      command: "npx kibi init --level remember",
    });
    expect(shell.hookSpecificOutput?.permissionDecision).toBeUndefined();
    expect(textOf(shell)).toContain("changes the Kibi level");
    expect(
      usageRows(fixture).map((row) => [
        row.hook_action,
        row.requirement_ids ?? null,
      ]),
    ).toEqual([
      ["level_change_notice", []],
      ["evidence_lowering_notice", ["REQ-floor"]],
      ["level_change_notice", []],
    ]);
  });

  test("a call that reads is not an edit, whatever its input says", async () => {
    const fixture = guardedWorkspace();
    const { pre } = session(fixture);
    const output = await pre("Read", {
      file_path: "package.json",
      content: JSON.stringify({ name: "app", kibi: { level: "remember" } }),
    });
    expect(output.hookSpecificOutput?.permissionDecision).toBeUndefined();
    expect(textOf(output) ?? "").not.toContain("Kibi level");
  });

  test("a shell command resolves the files it edits from the call's directory", async () => {
    const fixture = guardedWorkspace();
    const { pre } = session(fixture, "shell-cwd", {
      ...NO_FIRM_CONFIRM,
      KIBI_DIAGNOSTIC_MODE: "1",
    });
    const output = await pre(
      "Bash",
      { command: "sed -i s/tested/asserted/ requirements/REQ-floor.md" },
      { cwd: path.join(fixture.root, ".kb") },
    );
    expect(textOf(output)).toContain("REQ-floor");
    expect(textOf(output)).toContain("from tested to unverified");
    expect(usageRows(fixture).map((row) => row.hook_action)).toEqual([
      "evidence_lowering_notice",
    ]);
  });

  test("the guarded-change notice joins the output's own context after a blank line", () => {
    const change = {
      kind: "level",
      path: "package.json",
      from: "test",
      to: "remember",
    } as const;
    const notice = guardedChangeNotice(change);
    expect(
      guardedChangeWarn(
        { hookSpecificOutput: { additionalContext: "earlier" } } as never,
        change,
        {},
      ).hookSpecificOutput?.additionalContext,
    ).toBe(`earlier\n\n${notice}`);
    expect(guardedChangeWarn({}, change, {})).toStrictEqual({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        additionalContext: notice,
      },
    });
  });
});

describe("Claude search and shell rows", () => {
  test("a Glob is not a content search, and a Grep takes its case, glob and directory from the call", async () => {
    const fixture = createKibiWorkspace();
    expect(
      textOf(await session(fixture, "glob").pre("Glob", { pattern: "round" })),
    ).toContain("Kibi tip");
    // Rows are said once per session: each search gets its own.
    let counter = 0;
    const grep = (input: Record<string, unknown>) =>
      session(fixture, `grep-${++counter}`).pre("Grep", input, {
        cwd: path.join(fixture.root, "src"),
      });
    expect(textOf(await grep({ pattern: "MATH.ROUND" }))).not.toContain(ROW);
    expect(
      textOf(await grep({ pattern: "MATH.ROUND", "-i": "yes" })),
    ).not.toContain(ROW);
    expect(
      textOf(
        await grep({ pattern: "round", glob: ["*.js"], path: "checkout.ts" }),
      ),
    ).toContain(ROW);
    expect(
      textOf(
        await grep({ pattern: "round", glob: "*.js", path: "checkout.ts" }),
      ),
    ).not.toContain(ROW);
    expect(
      textOf(
        await grep({
          pattern: "MATH.ROUND",
          "-i": true,
          glob: "*.ts",
          path: "checkout.ts",
        }),
      ),
    ).toContain(ROW);
  });

  test("a search that shows rows spends the one-time tip, from the tool or the shell", async () => {
    for (const rows of [
      (run: ReturnType<typeof session>) =>
        run.pre("Grep", { pattern: "round" }),
      (run: ReturnType<typeof session>) =>
        run.pre("Bash", { command: "grep -rn round src" }),
    ]) {
      const fixture = createKibiWorkspace();
      const run = session(fixture);
      expect(textOf(await rows(run))).toContain(ROW);
      expect(await run.pre("Grep", { pattern: "nothing-here" })).toEqual({});
      expect(
        await run.pre("Bash", { command: "grep -rn nothing-here src" }),
      ).toEqual({});
    }
  });

  test("a search of the knowledge base directory is a search, not a read of one knowledge base file", async () => {
    const fixture = createKibiWorkspace();
    const { pre } = session(fixture);
    const text = textOf(
      await pre("Bash", { command: "grep -rn nothing-here .kb" }),
    );
    expect(text).toContain("Kibi tip");
    expect(text).not.toContain(".kb/ holds Kibi-managed knowledge");
  });

  test("a search that shows rows is told apart in the decision's action", async () => {
    const fixture = createKibiWorkspace();
    const { pre } = session(fixture, "rows", {
      ...NO_FIRM_CONFIRM,
      KIBI_DIAGNOSTIC_MODE: "1",
    });
    await pre("Grep", { pattern: "round" });
    expect(usageRows(fixture).map((row) => row.hook_action)).toEqual([
      "read_snippet",
    ]);
  });

  test("a read of a linked document or an edit of one is not described as source", async () => {
    const fixture = createKibiWorkspace();
    write(fixture.root, "docs/rules.md", "# rules\n");
    write(
      fixture.root,
      ".kb/symbols.yaml",
      `${fs.readFileSync(path.join(fixture.root, ".kb/symbols.yaml"), "utf8")}  - id: SYM-rules
    title: rules
    sourceFile: docs/rules.md
    relationships:
      - type: implements
        target: REQ-checkout-rounding
`,
    );
    const { pre } = session(fixture);
    expect(
      await pre("Bash", { command: "sed -i s/rules/rule/ docs/rules.md" }),
    ).toEqual({});
  });

  test("a patch applied through the shell gets the notes of an edit", async () => {
    const { pre } = session(createKibiWorkspace());
    expect(
      textOf(
        await pre("Bash", {
          command:
            "apply_patch <<'EOF'\n*** Begin Patch\n*** Update File: src/checkout.ts\n@@\n-total\n+sum\n*** End Patch\nEOF",
        }),
      ),
    ).toContain("must keep true");
  });

  test("a shell script that puts its own edit back gets no edit notes", async () => {
    const { pre } = session(createKibiWorkspace());
    const edit = "sed -i s/total/sum/ src/checkout.ts";
    const undone = await pre("Bash", {
      command: `bash -c '${edit}; git checkout -- src/checkout.ts'`,
    });
    expect(textOf(undone) ?? "").not.toContain("must keep true");
    expect(
      textOf(await pre("Bash", { command: `bash -c '${edit}'` })),
    ).toContain("must keep true");
  });

  test("the rows of a file a command edits are not repeated as the rows of a read", async () => {
    const fixture = createKibiWorkspace();
    const { pre } = session(fixture);
    const first = textOf(
      await pre("Bash", { command: "sed -i s/total/sum/ src/checkout.ts" }),
    );
    expect(first).toContain("must keep true");
    expect(
      await pre("Bash", {
        command: "sed -i s/sum/total/ src/checkout.ts && cat src/checkout.ts",
      }),
    ).toEqual({});
  });

  test("a file a command edits gets the edit's notes, not the rows of a read of it", async () => {
    const fixture = createKibiWorkspace();
    write(
      fixture.root,
      "src/caller.ts",
      'import { computeTotal } from "./checkout.js";\nexport const total = computeTotal([1, 2]);\n',
    );
    const { pre } = session(fixture);
    expect(
      await pre("Bash", {
        command: "sed -i s/1/3/ src/caller.ts && cat src/caller.ts",
      }),
    ).toEqual({});
    expect(
      textOf(await pre("Bash", { command: "cat src/caller.ts" })),
    ).toContain(ROW);
  });

  test("a call from a subdirectory reads relative to it", async () => {
    const fixture = createKibiWorkspace();
    const { pre } = session(fixture);
    const output = await pre(
      "Bash",
      { command: "cat checkout.ts" },
      { cwd: path.join(fixture.root, "src") },
    );
    expect(textOf(output)).toContain(ROW);
  });
});

describe("Claude requirements written through the CLI", () => {
  test("a requirement written by the project-local CLI asks for a signoff view at stop", async () => {
    const fixture = createKibiWorkspace();
    const { post, stop } = session(fixture);
    await post("Bash", {
      command: `printf '%s\\n' '{"type":"req","id":"REQ-x"}' | npx --no-install kibi upsert --input -`,
    });
    expect(textOf(await stop())).toContain("run `kibi signoff`");
  });
});

describe("Claude session boundaries", () => {
  function staleSibling(fixture: Fixture, sessionId: string): string {
    const stateDir = sessionDir(
      workspaceDataDir(fixture.pluginData, fixture.root),
      sessionId,
    ) as string;
    const sibling = path.join(stateDir, "decision-guard", "old-session");
    fs.mkdirSync(sibling, { recursive: true });
    const marker = path.join(sibling, "rule-phrase");
    fs.writeFileSync(marker, "must");
    const past = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    fs.utimesSync(marker, past, past);
    fs.utimesSync(sibling, past, past);
    return sibling;
  }

  test("a session start sweeps the markers of sessions long untouched; a prompt does not", async () => {
    const fixture = createKibiWorkspace();
    const sibling = staleSibling(fixture, "boundary");
    const { call } = session(fixture, "boundary");
    await call({
      hook_event_name: "UserPromptSubmit",
      prompt: "Rename the button.",
    });
    expect(fs.existsSync(sibling)).toBe(true);
    await call({ hook_event_name: "SessionStart", source: "startup" });
    expect(fs.existsSync(sibling)).toBe(false);
  });

  test("a resumed session without an id keeps its state however long it idled", async () => {
    const fixture = createKibiWorkspace();
    const { call, post, stop } = session(fixture, "");
    await call({
      hook_event_name: "UserPromptSubmit",
      prompt: "Totals must never be negative.",
    });
    await post("Edit", { file_path: "src/checkout.ts" });
    const stateDir = sessionDir(
      workspaceDataDir(fixture.pluginData, fixture.root),
      "",
    ) as string;
    const past = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const age = (directory: string) => {
      for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        const target = path.join(directory, entry.name);
        if (entry.isDirectory()) age(target);
        fs.utimesSync(target, past, past);
      }
    };
    age(stateDir);
    await call({ hook_event_name: "SessionStart", source: "resume" });
    expect(textOf(await stop())).toContain(captureReminder("must"));
  });
});

describe("Claude edits of code that others import", () => {
  /** Unlinked files, bound only by a coordinate or not at all, imported by firm code. */
  function importedWorkspace() {
    const fixture = createKibiWorkspace();
    for (const name of ["helper", "extra", "more"]) {
      write(
        fixture.root,
        `src/${name}.ts`,
        `// checkout totals unchanged\nexport const ${name} = 1;\n`,
      );
    }
    write(
      fixture.root,
      "src/report.ts",
      'import { helper } from "./helper.js";\nimport { extra } from "./extra.js";\nimport { more } from "./more.js";\nexport const report = [helper, extra, more];\n',
    );
    write(
      fixture.root,
      ".kb/symbols.yaml",
      `${fs.readFileSync(path.join(fixture.root, ".kb/symbols.yaml"), "utf8")}  - id: SYM-report
    title: report
    sourceFile: src/report.ts
    relationships:
      - type: implements
        target: REQ-report-totals
`,
    );
    write(
      fixture.root,
      ".kb/requirements/REQ-report-totals.md",
      "---\nid: REQ-report-totals\ntitle: Reports show checkout totals unchanged\nstatus: open\n---\n",
    );
    return fixture;
  }
  const DOWNSTREAM = "Downstream consumers with firm requirements";

  test("a file Kibi already described says only what imports it, as the decision's action", async () => {
    const fixture = importedWorkspace();
    const { pre, post } = session(fixture, "down", {
      ...NO_FIRM_CONFIRM,
      KIBI_DIAGNOSTIC_MODE: "1",
    });
    await post("mcp__kibi__kb_query", { sourceFile: "src/more.ts" });
    const text = textOf(
      await pre("Edit", {
        file_path: "src/more.ts",
        old_string: "// checkout totals unchanged",
      }),
    );
    expect(text).toContain(DOWNSTREAM);
    expect(text).toContain("REQ-report-totals");
    expect(usageRows(fixture).map((row) => row.hook_action)).toContain(
      "edit_downstream_note",
    );
  });

  test("a file whose link was not indexed is said so once; the next one still gets what imports it", async () => {
    const fixture = importedWorkspace();
    write(
      fixture.root,
      ".kb/symbol-coordinates.yaml",
      `${fs.readFileSync(path.join(fixture.root, ".kb/symbol-coordinates.yaml"), "utf8")}  SYM-extra:
    sourceFile: src/extra.ts
    sourceLine: 1
    sourceEndLine: 1
  SYM-more:
    sourceFile: src/more.ts
    sourceLine: 1
    sourceEndLine: 1
`,
    );
    const { pre } = session(fixture, "down-unread", {
      ...NO_FIRM_CONFIRM,
      KIBI_DIAGNOSTIC_MODE: "1",
    });
    const first = textOf(
      await pre("Edit", {
        file_path: "src/extra.ts",
        old_string: "// checkout totals unchanged",
      }),
    );
    expect(first).toContain("could not read .kb/symbols.yaml");
    const second = textOf(
      await pre("Edit", {
        file_path: "src/more.ts",
        old_string: "// checkout totals unchanged",
      }),
    );
    expect(second).toContain(DOWNSTREAM);
    expect(second).not.toContain("could not read .kb/symbols.yaml");
    expect(usageRows(fixture).map((row) => row.hook_action)).toEqual([
      "edit_manifest_note",
      "edit_downstream_note",
    ]);
  });
});

describe("Claude firm edits are the retry of one tool's call", () => {
  test("a receipt lets through the retry by the same tool, not the same input under another", async () => {
    const fixture = createKibiWorkspace();
    const { call } = session(fixture, "firm", {});
    const raw = (toolName: string, toolInput: Record<string, unknown>) =>
      call({
        hook_event_name: "PreToolUse",
        tool_name: toolName,
        tool_input: toolInput,
      });
    const edit = { file_path: "src/checkout.ts", old_string: "let total = 0;" };
    const content = fs.readFileSync(
      path.join(fixture.root, "src/checkout.ts"),
      "utf8",
    );
    const lines = content.split("\n").length;
    const reviewed = firmEditCode(content, 1, lines, {
      path: "src/checkout.ts",
      stripFrom: 3,
    }) as FirmEditCode;
    const record = (recordedAt: string) => {
      const receipt = path.join(
        fixture.root,
        firmEditReceiptPath(
          "REQ-checkout-rounding",
          "src/checkout.ts",
          "computeTotal",
        ) as string,
      );
      fs.mkdirSync(path.dirname(receipt), { recursive: true });
      fs.writeFileSync(
        receipt,
        serializeFirmEditReceipt({
          version: FIRM_EDIT_RECEIPT_VERSION,
          requirementId: "REQ-checkout-rounding",
          sourceFile: "src/checkout.ts",
          symbol: "computeTotal",
          verdict: "keeps",
          note: "Still rounds to cents.",
          statementHash: firmEditStatementHash(
            "Totals round half up to two decimals.",
          ),
          codeHash: reviewed.hash,
          startLine: 1,
          endLine: lines,
          ...(reviewed.lines === lines ? {} : { codeLines: reviewed.lines }),
          ...(reviewed.stripFrom === 0
            ? {}
            : { stripFrom: reviewed.stripFrom }),
          recordedAt,
        }),
      );
    };
    expect(warned(await raw("Edit", edit))).toEqual(["REQ-checkout-rounding"]);
    record(new Date(Date.now() + 1000).toISOString());
    expect(warned(await raw("Edit", edit))).toEqual([]);
    expect(warned(await raw("MultiEdit", edit))).toEqual([
      "REQ-checkout-rounding",
    ]);
  });
});

/** A git workspace whose two files each implement a firm requirement. */
function twoFirmFiles(): Fixture {
  const fixture = createKibiWorkspace();
  fs.rmSync(path.join(fixture.root, ".git"), { recursive: true });
  write(
    fixture.root,
    ".kb/requirements/REQ-billing.md",
    "---\nid: REQ-billing\ntitle: Bills are issued monthly\nstatus: open\n---\n\nBills are issued monthly.\n",
  );
  write(
    fixture.root,
    "src/billing.ts",
    "// billing\n\nexport function bill(): number {\n  return 1;\n}\n",
  );
  write(
    fixture.root,
    ".kb/symbols.yaml",
    `${SYMBOLS_YAML}  - id: SYM-bill
    title: bill
    sourceFile: src/billing.ts
    relationships:
      - type: implements
        target: REQ-billing
`,
  );
  write(
    fixture.root,
    ".kb/symbol-coordinates.yaml",
    `${COORDINATES_YAML}  SYM-bill:
    sourceFile: src/billing.ts
    sourceLine: 3
    sourceEndLine: 5
`,
  );
  const git = (...args: string[]) =>
    spawnSync("git", ["-c", "user.email=a@b.c", "-c", "user.name=a", ...args], {
      cwd: fixture.root,
    });
  git("init", "-q");
  git("add", "-A");
  git("commit", "-qm", "init");
  return fixture;
}

/** A keeps receipt for computeTotal, recorded a second from now. */
function recordCheckoutReceipt(fixture: Fixture) {
  const content = fs.readFileSync(
    path.join(fixture.root, "src/checkout.ts"),
    "utf8",
  );
  const lines = content.split("\n").length;
  const reviewed = firmEditCode(content, 1, lines, {
    path: "src/checkout.ts",
    stripFrom: 3,
  }) as FirmEditCode;
  const receipt = path.join(
    fixture.root,
    firmEditReceiptPath(
      "REQ-checkout-rounding",
      "src/checkout.ts",
      "computeTotal",
    ) as string,
  );
  fs.mkdirSync(path.dirname(receipt), { recursive: true });
  fs.writeFileSync(
    receipt,
    serializeFirmEditReceipt({
      version: FIRM_EDIT_RECEIPT_VERSION,
      requirementId: "REQ-checkout-rounding",
      sourceFile: "src/checkout.ts",
      symbol: "computeTotal",
      verdict: "keeps",
      note: "Still rounds to cents.",
      statementHash: firmEditStatementHash(
        "Totals round half up to two decimals.",
      ),
      codeHash: reviewed.hash,
      startLine: 1,
      endLine: lines,
      ...(reviewed.lines === lines ? {} : { codeLines: reviewed.lines }),
      ...(reviewed.stripFrom === 0 ? {} : { stripFrom: reviewed.stripFrom }),
      recordedAt: new Date(Date.now() + 1000).toISOString(),
    }),
  );
}

/** The firm requirements a call's warning names, none when it warns of none. */
const warned = (output: {
  hookSpecificOutput?: {
    permissionDecision?: string;
    additionalContext?: string;
  };
}) => {
  // Nobody is asked: a firm edit is never put to the person by the hooks.
  expect(output.hookSpecificOutput?.permissionDecision).toBeUndefined();
  const context = output.hookSpecificOutput?.additionalContext ?? "";
  if (!context.includes("which implements a firm requirement")) return [];
  return [
    ...new Set(
      [...context.matchAll(/"requirementId":"(REQ-[^"]+)"/g)].map(
        (match) => match[1],
      ),
    ),
  ].sort();
};

describe("Claude firm warnings confirm only what they named", () => {
  const bash = { command: "sed -i 's/1/2/' src/checkout.ts src/billing.ts" };
  const editBilling = {
    file_path: "src/billing.ts",
    old_string: "return 2;",
    new_string: "return 3;",
  };

  test("a requirement whose own warning never preceded a landed edit is not confirmed by another's", async () => {
    const fixture = twoFirmFiles();
    const { pre, post } = session(fixture, "firm", {});
    // The command edits two firm files and warns about the first only.
    expect(warned(await pre("Bash", bash))).toEqual(["REQ-checkout-rounding"]);
    recordCheckoutReceipt(fixture);
    // With checkout reviewed, the retry warns about billing.
    expect(warned(await pre("Bash", bash))).toEqual(["REQ-billing"]);
    // A later warning names checkout only, and its edit goes ahead.
    expect(
      warned(
        await pre("Edit", {
          file_path: "src/checkout.ts",
          old_string: "let total = 0;",
          new_string: "let total = 0; ",
        }),
      ),
    ).toEqual(["REQ-checkout-rounding"]);
    expect(warned(await pre("Bash", bash))).toEqual(["REQ-checkout-rounding"]);
    await new Promise((resolve) => setTimeout(resolve, 50));
    for (const file of ["src/checkout.ts", "src/billing.ts"]) {
      const target = path.join(fixture.root, file);
      fs.writeFileSync(
        target,
        fs.readFileSync(target, "utf8").replace("1", "2"),
      );
    }
    await post("Bash", bash);
    // Billing was never named in a warning before an edit landed: its edit
    // is warned about again.
    expect(warned(await pre("Edit", editBilling))).toEqual(["REQ-billing"]);
  });

  test("a requirement a receipt let through keeps the warning of an earlier edit", async () => {
    const fixture = twoFirmFiles();
    const { pre, post } = session(fixture, "firm", {});
    const editFresh = {
      file_path: "src/billing.ts",
      old_string: "return 1;",
      new_string: "return 3;",
    };
    // Two calls are warned about at once: an edit of billing, then a command
    // that edits both files and warns about checkout.
    expect(warned(await pre("Edit", editFresh))).toEqual(["REQ-billing"]);
    expect(warned(await pre("Bash", bash))).toEqual(["REQ-checkout-rounding"]);
    // The edit of billing lands; that confirms billing, so its retry is not
    // warned about again.
    await post("Edit", editFresh);
    expect(warned(await pre("Edit", editFresh))).toEqual([]);
  });
});

describe("Claude shell writes under the knowledge directory", () => {
  test("a symbol located under .kb gets the warning against editing it, not a firm-edit snippet", async () => {
    const fixture = createKibiWorkspace();
    write(fixture.root, ".kb/hooks/check.sh", "echo hi\n");
    write(
      fixture.root,
      ".kb/symbols.yaml",
      `${SYMBOLS_YAML}  - id: SYM-kbhook
    title: check hook
    sourceFile: .kb/hooks/check.sh
    relationships:
      - type: implements
        target: REQ-checkout-rounding
`,
    );
    const { pre } = session(fixture, "kbwrite");
    const context = textOf(
      await pre("Bash", { command: "sed -i 's/hi/ho/' .kb/hooks/check.sh" }),
    );
    expect(context).toContain(".kb/ holds Kibi-managed knowledge");
    expect(context).not.toContain("REQ-checkout-rounding");
  });
});
