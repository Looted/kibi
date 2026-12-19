import { afterEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  captureReminder,
  ruleCaptureTemplate,
  rulePromptNote,
} from "@getkibi/agent-core/decision-guard";
import {
  createDecisionHooks,
  decisionStateDir,
  guardedChangeWarning,
  messageText,
  toolReads,
} from "../src/decision-hooks";

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

function tempRoot(prefix: string): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  roots.push(root);
  return root;
}

function write(root: string, relative: string, content: string): void {
  const target = path.join(root, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

const requirement = (id: string, title: string, extra = "") =>
  `---\nid: ${id}\ntitle: ${title}\nstatus: open\n${extra}origin:\n  kind: human\n  recorded_at: '2026-10-01T00:00:00Z'\n---\n`;

/**
 * computeTotal (line 1 of src/checkout.ts) implements a firm rule; `helper`
 * (line 3) implements none. src/other.ts and README.md implement nothing.
 */
function workspace(): string {
  const root = tempRoot("kibi-opencode-decisions-mut-");
  write(root, ".kb/manifest.json", "{}\n");
  write(
    root,
    ".kb/symbols.yaml",
    [
      "symbols:",
      "  - id: SYM-computeTotal",
      "    title: computeTotal",
      "    sourceFile: src/checkout.ts",
      "    relationships:",
      "      - type: implements",
      "        target: REQ-checkout-rounding",
      "  - id: SYM-helper",
      "    title: helper",
      "    sourceFile: src/checkout.ts",
      "",
    ].join("\n"),
  );
  write(
    root,
    ".kb/symbol-coordinates.yaml",
    "coordinates:\n  SYM-computeTotal:\n    sourceLine: 1\n    sourceEndLine: 1\n  SYM-helper:\n    sourceLine: 3\n    sourceEndLine: 3\n",
  );
  write(
    root,
    ".kb/requirements/REQ-checkout-rounding.md",
    requirement("REQ-checkout-rounding", "Checkout totals round to cents"),
  );
  write(
    root,
    ".kb/requirements/REQ-floor.md",
    requirement("REQ-floor", "Floor", "required_evidence: tested\n"),
  );
  write(
    root,
    "src/checkout.ts",
    "export const computeTotal = 1;\n\nexport const helper = 2;\n",
  );
  write(root, "src/other.ts", "export const other = 1;\n");
  write(root, "README.md", "# readme\n");
  write(root, "package.json", `${JSON.stringify({ name: "app" })}\n`);
  return root;
}

function hooks(
  root: string,
  options: { env?: NodeJS.ProcessEnv; prompt?: boolean } = {},
) {
  const prompts: [string, string][] = [];
  const stateRoot = tempRoot("kibi-opencode-state-");
  const make = (env?: NodeJS.ProcessEnv) =>
    createDecisionHooks({
      workspaceRoot: root,
      stateRoot,
      env: env ?? options.env ?? {},
      ...(options.prompt === false
        ? {}
        : {
            prompt: async (sessionId, text) => {
              prompts.push([sessionId, text]);
            },
          }),
    });
  return {
    decisions: make(),
    /** A second instance over the same markers, as a restarted process has. */
    again: make,
    prompts,
    /** Where the session markers of other sessions are kept. */
    stateDir: path.join(decisionStateDir(root, stateRoot), "decision-guard"),
  };
}

const text = (value: string) => [{ type: "text", text: value }];
const RULE = "Guests should never see totals.";
const checkout = (root: string) => path.join(root, "src/checkout.ts");
const other = (root: string) => path.join(root, "src/other.ts");

describe("decisionStateDir", () => {
  test("is the user's temp directory, per user, then decisions and the workspace's hash", () => {
    const key = createHash("sha256").update(path.resolve("/w/a")).digest("hex");
    expect(decisionStateDir("/w/a")).toBe(
      path.join(
        os.tmpdir(),
        `kibi-opencode-${process.getuid?.()}`,
        "decisions",
        key,
      ),
    );
    expect(decisionStateDir("/w/a", "/s")).toBe(
      path.join("/s", "decisions", key),
    );
  });

  test("falls back to a shared name where the host has no user id", () => {
    const original = process.getuid;
    (process as { getuid?: unknown }).getuid = undefined;
    try {
      expect(decisionStateDir("/w/a")).toStartWith(
        path.join(os.tmpdir(), "kibi-opencode-user", "decisions"),
      );
    } finally {
      process.getuid = original;
    }
  });
});

describe("messageText", () => {
  test("keeps only text parts whose text is a string", () => {
    expect(
      messageText([
        undefined,
        "text",
        7,
        { type: "text", text: 5 },
        { type: "text" },
        { type: "text", text: "kept" },
      ]),
    ).toBe("kept");
  });
});

describe("firm requirement edits through each OpenCode edit tool", () => {
  test.each(["edit", "write", "patch", "apply_patch", "multiedit"])(
    "%s of firm code is stopped",
    (tool) => {
      const root = workspace();
      const { decisions } = hooks(root);
      expect(() =>
        decisions.beforeTool(tool, "s1", { filePath: checkout(root) }),
      ).toThrow("which implements a firm requirement");
    },
  );

  test("a relative path, and a path outside the workspace", () => {
    const root = workspace();
    const { decisions } = hooks(root);
    expect(() =>
      decisions.beforeTool("edit", "s1", { filePath: "src/checkout.ts" }),
    ).toThrow("which implements a firm requirement");
    for (const tool of ["edit", "write"]) {
      expect(() =>
        decisions.beforeTool(tool, "s2", { filePath: "/outside/x.ts" }),
      ).not.toThrow();
      expect(
        decisions.afterTool(tool, "s2", { filePath: "/outside/x.ts" }),
      ).toBeUndefined();
    }
  });

  test("the later path of a multi-file edit is checked, and so is the first", () => {
    const root = workspace();
    const floor = ".kb/requirements/REQ-floor.md";
    for (const paths of [
      [other(root), floor],
      [floor, other(root)],
    ]) {
      const { decisions } = hooks(root);
      const args = {
        path: paths,
        oldString: "required_evidence: tested",
        newString: "required_evidence: asserted",
      };
      expect(() => decisions.beforeTool("edit", "s1", args)).not.toThrow();
      expect(decisions.afterTool("edit", "s1", args)).toContain(
        "lowers the evidence REQ-floor must reach",
      );
    }
  });

  test("an edit away from the firm symbol is not stopped, one inside it names the symbol", () => {
    const root = workspace();
    const { decisions } = hooks(root);
    expect(() =>
      decisions.beforeTool("edit", "s1", {
        filePath: checkout(root),
        oldString: "export const helper = 2;",
        newString: "export const helper = 3;",
      }),
    ).not.toThrow();
    expect(() =>
      decisions.beforeTool("edit", "s1", {
        filePath: checkout(root),
        oldString: "export const computeTotal = 1;",
        newString: "export const computeTotal = 2;",
      }),
    ).toThrow("this edit changes computeTotal in src/checkout.ts,");
  });

  test("files that are not source do not start a session or stop anything", () => {
    const root = workspace();
    const { decisions, stateDir } = hooks(root);
    fs.mkdirSync(path.join(stateDir, "leftover"), { recursive: true });
    expect(() =>
      decisions.beforeTool("edit", "s1", {
        filePath: path.join(root, "README.md"),
      }),
    ).not.toThrow();
    expect(fs.existsSync(path.join(stateDir, "leftover"))).toBe(true);
  });

  test("an edit tool's own command field is not run as a shell call", () => {
    const root = workspace();
    const { decisions } = hooks(root);
    expect(() =>
      decisions.beforeTool("edit", "s1", {
        filePath: other(root),
        command: "sed -i s/1/2/ src/checkout.ts",
      }),
    ).not.toThrow();
    expect(() =>
      decisions.beforeTool("read", "s1", {
        command: "sed -i s/1/2/ src/checkout.ts",
      }),
    ).not.toThrow();
  });

  test("the downstream notice follows the firm notice on its own line", () => {
    const root = workspace();
    write(
      root,
      "src/report.ts",
      'import { computeTotal } from "./checkout.js";\nexport const report = computeTotal;\n',
    );
    write(
      root,
      ".kb/symbols.yaml",
      `${fs.readFileSync(path.join(root, ".kb/symbols.yaml"), "utf8")}  - id: SYM-report\n    title: report\n    sourceFile: src/report.ts\n    relationships:\n      - type: implements\n        target: REQ-report-totals\n`,
    );
    write(
      root,
      ".kb/requirements/REQ-report-totals.md",
      requirement("REQ-report-totals", "Reports show totals"),
    );
    const { decisions } = hooks(root);
    let message = "";
    try {
      decisions.beforeTool("write", "s1", { filePath: checkout(root) });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/\nDownstream consumers with firm requirements:/);
    // Without a downstream consumer the notice has no trailing part.
    const alone = hooks(workspace()).decisions;
    expect(() =>
      alone.beforeTool("write", "s1", { filePath: "src/checkout.ts" }),
    ).toThrow(/statement>"\}\]\}$/);
  });
});

describe("guarded changes through the shell tools", () => {
  const init = { command: "kibi init --level remember" };

  test.each(["bash", "shell", "Bash"])(
    "%s changing the Kibi level warns once",
    (tool) => {
      const root = workspace();
      const stopped = new Set<string>();
      const notice = guardedChangeWarning(root, stopped, tool, "s1", init);
      expect(notice).toContain("changes the Kibi level");
      expect(
        guardedChangeWarning(root, stopped, tool, "s1", init),
      ).toBeUndefined();
    },
  );

  test("another tool carrying a command is not a shell call", () => {
    const root = workspace();
    expect(
      guardedChangeWarning(root, new Set(), "read", "s1", init),
    ).toBeUndefined();
  });

  test("a shell call writing firm code in place is stopped, named by either shell tool", () => {
    const root = workspace();
    for (const tool of ["bash", "shell"]) {
      const { decisions } = hooks(root);
      expect(() =>
        decisions.beforeTool(tool, "s1", {
          command: "sed -i s/1/2/ src/checkout.ts",
        }),
      ).toThrow("which implements a firm requirement");
    }
  });
});

describe("session start", () => {
  test("a session is started the first time it is seen, and once", () => {
    const root = workspace();
    const { decisions, stateDir } = hooks(root);
    fs.mkdirSync(stateDir, { recursive: true });
    const leftover = path.join(stateDir, "leftover");
    fs.mkdirSync(leftover);
    decisions.chatMessage("s1", text(RULE));
    expect(fs.existsSync(leftover)).toBe(false);
    // The same session again starts nothing: what was left since stays.
    fs.mkdirSync(leftover);
    decisions.chatMessage("s1", text("and again, please"));
    expect(fs.existsSync(leftover)).toBe(true);
    // Another session is started in its own right.
    decisions.chatMessage("s2", text("and another, please"));
    expect(fs.existsSync(leftover)).toBe(false);
  });

  test("a message with no text starts no session", () => {
    const root = workspace();
    const { decisions, stateDir } = hooks(root);
    fs.mkdirSync(path.join(stateDir, "leftover"), { recursive: true });
    for (const parts of [text(""), text("  \n "), undefined, []])
      decisions.chatMessage("s1", parts);
    expect(fs.existsSync(path.join(stateDir, "leftover"))).toBe(true);
  });

  test("a call without a session id starts afresh in a new process", () => {
    const root = workspace();
    const first = hooks(root);
    first.decisions.chatMessage(undefined, text(RULE));
    const edit = { filePath: other(root) };
    // The same process still holds the rule's note.
    expect(first.again().afterTool("edit", undefined, edit)).toBeUndefined();
  });

  test("a tool call with no tool name starts no session", () => {
    const root = workspace();
    const { decisions, stateDir } = hooks(root);
    fs.mkdirSync(path.join(stateDir, "leftover"), { recursive: true });
    expect(decisions.afterTool(undefined, "s1", {})).toBeUndefined();
    expect(fs.existsSync(path.join(stateDir, "leftover"))).toBe(true);
  });
});

describe("the notes after a tool call", () => {
  test("a sentence that restates a recorded requirement is no rule to capture", () => {
    const root = workspace();
    const { decisions } = hooks(root, {
      env: { KIBI_CONFIRM_FIRM_EDITS: "0" },
    });
    decisions.chatMessage("s1", text("Checkout totals must round to cents."));
    expect(
      decisions.afterTool("edit", "s1", { filePath: other(root) }),
    ).toBeUndefined();
  });

  test("a message that states no rule leaves no note, and a rule's note and template are joined by a blank line", () => {
    const root = workspace();
    const { decisions } = hooks(root, {
      env: { KIBI_CONFIRM_FIRM_EDITS: "0" },
    });
    decisions.chatMessage("s1", text("Please rename the helper."));
    expect(
      decisions.afterTool("edit", "s1", { filePath: other(root) }),
    ).toBeUndefined();
    decisions.chatMessage(
      "s2",
      text("Totals must not be rounded, because refunds drift."),
    );
    expect(decisions.afterTool("edit", "s2", { filePath: other(root) })).toBe(
      [
        rulePromptNote("must not", "because refunds drift"),
        ruleCaptureTemplate("must not", "because refunds drift"),
      ].join("\n\n"),
    );
  });

  test("the rule's note, its template and the requirement rows of a read are separate parts", () => {
    const root = workspace();
    const { decisions } = hooks(root, {
      env: { KIBI_CONFIRM_FIRM_EDITS: "0" },
    });
    decisions.chatMessage("s1", text(RULE));
    const note =
      decisions.afterTool("bash", "s1", {
        command: "sed -i s/1/2/ src/other.ts && cat src/checkout.ts",
      }) ?? "";
    const parts = note.split("\n\nKibi");
    expect(parts.length).toBeGreaterThanOrEqual(3);
    expect(note).toContain("\n\nKibi requirements linked to the code in view:");
  });

  test("a requirement edit is judged by any of its paths, a read marks nothing", async () => {
    const root = workspace();
    {
      const { decisions, prompts } = hooks(root);
      decisions.chatMessage("s1", text(RULE));
      decisions.afterTool("edit", "s1", {
        path: [path.join(root, "README.md"), other(root)],
      });
      await decisions.sessionIdle("s1");
      expect(prompts).toEqual([["s1", captureReminder("should never")]]);
    }
    {
      const { decisions, prompts } = hooks(root);
      decisions.chatMessage("s1", text(RULE));
      decisions.afterTool("read", "s1", { filePath: "src/other.ts" });
      await decisions.sessionIdle("s1");
      expect(prompts).toEqual([]);
    }
  });

  test("only a requirement write asks for signoff, and only a shell tool's CLI call counts as a record", async () => {
    const root = workspace();
    {
      const { decisions, prompts } = hooks(root);
      decisions.afterTool("write", "s1", { filePath: other(root) });
      decisions.afterTool("kibi_kb_upsert", "s1", {
        type: "fact",
        id: "FACT-x",
        properties: {},
      });
      await decisions.sessionIdle("s1");
      expect(prompts).toEqual([]);
    }
    {
      const { decisions, prompts } = hooks(root);
      decisions.chatMessage("s1", text(RULE));
      decisions.afterTool("write", "s1", { filePath: other(root) });
      decisions.afterTool("read", "s1", {
        command: "printf '{}' | npx --no-install kibi record --input -",
      });
      await decisions.sessionIdle("s1");
      expect(prompts).toEqual([["s1", captureReminder("should never")]]);
    }
  });
});

describe("idle", () => {
  test("a hook with no prompt function, or no session, sends nothing and starts nothing", async () => {
    const root = workspace();
    const quiet = hooks(root, { prompt: false });
    quiet.decisions.chatMessage("s1", text(RULE));
    quiet.decisions.afterTool("write", "s1", { filePath: other(root) });
    await expect(quiet.decisions.sessionIdle("s1")).resolves.toBeUndefined();
    const loud = hooks(root);
    fs.mkdirSync(path.join(loud.stateDir, "leftover"), { recursive: true });
    await loud.decisions.sessionIdle(undefined);
    expect(fs.existsSync(path.join(loud.stateDir, "leftover"))).toBe(true);
    expect(loud.prompts).toEqual([]);
  });
});

describe("toolReads", () => {
  test("ignores arguments of the wrong type", () => {
    const root = workspace();
    const absolute = checkout(root);
    expect(toolReads(root, "read", { filePath: 5, path: 7 })).toEqual({
      reads: [],
    });
    expect(
      toolReads(root, "read", { filePath: absolute, offset: "5" }),
    ).toEqual({ reads: [{ absolute, directory: false }] });
    expect(toolReads(root, "read", { filePath: absolute, limit: "3" })).toEqual(
      { reads: [{ absolute, directory: false }] },
    );
    expect(
      "admits" in toolReads(root, "grep", { pattern: "x", include: 5 }),
    ).toBe(false);
    expect(
      "admits" in toolReads(root, "grep", { pattern: "x", include: "*.ts" }),
    ).toBe(true);
  });

  test("only the shell tools read what a command names", () => {
    const root = workspace();
    expect(toolReads(root, "glob", { command: "cat src/checkout.ts" })).toEqual(
      { reads: [] },
    );
    expect(
      toolReads(root, "bash", { command: "cat src/checkout.ts" }).reads,
    ).toHaveLength(1);
  });

  test("a call that reads nothing does not load the knowledge index", () => {
    const root = workspace();
    const { decisions, stateDir } = hooks(root);
    const cached = () =>
      fs.existsSync(path.dirname(stateDir))
        ? fs
            .readdirSync(path.dirname(stateDir), { recursive: true })
            .map(String)
            .filter((name) => path.basename(name) === "knowledge-index.json")
        : [];
    expect(decisions.afterTool("todowrite", "s1", {})).toBeUndefined();
    expect(cached()).toEqual([]);
    decisions.afterTool("read", "s1", { filePath: "src/checkout.ts" });
    expect(cached()).toHaveLength(1);
  });

  test("rows are shown for source files only", () => {
    const root = workspace();
    write(
      root,
      ".kb/symbols.yaml",
      `${fs.readFileSync(path.join(root, ".kb/symbols.yaml"), "utf8")}  - id: SYM-doc\n    title: doc\n    sourceFile: docs/guide.md\n    relationships:\n      - type: implements\n        target: REQ-checkout-rounding\n`,
    );
    write(root, "docs/guide.md", "# guide\n");
    const { decisions } = hooks(root);
    expect(
      decisions.afterTool("read", "s1", { filePath: "docs/guide.md" }),
    ).toBeUndefined();
    expect(
      decisions.afterTool("read", "s1", { filePath: "src/checkout.ts" }),
    ).toContain("REQ-checkout-rounding");
  });
});
