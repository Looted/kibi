import assert from "node:assert";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";

const RUN_NODE_TEST_SUITE =
  typeof (globalThis as { Bun?: unknown }).Bun === "undefined";

/**
 * E2E: the hooks of the portable Agent Plugin, run as a client that
 * implements Agent Plugins 1.1.0 runs them.
 *
 * The committed artifact is copied on its own, as a marketplace clone has it,
 * with no node_modules. Each event goes to the handlers `hooks.json` names:
 * `command` with `args` after `${PLUGIN_ROOT}` expansion, the plugin root as
 * working directory, one JSON object on stdin. Output is read as the
 * specification defines it: no bytes, or one object of the event's shape.
 */
if (RUN_NODE_TEST_SUITE) {
  describe("E2E: portable Agent Plugin hooks", () => {
    const repoRoot = process.env.KIBI_PROOF_REPO_ROOT ?? process.cwd();
    const artifact = join(repoRoot, "packages", "cursor", "agent-plugin");

    type Handler = { command: string; args?: string[] };
    type Output = Record<string, string> | undefined;

    function temp(prefix: string): string {
      return realpathSync(mkdtempSync(join(tmpdir(), prefix)));
    }

    function write(root: string, relative: string, content: string): void {
      mkdirSync(dirname(join(root, relative)), { recursive: true });
      writeFileSync(join(root, relative), content);
    }

    function workspace(kibi = true): string {
      const root = temp("kibi-portable-ws-");
      spawnSync("git", ["init", "-q"], { cwd: root });
      write(
        root,
        "src/checkout.ts",
        "export function computeTotal(price: number): number {\n  return Math.round(price * 100) / 100;\n}\n",
      );
      write(root, "src/helper.ts", "export const helper = 1;\n");
      if (!kibi) return root;
      write(root, ".kb/manifest.json", '{"manifestVersion":1}\n');
      write(
        root,
        ".kb/symbols.yaml",
        "symbols:\n  - id: SYM-computeTotal\n    title: computeTotal\n    sourceFile: src/checkout.ts\n    relationships:\n      - type: implements\n        target: REQ-checkout-rounding\n",
      );
      write(
        root,
        ".kb/requirements/REQ-checkout-rounding.md",
        "---\nid: REQ-checkout-rounding\ntitle: Checkout totals round to cents\nstatus: open\nfirmness: firm\n---\n\nTotals round half up to two decimals.\n",
      );
      return root;
    }

    /** One client session over the installed plugin. */
    function client(root: string) {
      const plugin = join(temp("kibi-portable-plugin-"), "kibi");
      cpSync(artifact, plugin, { recursive: true });
      assert.ok(!existsSync(join(plugin, "node_modules")));
      const data = temp("kibi-portable-data-");
      const config = JSON.parse(
        readFileSync(join(plugin, "hooks.json"), "utf8"),
      ) as { hooks: Record<string, Handler[]> };
      const env = {
        PATH: process.env.PATH ?? "",
        HOME: temp("kibi-portable-home-"),
        PLUGIN_ROOT: plugin,
        PLUGIN_DATA: data,
        KIBI_TELEMETRY: "0",
      };
      const raw = (event: string, input: string): string => {
        const handlers = config.hooks[event];
        assert.ok(handlers, `no handler for ${event}`);
        return handlers
          .map((handler) => {
            const run = spawnSync(
              handler.command,
              (handler.args ?? []).map((arg) =>
                arg.replaceAll("${PLUGIN_ROOT}", plugin),
              ),
              { cwd: plugin, env, input, encoding: "utf8" },
            );
            assert.strictEqual(run.status, 0, run.stderr);
            assert.strictEqual(run.stderr, "");
            return run.stdout;
          })
          .join("");
      };
      const send = (
        event: string,
        fields: Record<string, unknown> = {},
      ): Output => {
        const stdout = raw(
          event,
          JSON.stringify({
            hook_event_name: event,
            session_id: "e2e",
            cwd: root,
            ...fields,
          }),
        );
        return stdout === "" ? undefined : (JSON.parse(stdout) as Output);
      };
      const call = (
        name: string,
        input: Record<string, unknown>,
        result: Record<string, unknown>,
      ): Output => {
        const base = {
          tool_use_id: "call-1",
          tool_name:
            name === "mcp" ? `kibi-${String(input.name)}` : "client-native",
          tool_input: {},
        };
        assert.strictEqual(
          send("PreToolUse", { ...base, tool_profile: { name, input } }),
          undefined,
          "a hook must give no decision on a tool call",
        );
        return send("PostToolUse", {
          ...base,
          tool_result: {},
          tool_profile: { name, input, result },
        });
      };
      return { raw, send, call };
    }

    /** `additional_context` is the only key, or there is no output. */
    function context(output: Output): string {
      if (output === undefined) return "";
      assert.deepStrictEqual(Object.keys(output), ["additional_context"]);
      return output.additional_context as string;
    }

    it("gives the session brief, the rule note and the requirement behind a read", () => {
      const root = workspace();
      const kibi = client(root);
      assert.match(context(kibi.send("SessionStart")), /kb_search/);
      assert.match(
        context(
          kibi.send("UserPromptSubmit", {
            prompt: "Totals must never be negative.",
          }),
        ),
        /rule or decision/,
      );
      const read = kibi.call(
        "file.read",
        { path: join(root, "src/checkout.ts") },
        { content: [{ type: "text", text: "..." }] },
      );
      assert.match(context(read), /REQ-checkout-rounding/);
    });

    it("gives a shell read the requirement of the code it names", () => {
      const kibi = client(workspace());
      const output = kibi.call(
        "shell",
        { command: "cat src/checkout.ts" },
        { output: "...", exit_code: 0 },
      );
      assert.match(context(output), /REQ-checkout-rounding/);
    });

    it("warns about an edit of firm code and of .kb without deciding the call", () => {
      const root = workspace();
      const kibi = client(root);
      const firm = context(
        kibi.call(
          "file.modify",
          {
            operations: [{ kind: "edit", path: join(root, "src/checkout.ts") }],
          },
          {},
        ),
      );
      assert.match(firm, /REQ-checkout-rounding/);
      assert.match(firm, /kb_review_firm_edit/);
      const managed = context(
        kibi.call(
          "file.modify",
          {
            operations: [
              { kind: "write", path: join(root, ".kb/adr/ADR-x.md") },
            ],
          },
          {},
        ),
      );
      assert.match(managed, /Kibi-managed knowledge/);
    });

    it("denies a pull request, and only that, while an assumption is open", () => {
      const root = workspace();
      const kibi = client(root);
      const pending = (command: string) =>
        kibi.send("PreToolUse", {
          tool_use_id: "call-1",
          tool_name: "client-native",
          tool_input: {},
          tool_profile: { name: "shell", input: { command } },
        });
      assert.strictEqual(pending("gh pr create --fill"), undefined);
      // The record as kb_review_firm_edit writes it. The hash is of the
      // requirement's statement, which this requirement holds in its body.
      write(
        root,
        ".kb/assumptions/REQ-checkout-rounding/record.json",
        JSON.stringify({
          version: 1,
          kind: "code_contradiction",
          requirementId: "REQ-checkout-rounding",
          statementHash: `sha256:${createHash("sha256")
            .update("Totals round half up to two decimals.")
            .digest("hex")}`,
          question: "Should totals round down?",
          recommendation: "Keep rounding up.",
          rollback: [],
          recordedAt: "2026-12-25T00:00:00.000Z",
          sourceFile: "src/checkout.ts",
          symbol: "computeTotal",
          behaviourCommit: "abc1234",
          side: "keep_code",
        }),
      );
      const denied = pending("gh pr create --fill");
      assert.strictEqual(denied?.decision, "deny");
      assert.match(denied?.reason ?? "", /Should totals round down\?/);
      assert.strictEqual(pending("gh pr view 4"), undefined);
    });

    it("continues the turn once to record the decision and check the edits", () => {
      const root = workspace();
      const kibi = client(root);
      kibi.call(
        "file.modify",
        { operations: [{ kind: "edit", path: join(root, "src/helper.ts") }] },
        {},
      );
      assert.strictEqual(
        kibi.send("Stop", { continuation_active: true }),
        undefined,
      );
      const stop = kibi.send("Stop", { continuation_active: false });
      assert.deepStrictEqual(Object.keys(stop ?? {}), ["decision", "reason"]);
      assert.strictEqual(stop?.decision, "continue");
      assert.match(stop?.reason ?? "", /recorded nothing/);
      assert.match(stop?.reason ?? "", /src\/helper\.ts/);
      assert.strictEqual(
        kibi.send("Stop", { continuation_active: false }),
        undefined,
      );
    });

    it("stays silent in a workspace that never adopted Kibi", () => {
      const root = workspace(false);
      const kibi = client(root);
      assert.strictEqual(kibi.send("SessionStart"), undefined);
      assert.strictEqual(
        kibi.send("UserPromptSubmit", { prompt: "Never round." }),
        undefined,
      );
      const edit = kibi.call(
        "file.modify",
        { operations: [{ kind: "edit", path: join(root, "src/helper.ts") }] },
        {},
      );
      assert.strictEqual(edit, undefined);
      assert.strictEqual(
        kibi.send("Stop", { continuation_active: false }),
        undefined,
      );
      assert.ok(!readdirSync(root).includes(".kb"));
    });

    it("writes nothing and exits 0 on input it cannot read", () => {
      const kibi = client(workspace());
      assert.strictEqual(kibi.raw("PostToolUse", "not json"), "");
      assert.strictEqual(kibi.raw("Stop", "[]"), "");
    });
  });
}
