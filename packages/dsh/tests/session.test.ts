import { describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { assumeOnFirmRequirement } from "../../../test/host-matrix/workspace";
import { KibiSession, defaultStateDir } from "../src/session.js";
import { normalizeToolCall } from "../src/tool-calls.js";
import {
  createKibiWorkspace,
  makeTempDir,
  write,
} from "./workspace-fixture.js";

function open(
  root: string,
  env: NodeJS.ProcessEnv = {},
  stateDir = makeTempDir("kibi-dsh-state-"),
): KibiSession {
  return new KibiSession({
    workspaceRoot: root,
    sessionId: "session-1",
    stateDir,
    env,
  });
}

const ok = { failed: false };

describe("normalizeToolCall", () => {
  test("reads the dsh file tools and their line windows", () => {
    expect(normalizeToolCall("read", { file_path: "a.ts" })).toEqual({
      kind: "read",
      filePath: "a.ts",
    });
    expect(
      normalizeToolCall("read", { file_path: "a.ts", offset: 4, limit: 2 }),
    ).toMatchObject({ focus: [{ start: 4, end: 5 }] });
    expect(
      normalizeToolCall("read", { file_path: "a.ts", offset: 4 }),
    ).toMatchObject({ focus: [{ start: 4, end: Number.MAX_SAFE_INTEGER }] });
    expect(
      normalizeToolCall("read", { file_path: "a.ts", limit: 2 }),
    ).toMatchObject({ focus: [{ start: 1, end: 2 }] });
    expect(
      normalizeToolCall("grep", { pattern: "x", include: "*.ts" }),
    ).toEqual({ kind: "search", pattern: "x", path: undefined, glob: "*.ts" });
    expect(normalizeToolCall("write", { file_path: "a.ts" })).toMatchObject({
      kind: "edit",
      toolName: "Write",
    });
    expect(normalizeToolCall("edit", { file_path: "a.ts" })).toMatchObject({
      kind: "edit",
      toolName: "Edit",
    });
  });

  test("translates str_replace_editor, apply_patch and the shells", () => {
    const view = (view_range?: number[]) =>
      normalizeToolCall("str_replace_editor", {
        command: "view",
        path: "/w/a.ts",
        view_range,
      });
    expect(view()).toEqual({ kind: "read", filePath: "/w/a.ts" });
    expect(view([2, 6])).toMatchObject({ focus: [{ start: 2, end: 6 }] });
    expect(view([2, -1])).toMatchObject({
      focus: [{ start: 2, end: Number.MAX_SAFE_INTEGER }],
    });
    expect(
      normalizeToolCall("str_replace_editor", {
        command: "create",
        path: "/w/a.ts",
        file_text: "x",
      }),
    ).toMatchObject({ toolName: "Write", toolInput: { content: "x" } });
    expect(
      normalizeToolCall("str_replace_editor", {
        command: "str_replace",
        path: "/w/a.ts",
        old_str: "a",
      }),
    ).toMatchObject({
      toolName: "Edit",
      toolInput: { old_string: "a", new_string: "" },
    });
    expect(
      normalizeToolCall("apply_patch", { input: "*** Begin Patch" }),
    ).toEqual({ kind: "patch", patch: "*** Begin Patch" });
    expect(
      normalizeToolCall("pwsh", { command: "ls", workdir: "src" }),
    ).toEqual({ kind: "shell", command: "ls", cwd: "src" });
  });

  test("leaves unknown tools and incomplete calls alone", () => {
    for (const [name, args] of [
      ["todo_write", {}],
      ["read", undefined],
      ["write", {}],
      ["edit", {}],
      ["str_replace_editor", { command: "view" }],
      ["apply_patch", {}],
      ["bash", { command: "" }],
    ] as const) {
      expect(normalizeToolCall(name, args)).toEqual({ kind: "other" });
    }
  });
});

describe("KibiSession", () => {
  test("carries the plugin offer in the first brief, once per release", () => {
    const root = createKibiWorkspace();
    fs.rmSync(path.join(root, ".git"), { recursive: true, force: true });
    write(root, "src/Button.tsx", [""]);
    execFileSync("git", ["init", "-q"], { cwd: root });
    execFileSync("git", ["add", "."], { cwd: root });
    expect(open(root).brief()).toContain("- @getkibi/plugin-ui (");
    expect(open(root).brief()).not.toContain("@getkibi/plugin-ui");
  });

  test("opens with the shared brief and names a newer knowledge base instead", () => {
    const root = createKibiWorkspace();
    expect(open(root).brief()).toContain(
      "Kibi records requirements, decisions and their reasons.",
    );
    expect(open(root).brief()).toContain("mcp__kibi__kb_*");

    const newer = createKibiWorkspace({ schemaVersion: 9999 });
    const session = open(newer);
    expect(session.brief()).toContain("9999");
    expect(session.promptNote("From now on never do x.")).toBeUndefined();
    expect(
      session.beforeTool("write", { file_path: "src/checkout.ts" }, newer),
    ).toBeUndefined();
    expect(
      session.afterTool("read", { file_path: "src/checkout.ts" }, ok, newer),
    ).toBeUndefined();
    expect(session.stopReminder()).toBeUndefined();
    expect(session.waitingNote()).toBeUndefined();
  });

  test("notes a shell write before it runs", () => {
    const root = createKibiWorkspace();
    const note = open(root).beforeTool(
      "bash",
      { command: "echo x > src/checkout.ts" },
      root,
    );
    expect(note).toContain("REQ-checkout-rounding");
    expect(note).toContain("kb_review_firm_edit");
  });

  test("notes a prompt that states a rule, and no other", () => {
    const session = open(createKibiWorkspace());
    expect(session.promptNote("Please fix the typo")).toBeUndefined();
    expect(
      session.promptNote("From now on, never round down, because of tax."),
    ).toContain("reads as a rule");
  });

  test("shows the requirement behind read, searched and shell-read code once", () => {
    for (const [name, args] of [
      ["read", { file_path: "src/checkout.ts" }],
      ["grep", { pattern: "roundTotal", path: "src", include: "*.ts" }],
      ["grep", { pattern: "roundTotal", path: "src/checkout.ts" }],
      ["bash", { command: "cat src/checkout.ts" }],
    ] as const) {
      const root = createKibiWorkspace();
      const session = open(root);
      expect(session.afterTool(name, args, ok, root)).toContain(
        "REQ-checkout-rounding",
      );
      expect(session.afterTool(name, args, ok, root)).toBeUndefined();
      // A compaction drops the context, so the row is due again.
      session.contextCompacted();
      expect(session.afterTool(name, args, ok, root)).toContain(
        "REQ-checkout-rounding",
      );
    }
  });

  test("says nothing about reads that open nothing", () => {
    const root = createKibiWorkspace();
    const session = open(root);
    for (const [name, args] of [
      ["read", { file_path: "src/missing.ts" }],
      ["grep", {}],
      ["bash", { command: "true" }],
      ["todo_write", {}],
    ] as const) {
      expect(session.afterTool(name, args, ok, root)).toBeUndefined();
    }
  });

  test("says before an edit what must stay true and that the rule is firm", () => {
    const root = createKibiWorkspace();
    const session = open(root);
    const edit = {
      file_path: "src/checkout.ts",
      old_string: "amount * 100",
      new_string: "amount * 1000",
    };
    const note = session.beforeTool("edit", edit, root);
    expect(note).toContain("REQ-checkout-rounding");
    expect(note).toContain("firm");
    expect(note).toContain("kb_review_firm_edit");
    expect(session.beforeTool("edit", edit, root)).toBeUndefined();
  });

  test("keeps the firm notice off when it is opted out or only a comment dies", () => {
    const root = createKibiWorkspace();
    const write_ = { file_path: "src/checkout.ts", content: "x" };
    expect(
      open(root, { KIBI_CONFIRM_FIRM_EDITS: "0" }).beforeTool(
        "write",
        write_,
        root,
      ),
    ).not.toContain("kb_review_firm_edit");
    write(root, "src/checkout.ts", [
      "// implements REQ-checkout-rounding",
      "export function roundTotal(amount: number): number {",
      "  return amount;",
      "}",
    ]);
    expect(
      open(root).beforeTool(
        "edit",
        {
          file_path: "src/checkout.ts",
          old_string: "// implements REQ-checkout-rounding\n",
          new_string: "",
        },
        root,
      ) ?? "",
    ).not.toContain("kb_review_firm_edit");
  });

  test("names an edited source file that no requirement owns", () => {
    const root = createKibiWorkspace();
    expect(
      open(root).beforeTool(
        "write",
        { file_path: "src/unowned.ts", content: "x" },
        root,
      ),
    ).toContain("src/unowned.ts");
    // A test file no requirement names earns no note.
    expect(
      open(root).beforeTool(
        "write",
        { file_path: "tests/checkout.test.ts", content: "x" },
        root,
      ),
    ).toBeUndefined();
  });

  test("warns about a direct write of the knowledge base, never denies", () => {
    const root = createKibiWorkspace();
    expect(
      open(root).beforeTool(
        "write",
        { file_path: ".kb/requirements/REQ-x.md", content: "x" },
        root,
      ),
    ).toContain("Kibi-managed");
  });

  test("notes a level change as the person's decision", () => {
    const root = createKibiWorkspace();
    write(root, "package.json", ['{ "kibi": { "level": "test" } }']);
    const session = open(root);
    const lower = {
      file_path: "package.json",
      old_string: '"test"',
      new_string: '"remember"',
    };
    expect(session.beforeTool("edit", lower, root)).toContain("Kibi level");
    expect(session.beforeTool("edit", lower, root) ?? "").not.toContain(
      "Kibi level",
    );
    expect(
      open(root).beforeTool(
        "bash",
        { command: "npx kibi init --level remember" },
        root,
      ),
    ).toContain("Kibi level");
    expect(
      open(root).beforeTool(
        "mcp__kibi__kb_upsert",
        { type: "req", id: "REQ-x" },
        root,
      ),
    ).toBeUndefined();
    expect(
      open(root).beforeTool(
        "write",
        { file_path: "/elsewhere/a.ts", content: "x" },
        root,
      ),
    ).toBeUndefined();
  });

  test("gives the capture template on the first source edit after a stated rule", () => {
    const root = createKibiWorkspace();
    const session = open(root);
    session.promptNote("From now on, never round down.");
    const args = { file_path: "src/unowned.ts", content: "x" };
    expect(session.afterTool("write", args, ok, root)).toContain("kb_record");
    expect(session.afterTool("write", args, ok, root)).toBeUndefined();
  });

  test("reminds once before the turn ends, about unrecorded and unchecked work", () => {
    const root = createKibiWorkspace();
    const session = open(root);
    expect(session.stopReminder()).toBeUndefined();
    session.afterTool("edit", { file_path: "src/checkout.ts" }, ok, root);
    const reminder = session.stopReminder();
    expect(reminder).toContain("recorded nothing");
    expect(reminder).toContain("src/checkout.ts");
    session.afterTool("edit", { file_path: "src/unowned.ts" }, ok, root);
    expect(session.stopReminder()).toBeUndefined();
  });

  test("tracks patches and shell writes, and not a failed edit", () => {
    const root = createKibiWorkspace();
    const failed = open(root);
    failed.afterTool(
      "write",
      { file_path: "src/checkout.ts" },
      { failed: true },
      root,
    );
    expect(failed.stopReminder()).toBeUndefined();

    const patched = open(root);
    patched.afterTool(
      "apply_patch",
      {
        input:
          "*** Begin Patch\n*** Update File: src/checkout.ts\n*** End Patch",
      },
      ok,
      root,
    );
    expect(patched.stopReminder()).toContain("src/checkout.ts");

    const shell = open(root);
    shell.afterTool(
      "bash",
      { command: "sed -i s/a/b/ checkout.ts", workdir: "src" },
      { failed: false, exitCode: 0 },
      root,
    );
    expect(shell.stopReminder()).toContain("src/checkout.ts");
  });

  test("a Kibi check acknowledges the edit; a record and its signoff are followed up", () => {
    const root = createKibiWorkspace();
    const session = open(root);
    session.afterTool("edit", { file_path: "src/checkout.ts" }, ok, root);
    session.afterTool(
      "mcp__kibi__kb_record",
      { statement: "Never round down", saidBy: "user" },
      ok,
      root,
    );
    session.afterTool("mcp__kibi__kb_check", { changed: true }, ok, root);
    const reminder = session.stopReminder();
    expect(reminder).toContain("signoff");
    expect(reminder).not.toContain("impact check");
  });

  test("an open assumption is asked about instead of a signoff view", () => {
    const root = createKibiWorkspace();
    assumeOnFirmRequirement(root);
    const session = open(root);
    session.afterTool(
      "mcp__kibi__kb_record",
      { statement: "Never round down", saidBy: "user" },
      ok,
      root,
    );
    const reminder = session.stopReminder();
    expect(reminder).toContain("Should totals round down?");
    expect(reminder).not.toContain("kibi signoff");
  });

  test("counts a CLI record, and ignores a failed or dry-run write", () => {
    const root = createKibiWorkspace();
    const recorded = open(root);
    recorded.afterTool("edit", { file_path: "src/checkout.ts" }, ok, root);
    recorded.afterTool(
      "bash",
      {
        command: "npx --no-install kibi record --statement 'x' --said-by user",
      },
      ok,
      root,
    );
    expect(recorded.stopReminder()).not.toContain("recorded nothing");

    const dry = open(root);
    dry.afterTool("edit", { file_path: "src/checkout.ts" }, ok, root);
    dry.afterTool(
      "mcp__kibi__kb_upsert",
      { type: "req", id: "REQ-x", dryRun: true },
      ok,
      root,
    );
    dry.afterTool(
      "mcp__kibi__kb_record",
      { statement: "x", saidBy: "user" },
      { failed: true },
      root,
    );
    expect(dry.stopReminder()).toContain("recorded nothing");

    // A delete changes the knowledge base without recording a decision.
    const deleted = open(root);
    deleted.afterTool("edit", { file_path: "src/checkout.ts" }, ok, root);
    deleted.afterTool("mcp__kibi__kb_delete", { id: "REQ-x" }, ok, root);
    expect(deleted.stopReminder()).toContain("recorded nothing");
  });

  test("keeps its markers in a per-user directory by default", () => {
    expect(path.basename(defaultStateDir())).toStartWith("kibi-dsh-");
    const root = createKibiWorkspace();
    const session = new KibiSession({
      workspaceRoot: root,
      sessionId: `default-${path.basename(root)}`,
    });
    expect(session.brief()).toContain("Kibi");
    expect(fs.existsSync(path.join(root, ".kb"))).toBe(true);
  });
});

describe("a pull request while an assumption is open", () => {
  const CREATE = { command: "gh pr create --fill" };

  test("is refused with the question, and only then", () => {
    const root = createKibiWorkspace();
    const session = open(root);
    expect(session.pullRequestRefusal("bash", CREATE)).toBeUndefined();
    assumeOnFirmRequirement(root);
    const refusal = session.pullRequestRefusal("bash", CREATE);
    expect(refusal).toContain("Should totals round down?");
    expect(refusal).toContain("Keep rounding up.");
    expect(refusal).toContain("undo the uncommitted edit");
    expect(
      session.pullRequestRefusal("mcp__github__update_pull_request", {
        draft: false,
      }),
    ).toContain("Should totals round down?");
    expect(
      session.pullRequestRefusal("bash", { command: "gh pr view 4" }),
    ).toBeUndefined();
  });

  test("is not judged in a knowledge base a newer Kibi wrote", () => {
    const root = createKibiWorkspace({ schemaVersion: 9999 });
    assumeOnFirmRequirement(root);
    expect(open(root).pullRequestRefusal("bash", CREATE)).toBeUndefined();
  });
});

describe("a deletion made before a shell call", () => {
  test("is not taken for the call's own", () => {
    const root = createKibiWorkspace();
    write(root, "src/scratch.ts", ["export const scratch = 1;"]);
    const git = (...args: string[]) =>
      execFileSync("git", args, { cwd: root, stdio: "ignore" });
    git("init", "-q");
    git("add", "-A");
    git(
      "-c",
      "user.name=t",
      "-c",
      "user.email=t@example.com",
      "commit",
      "-qm",
      "base",
    );
    fs.rmSync(path.join(root, "src/checkout.ts"));

    const session = open(root);
    const call = { command: "rm -rf src" };
    session.beforeTool("bash", call, root);
    fs.rmSync(path.join(root, "src"), { recursive: true });
    session.afterTool("bash", call, { failed: false, exitCode: 0 }, root);

    const reminder = session.stopReminder() ?? "";
    expect(reminder).toContain("src/scratch.ts");
    expect(reminder).not.toContain("src/checkout.ts");
  });
});
