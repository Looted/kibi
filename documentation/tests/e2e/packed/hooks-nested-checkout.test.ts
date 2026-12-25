import assert from "node:assert";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";

const RUN_NODE_TEST_SUITE =
  typeof (globalThis as { Bun?: unknown }).Bun === "undefined";

/**
 * E2E: agent host hooks and a checkout nested in the workspace.
 *
 * Each host's shipped hook code runs in a workspace that holds two
 * other checkouts: a Git worktree and a folder with its own Kibi knowledge
 * base. An edit there, by an edit tool or by a shell command, is no edit of
 * the enclosing workspace; an edit of the workspace's own source still is.
 * Claude Code, Codex, ZCode, Antigravity, Cursor and the portable Agent
 * Plugin run as separate hook
 * processes and remind at the end of the turn; Mistral Vibe's hook scripts
 * and the OpenCode plugin give the rule-capture reminder at the first edit
 * of the workspace's own source.
 */
if (RUN_NODE_TEST_SUITE) {
  describe("E2E: agent hooks and nested checkouts", () => {
    const repoRoot = process.env.KIBI_PROOF_REPO_ROOT ?? process.cwd();

    function git(cwd: string, ...args: string[]): void {
      const run = spawnSync("git", args, { cwd, encoding: "utf8" });
      assert.strictEqual(run.status, 0, run.stderr);
    }

    function kibiWorkspace(directory: string): void {
      mkdirSync(join(directory, ".kb"), { recursive: true });
      writeFileSync(
        join(directory, ".kb", "manifest.json"),
        '{"manifestVersion":1,"schemaVersion":1}\n',
      );
    }

    function workspace(): string {
      const root = realpathSync(mkdtempSync(join(tmpdir(), "kibi-nested-ws-")));
      git(root, "init", "-q");
      kibiWorkspace(root);
      mkdirSync(join(root, "src"));
      const worktree = join(root, ".worktrees", "branch-b");
      mkdirSync(join(worktree, "src"), { recursive: true });
      git(worktree, "init", "-q");
      const project = join(root, "packages", "lib");
      mkdirSync(join(project, "src"), { recursive: true });
      kibiWorkspace(project);
      return root;
    }

    const NESTED = [".worktrees/branch-b/src/a.ts", "packages/lib/src/b.ts"];

    type Host = {
      name: string;
      runner: string;
      edit(root: string, file: string): Record<string, unknown>[];
      shell(root: string, command: string): Record<string, unknown>[];
      stop(root: string): Record<string, unknown>;
    };

    const claudeStyle = (name: string, runner: string): Host => {
      const tool = (
        root: string,
        tool_name: string,
        tool_input: Record<string, unknown>,
      ) =>
        ["PreToolUse", "PostToolUse"].map((hook_event_name) => ({
          hook_event_name,
          session_id: "e2e",
          cwd: root,
          tool_name,
          tool_input,
        }));
      return {
        name,
        runner,
        edit: (root, file) =>
          tool(root, "Write", {
            file_path: join(root, file),
            content: "export const a = 2;\n",
          }),
        shell: (root, command) => tool(root, "Bash", { command }),
        stop: (root) => ({
          hook_event_name: "Stop",
          session_id: "e2e",
          cwd: root,
        }),
      };
    };

    const antigravity: Host = (() => {
      const event = (root: string, hookEventName: string) => ({
        hookEventName,
        conversationId: "e2e",
        workspacePaths: [root],
        cwd: root,
      });
      const tool = (
        root: string,
        name: string,
        args: Record<string, unknown>,
      ) =>
        ["PreToolUse", "PostToolUse"].map((hookEventName) => ({
          ...event(root, hookEventName),
          toolCall: { id: "call", name, args },
        }));
      return {
        name: "Antigravity",
        runner: "packages/antigravity/bin/hook-runner.mjs",
        edit: (root, file) =>
          tool(root, "write_to_file", { file_path: join(root, file) }),
        shell: (root, command) => tool(root, "run_command", { command }),
        stop: (root) => ({
          ...event(root, "Stop"),
          terminationReason: "NO_TOOL_CALL",
        }),
      };
    })();

    const agentPlugin: Host = (() => {
      const event = (root: string, hook_event_name: string) => ({
        hook_event_name,
        session_id: "e2e",
        cwd: root,
      });
      const tool = (
        root: string,
        name: string,
        input: Record<string, unknown>,
        result: Record<string, unknown>,
      ) =>
        ["PreToolUse", "PostToolUse"].map((hookEventName) => ({
          ...event(root, hookEventName),
          tool_use_id: "call",
          tool_name: "native",
          tool_input: {},
          tool_profile:
            hookEventName === "PreToolUse"
              ? { name, input }
              : { name, input, result },
        }));
      return {
        name: "Agent Plugin",
        runner: "packages/cursor/agent-plugin/bin/hook-runner.mjs",
        edit: (root, file) =>
          tool(
            root,
            "file.modify",
            { operations: [{ kind: "write", path: join(root, file) }] },
            {},
          ),
        shell: (root, command) =>
          tool(root, "shell", { command }, { output: "", exit_code: 0 }),
        stop: (root) => ({
          ...event(root, "Stop"),
          continuation_active: false,
        }),
      };
    })();

    const cursor: Host = (() => {
      const event = (root: string, hook_event_name: string) => ({
        hook_event_name,
        conversation_id: "e2e",
        cwd: root,
        workspace_roots: [root],
      });
      const tool = (
        root: string,
        tool_name: string,
        tool_input: Record<string, unknown>,
      ) =>
        ["preToolUse", "postToolUse"].map((name) => ({
          ...event(root, name),
          tool_name,
          tool_input,
        }));
      return {
        name: "Cursor",
        runner: "packages/cursor/bin/hook-runner.mjs",
        edit: (root, file) =>
          tool(root, "Write", { file_path: join(root, file) }),
        shell: (root, command) => tool(root, "Shell", { command }),
        stop: (root) => event(root, "stop"),
      };
    })();

    const hosts: Host[] = [
      claudeStyle("Claude Code", "packages/claude/lib/hook-runner.mjs"),
      claudeStyle("Codex", "packages/codex/bin/hook-runner.mjs"),
      claudeStyle("ZCode", "packages/zcode/bin/hook-runner.mjs"),
      antigravity,
      cursor,
      agentPlugin,
    ];

    function runner(host: Host, root: string) {
      const data = mkdtempSync(join(tmpdir(), "kibi-nested-data-"));
      return (event: Record<string, unknown>): string => {
        const run = spawnSync(process.execPath, [join(repoRoot, host.runner)], {
          cwd: root,
          input: JSON.stringify(event),
          encoding: "utf8",
          env: {
            ...process.env,
            CLAUDE_PLUGIN_DATA: data,
            ZCODE_PLUGIN_DATA: data,
            PLUGIN_DATA: data,
            KIBI_HOOK_TELEMETRY: "0",
          },
        });
        assert.strictEqual(run.status, 0, run.stderr);
        return run.stdout;
      };
    }

    /** Edit `files` through one tool, then return the end-of-turn output. */
    function turn(host: Host, how: "edit" | "shell", files: string[]): string {
      const root = workspace();
      const hook = runner(host, root);
      for (const file of files) {
        writeFileSync(join(root, file), "export const a = 1;\n");
      }
      // A later time than the workspace setup, so a shell command's changes
      // are the files written after the command started.
      const outputs: string[] = [];
      for (const file of files) {
        const events =
          how === "edit"
            ? host.edit(root, file)
            : host.shell(root, `sed -i 's/1/2/' ${file}`);
        outputs.push(hook(events[0] as Record<string, unknown>));
        writeFileSync(join(root, file), "export const a = 2;\n");
        assert.ok(existsSync(join(root, file)));
        outputs.push(hook(events[1] as Record<string, unknown>));
      }
      outputs.push(hook(host.stop(root)));
      return outputs.join("\n");
    }

    const RULE = "Invoices must never be deleted, we always keep them.";
    const TEMPLATE = /kb_upsert|kb_record/;

    function vibeTurn(files: string[]): { root: string; notes: string } {
      const root = workspace();
      const state = mkdtempSync(join(tmpdir(), "kibi-nested-vibe-"));
      // A project-local kibi that answers every query with one entity and
      // records what it was asked, as the outer knowledge base would.
      const cli = join(root, "node_modules", "@getkibi", "cli");
      mkdirSync(join(cli, "bin"), { recursive: true });
      writeFileSync(
        join(cli, "package.json"),
        '{"name":"@getkibi/cli","version":"0.0.0","type":"module","bin":{"kibi":"bin/kibi.mjs"}}',
      );
      writeFileSync(
        join(cli, "bin", "kibi.mjs"),
        [
          'import { appendFileSync, readFileSync } from "node:fs";',
          `appendFileSync(${JSON.stringify(join(state, "asked"))}, readFileSync(0, "utf8") + "\\n");`,
          'process.stdout.write(JSON.stringify({ status: "success", data: { entities: [{ id: "REQ-outer", type: "req", status: "open", title: "Outer rule" }] } }));',
        ].join("\n"),
      );
      const run = (script: string, event: Record<string, unknown>): string => {
        const result = spawnSync(
          process.execPath,
          [join(repoRoot, "packages/vibe/bin/hooks", script)],
          {
            cwd: root,
            input: JSON.stringify({ cwd: root, session_id: "e2e", ...event }),
            encoding: "utf8",
            env: { ...process.env, KIBI_VIBE_STATE_DIR: state },
          },
        );
        assert.strictEqual(result.status, 0, result.stderr);
        return result.stdout;
      };
      run("kibi-prompt-context.mjs", {
        hook_event_name: "pre_agent",
        prompt: RULE,
      });
      writeFileSync(join(state, "asked"), "");
      const notes = files.map((file) => {
        writeFileSync(join(root, file), "export const a = 2;\n");
        return run("kibi-file-context.mjs", {
          hook_event_name: "post_tool",
          tool_name: "edit",
          tool_status: "success",
          tool_input: { file_path: join(root, file) },
        });
      });
      return {
        root,
        notes: `${notes.join("\n")}\n${readFileSync(join(state, "asked"), "utf8")}`,
      };
    }

    it("Mistral Vibe: the workspace's own source is counted", () => {
      const { notes } = vibeTurn(["src/own.ts"]);
      assert.match(notes, TEMPLATE);
      assert.match(notes, /REQ-outer/);
      assert.match(notes, /src\/own\.ts/);
    });

    it("Mistral Vibe: a nested checkout's source is neither counted nor looked up", () => {
      const { notes } = vibeTurn(NESTED);
      assert.strictEqual(notes.trim(), "");
    });

    /** OpenCode says this in the output of the first call that edits source. */
    const EDITED = /this session now changes source files/;

    async function openCodeTurn(
      files: string[],
    ): Promise<{ notes: string; prompts: string[] }> {
      const root = workspace();
      const prompts: string[] = [];
      const entry = pathToFileURL(
        join(repoRoot, "packages/opencode/dist/plugin.js"),
      ).href;
      const { default: plugin } = await import(entry);
      const hooks = await plugin({
        directory: root,
        worktree: root,
        sendPrompt: async (_session: string, text: string) => {
          prompts.push(text);
        },
        client: { app: { log: async () => {} } },
      });
      const sessionID = `e2e-${files.join("-")}`;
      await hooks["chat.message"](
        { sessionID },
        { parts: [{ type: "text", text: RULE }] },
      );
      const seen: string[] = [];
      for (const file of files) {
        writeFileSync(join(root, file), "export const a = 2;\n");
        const output = { output: "written" };
        await hooks["tool.execute.after"](
          {
            tool: "write",
            sessionID,
            args: { filePath: join(root, file) },
          },
          output,
        );
        seen.push(output.output);
        await hooks.event({
          event: { type: "file.edited", properties: { file } },
        });
        const system = { system: [] as string[] };
        await hooks["experimental.chat.system.transform"]?.(
          { sessionID },
          system,
        );
        seen.push(...system.system);
      }
      await hooks.event({
        event: { type: "session.idle", properties: { sessionID } },
      });
      return { notes: seen.join("\n"), prompts };
    }

    it("OpenCode: the workspace's own source is counted", async () => {
      const { notes, prompts } = await openCodeTurn(["src/own.ts"]);
      assert.match(notes, EDITED);
      assert.strictEqual(prompts.length, 1);
    });

    it("OpenCode: a nested checkout's source is not", async () => {
      const { notes, prompts } = await openCodeTurn(NESTED);
      assert.doesNotMatch(notes, EDITED);
      assert.doesNotMatch(notes, /branch-b|packages\/lib/);
      assert.deepStrictEqual(prompts, []);
    });

    for (const host of hosts) {
      for (const how of ["edit", "shell"] as const) {
        it(`${host.name} (${how}): the workspace's own source is reminded about`, () => {
          assert.match(turn(host, how, ["src/own.ts"]), /src\/own\.ts/);
        });

        it(`${host.name} (${how}): a nested checkout's source is not`, () => {
          const output = turn(host, how, NESTED);
          assert.doesNotMatch(output, /branch-b|packages\/lib/);
        });
      }
    }
  });
}
