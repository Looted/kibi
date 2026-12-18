import assert from "node:assert";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

const RUN_NODE_TEST_SUITE =
  typeof (globalThis as { Bun?: unknown }).Bun === "undefined";

/**
 * E2E: an agent hook in a workspace whose knowledge base is newer than the
 * running Kibi supports.
 *
 * The shipped Claude hook runner (the same bundle the plugin's hooks.json
 * starts) runs as a separate process against a workspace whose manifest
 * records a newer schema: the session start gives the agent the upgrade
 * message, a prompt after it adds nothing, and the hooks that would build
 * snippets from the knowledge base stay silent and leave the workspace as it
 * was.
 */
if (RUN_NODE_TEST_SUITE) {
  describe("E2E: agent hook with a KB from a newer Kibi", () => {
    const repoRoot = process.env.KIBI_PROOF_REPO_ROOT ?? process.cwd();
    const runner = join(repoRoot, "packages/claude/lib/hook-runner.mjs");
    const workspace = mkdtempSync(join(tmpdir(), "kibi-hook-newer-ws-"));
    const pluginData = mkdtempSync(join(tmpdir(), "kibi-hook-newer-data-"));
    mkdirSync(join(workspace, ".git"));
    mkdirSync(join(workspace, ".kb", "requirements"), { recursive: true });
    mkdirSync(join(workspace, "src"));
    writeFileSync(
      join(workspace, ".kb", "manifest.json"),
      '{"manifestVersion":1,"schemaVersion":99}\n',
    );
    writeFileSync(
      join(workspace, ".kb", "requirements", "REQ-rounding.md"),
      "---\nid: REQ-rounding\ntitle: Totals round to cents\nstatus: open\n---\n\nTotals round half up.\n",
    );
    writeFileSync(join(workspace, "src", "total.ts"), "export const a = 1;\n");

    function hook(event: Record<string, unknown>): Record<string, unknown> {
      const run = spawnSync(process.execPath, [runner], {
        cwd: workspace,
        input: JSON.stringify({ cwd: workspace, ...event }),
        encoding: "utf8",
        env: {
          ...process.env,
          CLAUDE_PLUGIN_DATA: pluginData,
          KIBI_HOOK_TELEMETRY: "0",
        },
      });
      assert.strictEqual(run.status, 0, run.stderr);
      const text = run.stdout.trim();
      return text === "" ? {} : (JSON.parse(text) as Record<string, unknown>);
    }

    function tree(directory: string): string[] {
      return readdirSync(directory).flatMap((entry) => {
        const absolute = join(directory, entry);
        return statSync(absolute).isDirectory()
          ? tree(absolute)
          : [`${absolute}\n${readFileSync(absolute, "latin1")}`];
      });
    }

    it("session start gives the agent the upgrade message", () => {
      const output = JSON.stringify(
        hook({ hook_event_name: "SessionStart", session_id: "e2e-1" }),
      );
      assert.match(output, /Kibi schema 99/);
      assert.match(output, /Upgrade Kibi/);
    });

    it("a prompt after the session start adds nothing", () => {
      assert.deepStrictEqual(
        hook({
          hook_event_name: "UserPromptSubmit",
          session_id: "e2e-1",
          prompt: "Totals must round to cents.",
        }),
        {},
      );
    });

    it("the first prompt carries the message when the session start did not", () => {
      const output = JSON.stringify(
        hook({
          hook_event_name: "UserPromptSubmit",
          session_id: "e2e-2",
          prompt: "Totals must round to cents.",
        }),
      );
      assert.match(output, /Upgrade Kibi/);
      assert.deepStrictEqual(
        hook({
          hook_event_name: "UserPromptSubmit",
          session_id: "e2e-2",
          prompt: "Another prompt.",
        }),
        {},
      );
    });

    it("tool hooks build nothing from the knowledge base", () => {
      const before = tree(workspace);
      const file = join(workspace, "src", "total.ts");
      for (const event of [
        {
          hook_event_name: "PreToolUse",
          tool_name: "Read",
          tool_input: { file_path: file },
        },
        {
          hook_event_name: "PreToolUse",
          tool_name: "Edit",
          tool_input: { file_path: file, old_string: "1", new_string: "2" },
        },
        { hook_event_name: "Stop" },
      ]) {
        assert.deepStrictEqual(hook({ session_id: "e2e-3", ...event }), {});
      }
      assert.deepStrictEqual(tree(workspace), before);
    });
  });
}
