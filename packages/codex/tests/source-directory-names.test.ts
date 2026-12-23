import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const pluginRoot = path.resolve(import.meta.dir, "..");
const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

function temporary(prefix: string): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  roots.push(root);
  return root;
}

/**
 * Run the PreToolUse command `hooks/hooks.json` registers, which starts the
 * shipped hook bundle, for an apply_patch of one file, and return what the
 * agent is told.
 */
function contextForEdit(file: string): string {
  const cwd = temporary("kibi-codex-source-dir-");
  fs.mkdirSync(path.join(cwd, ".git"));
  fs.mkdirSync(path.join(cwd, ".kb"));
  fs.writeFileSync(path.join(cwd, ".kb", "manifest.json"), "{}");
  const manifest = JSON.parse(
    fs.readFileSync(path.join(pluginRoot, "hooks", "hooks.json"), "utf8"),
  ) as { hooks: Record<string, { hooks: { command: string }[] }[]> };
  const command = manifest.hooks.PreToolUse?.[0]?.hooks[0]?.command;
  if (!command) throw new Error("hooks.json registers no PreToolUse command");
  const run = spawnSync(command, {
    cwd,
    shell: true,
    encoding: "utf8",
    env: {
      ...process.env,
      PLUGIN_ROOT: pluginRoot,
      PLUGIN_DATA: temporary("kibi-codex-source-data-"),
    },
    input: JSON.stringify({
      hook_event_name: "PreToolUse",
      session_id: "source-directory-names",
      cwd,
      tool_name: "apply_patch",
      tool_input: {
        command: [
          "*** Begin Patch",
          `*** Update File: ${file}`,
          "@@",
          "-export const limit = 1;",
          "+export const limit = 2;",
          "*** End Patch",
        ].join("\n"),
      },
    }),
  });
  expect(run.status).toBe(0);
  const output = JSON.parse(run.stdout) as {
    hookSpecificOutput?: { additionalContext?: string };
  };
  return output.hookSpecificOutput?.additionalContext ?? "";
}

describe("test directory names below src (end to end)", () => {
  test("an edit of production code in a src directory named like a test directory gets source guidance", () => {
    for (const file of [
      "src/specs/check.ts",
      "src/test/harness.ts",
      "src/fixtures/seed.ts",
    ]) {
      expect(contextForEdit(file)).toContain(
        `Kibi: no symbol in ${file} is linked to a requirement yet`,
      );
    }
  }, 60_000);

  test("an edit of a test file gets no source guidance", () => {
    for (const file of [
      "src/specs/check.spec.ts",
      "src/__tests__/check.ts",
      "src/test/java/CheckTest.java",
      "tests/specs/check.ts",
    ]) {
      expect(contextForEdit(file)).not.toContain("Kibi: no symbol in");
    }
  }, 60_000);
});
