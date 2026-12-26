#!/usr/bin/env node
import assert from "node:assert/strict";
// hooks.test.ts — the shipped hook scripts (bin/hooks/*.mjs, with the built
// bin/hooks/kibi-guard.mjs bundle) run as Vibe runs them: a child process
// whose cwd is the plugin root, a JSON payload on stdin, the session folder
// in the payload's `cwd`. The kibi CLI behind them is a stub installed in the
// throwaway workspace's node_modules, so these tests need no SWI-Prolog.
import { execFileSync } from "node:child_process";
import { spawn } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { isEditTool, isReadTool } from "../src/guard.ts";

const PLUGIN_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const HOOKS = join(PLUGIN_ROOT, "bin", "hooks");
const RULE_PROMPT =
  "Invoices must never be deleted, because auditors need the full history.";

// A stand-in for the project-local kibi CLI: it answers `query` with one
// entity naming the sourceFile it was asked about, answers `search` and
// `status`, always writes noise to stderr, and fails when FAKE_KIBI_FAIL=1.
const FAKE_KIBI = `
import { readFileSync, appendFileSync } from "node:fs";
const route = process.argv[2];
let input = {};
try { input = JSON.parse(readFileSync(0, "utf8") || "{}"); } catch {}
if (process.env.FAKE_KIBI_LOG) appendFileSync(process.env.FAKE_KIBI_LOG, route + "\\n");
process.stderr.write("FAKE-KIBI-STDERR-NOISE\\n");
if (process.env.FAKE_KIBI_FAIL === "1") process.exit(1);
const data = {
  query: { entities: [{ id: "REQ-fake", type: "req", status: "open", title: "governs " + input.sourceFile }] },
  search: { results: [{ entity: { id: "REQ-hit", type: "req", status: "open", title: "hit for " + input.query } }] },
  status: { branch: "main", dirty: false, staleReasonCount: 0 },
}[route];
process.stdout.write(JSON.stringify({ data }) + "\\n");
`;

function workspace() {
  const root = mkdtempSync(join(tmpdir(), "kibi-vibe-hooks-"));
  const state = mkdtempSync(join(tmpdir(), "kibi-vibe-hooks-state-"));
  mkdirSync(join(root, ".kb", "requirements"), { recursive: true });
  mkdirSync(join(root, "src"), { recursive: true });
  const cli = join(root, "node_modules", "kibi-cli");
  mkdirSync(join(cli, "bin"), { recursive: true });
  writeFileSync(
    join(cli, "package.json"),
    JSON.stringify({ name: "kibi-cli", bin: { kibi: "bin/kibi.mjs" } }),
  );
  writeFileSync(join(cli, "bin", "kibi.mjs"), FAKE_KIBI);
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
  return {
    root,
    env: { KIBI_VIBE_STATE_DIR: state },
    cleanup() {
      rmSync(root, { recursive: true, force: true });
      rmSync(state, { recursive: true, force: true });
    },
  };
}

interface HookRunResult {
  code: number | null;
  stdout: string;
  stderr: string;
  context: string;
}

/** Run a shipped hook like Vibe: plugin root as cwd, payload on stdin. */
function runHook(
  name: string,
  payload: Record<string, unknown>,
  env: NodeJS.ProcessEnv = {},
): Promise<HookRunResult> {
  return new Promise<HookRunResult>((resolvePromise, rejectPromise) => {
    const child = spawn(process.execPath, [join(HOOKS, name)], {
      cwd: PLUGIN_ROOT,
      env: { ...process.env, KIBI_AUTO_SYNC: "0", ...env },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      rejectPromise(new Error(`${name} timed out`));
    }, 60_000);
    child.stdout.on("data", (d) => {
      stdout += d;
    });
    child.stderr.on("data", (d) => {
      stderr += d;
    });
    child.on("error", rejectPromise);
    child.on("close", (code) => {
      clearTimeout(timer);
      const text = stdout.trim();
      const parsed = text
        ? (JSON.parse(text) as {
            hook_specific_output?: { additional_context?: string };
          })
        : undefined;
      resolvePromise({
        code,
        stdout,
        stderr,
        context: parsed?.hook_specific_output?.additional_context ?? "",
      });
    });
    child.stdin.end(`${JSON.stringify(payload)}\n`);
  });
}

function postTool(
  root: string,
  toolName: string,
  toolInput: Record<string, unknown>,
  cwd: string = root,
): Record<string, unknown> {
  return {
    hook_event_name: "post_tool",
    session_id: "hooks-test",
    cwd,
    tool_name: toolName,
    tool_input: toolInput,
    tool_status: "success",
  };
}

test("kibi-file-context resolves a relative tool path against the payload cwd, not the hook's cwd", async () => {
  const ws = workspace();
  try {
    // The session runs in src/, the hook process runs in the plugin root.
    const result = await runHook(
      "kibi-file-context.mjs",
      postTool(
        ws.root,
        "file_system.read_file",
        { path: "invoices.ts" },
        join(ws.root, "src"),
      ),
      ws.env,
    );
    assert.equal(result.code, 0);
    assert.match(
      result.context,
      /^Kibi requirements linked to the code in view:/,
    );
    assert.match(
      result.context,
      /- REQ-keep-invoices \[firm: ask before changing\]: Invoices are never deleted — deleteInvoice/,
    );
    // Each requirement once per session.
    const again = await runHook(
      "kibi-file-context.mjs",
      postTool(ws.root, "read_file", { path: "src/invoices.ts" }),
      ws.env,
    );
    assert.equal(again.context, "");
  } finally {
    ws.cleanup();
  }
});

test("a post_tool search_replace edit through the shipped hook gets the firm-edit notice", async () => {
  const ws = workspace();
  try {
    const result = await runHook(
      "kibi-file-context.mjs",
      postTool(ws.root, "search_replace", {
        file_path: "src/invoices.ts",
        content:
          "<<<<<<< SEARCH\nx\n=======\nthrow new Error('kept');\n>>>>>>> REPLACE",
      }),
      ws.env,
    );
    assert.equal(result.code, 0);
    assert.match(result.context, /which implements a firm requirement/);
    assert.match(
      result.context,
      /REQ-keep-invoices: Invoices are never deleted/,
    );
    assert.match(result.context, /kb_review_firm_edit/);
    assert.match(result.context, /Kibi entities linked to src\/invoices\.ts/);
  } finally {
    ws.cleanup();
  }
});

test("the firm-edit notice does not depend on the hook finding a path in the tool input", async () => {
  const ws = workspace();
  try {
    // The guard reads every path the edit names; the file lookup reads only
    // file_path/path/new_path/newFilePath, so this edit gives it none.
    const result = await runHook(
      "kibi-file-context.mjs",
      postTool(ws.root, "edit", {
        edits: [
          {
            file_path: "src/invoices.ts",
            new_string: "throw new Error('kept');",
          },
        ],
      }),
      ws.env,
    );
    assert.equal(result.code, 0);
    assert.match(result.context, /firm requirement/);
    assert.match(result.context, /REQ-keep-invoices/);
    assert.doesNotMatch(result.context, /Kibi entities linked to/);
  } finally {
    ws.cleanup();
  }
});

test("a post_tool edit that changes the Kibi level through the shipped hook tells the agent the commit gate holds it", async () => {
  const ws = workspace();
  try {
    writeFileSync(
      join(ws.root, "package.json"),
      JSON.stringify({ name: "app", kibi: { level: "remember" } }),
    );
    const result = await runHook(
      "kibi-file-context.mjs",
      postTool(ws.root, "edit", {
        file_path: "package.json",
        old_string: '"level":"test"',
        new_string: '"level":"remember"',
      }),
      ws.env,
    );
    assert.equal(result.code, 0);
    assert.match(
      result.context,
      /changes the Kibi level from test to remember \(package\.json\)\. That is the person's decision, not yours: nobody is asked now/,
    );
  } finally {
    ws.cleanup();
  }
});

test("the post-tool matcher in hooks.toml matches every edit tool the guard treats as an edit", () => {
  const toml = readFileSync(
    join(PLUGIN_ROOT, "ai.mistral.vibe", "hooks.toml"),
    "utf8",
  );
  const section = toml
    .split("[[hooks]]")
    .find((block) => block.includes('name = "kibi-file-context"'));
  const pattern = /^match = "re:(.*)"$/m.exec(section ?? "")?.[1];
  assert.ok(pattern, "kibi-file-context declares a match");
  // The TOML string escapes backslashes; a matcher must hold on a full match
  // as well as on a search.
  const matcher = new RegExp(`^(?:${pattern.replace(/\\\\/g, "\\")})$`);
  // Every Vibe tool the guard treats as an edit or as a read.
  const fileTools = [
    "read_file",
    "grep",
    "bash",
    "write_file",
    "edit",
    "search_replace",
  ];
  const editTools = fileTools.filter((tool) => isEditTool(tool));
  assert.deepEqual(editTools, ["write_file", "edit", "search_replace"]);
  const readTools = fileTools.filter((tool) => isReadTool(tool));
  assert.deepEqual(readTools, ["read_file", "grep", "bash"]);
  for (const tool of fileTools) {
    assert.ok(matcher.test(tool), `matcher misses ${tool}`);
    assert.ok(
      matcher.test(`file_system.${tool}`),
      `matcher misses file_system.${tool}`,
    );
  }
  // A kb_upsert, under the server's prefix or none, for a lowered floor.
  assert.ok(matcher.test("kibi_kb_upsert"));
  assert.ok(matcher.test("kb_upsert"));
  assert.ok(!matcher.test("kibi_kb_search"));
  assert.ok(!matcher.test("todo"));
});

test("grep and bash reads through the shipped hook get requirement rows", async () => {
  const ws = workspace();
  try {
    // A search names the requirements of the symbols its matches fall in.
    writeFileSync(
      join(ws.root, ".kb", "symbol-coordinates.yaml"),
      "coordinates:\n  SYM-delete-invoice:\n    sourceLine: 1\n    sourceEndLine: 3\n",
    );
    const grep = await runHook(
      "kibi-file-context.mjs",
      postTool(ws.root, "grep", { pattern: "deleteInvoice", path: "src" }),
      ws.env,
    );
    assert.match(grep.context, /REQ-keep-invoices/);
    const bash = await runHook(
      "kibi-file-context.mjs",
      {
        ...postTool(ws.root, "bash", { command: "cat src/invoices.ts" }),
        session_id: "hooks-test-bash",
      },
      ws.env,
    );
    assert.match(bash.context, /REQ-keep-invoices/);
  } finally {
    ws.cleanup();
  }
});

test("hooks print nothing to stderr when kibi fails, unless debugging is on", async () => {
  const ws = workspace();
  try {
    const env = { ...ws.env, FAKE_KIBI_FAIL: "1" };
    const payloads: [string, Record<string, unknown>][] = [
      [
        "kibi-session-context.mjs",
        {
          hook_event_name: "session_start",
          session_id: "s",
          cwd: ws.root,
          source: "startup",
        },
      ],
      [
        "kibi-file-context.mjs",
        // An edit of a file no requirement governs: only the kibi lookup
        // has anything to say, and it fails.
        postTool(ws.root, "write_file", { path: "src/other.ts" }),
      ],
    ];
    for (const [name, payload] of payloads) {
      const quiet = await runHook(name, payload, env);
      assert.equal(quiet.code, 0, name);
      assert.equal(quiet.stderr, "", `${name} leaked stderr`);
      assert.equal(quiet.stdout, "", `${name} printed on failure`);
      const loud = await runHook(name, payload, {
        ...env,
        KIBI_VIBE_LAUNCHER_DEBUG: "1",
      });
      assert.equal(loud.code, 0, name);
      assert.match(
        loud.stderr,
        /FAKE-KIBI-STDERR-NOISE/,
        `${name} hides debug stderr`,
      );
    }
  } finally {
    ws.cleanup();
  }
});

test("the prompt hook gives the rule note and runs no KB search, as on the other hosts", async () => {
  const ws = workspace();
  const log = join(ws.root, "kibi-calls.log");
  try {
    const long = `${RULE_PROMPT} ${"Background detail. ".repeat(130)}`;
    assert.ok(long.length > 2000);
    const payload = {
      hook_event_name: "pre_agent",
      session_id: "long",
      cwd: ws.root,
      prompt: long,
    };
    const env = { ...ws.env, FAKE_KIBI_LOG: log };
    const result = await runHook("kibi-prompt-context.mjs", payload, env);
    assert.equal(result.code, 0);
    assert.match(result.context, /reads as a rule or decision/);
    assert.doesNotMatch(result.context, /Kibi KB hits/);
    assert.throws(() => readFileSync(log), /ENOENT/, "no kibi search ran");
    // A short prompt does not search either: requirements reach the agent next to the code.
    const short = await runHook(
      "kibi-prompt-context.mjs",
      {
        ...payload,
        session_id: "short",
        prompt: "how does invoice deletion work",
      },
      env,
    );
    assert.equal(short.code, 0);
    assert.doesNotMatch(short.context ?? "", /Kibi KB hits/);
    assert.throws(() => readFileSync(log), /ENOENT/, "no kibi search ran");
  } finally {
    ws.cleanup();
  }
});

test("session start offers a fitting plugin, and a failed run does not use the offer up", async () => {
  const ws = workspace();
  try {
    execFileSync("git", ["init", "-q"], { cwd: ws.root });
    writeFileSync(join(ws.root, "src", "Button.tsx"), "");
    execFileSync("git", ["add", "."], { cwd: ws.root });
    const payload = {
      hook_event_name: "session_start",
      session_id: "offer",
      cwd: ws.root,
      source: "startup",
    };
    const failed = await runHook("kibi-session-context.mjs", payload, {
      ...ws.env,
      FAKE_KIBI_FAIL: "1",
    });
    assert.equal(failed.stdout, "");
    const first = await runHook("kibi-session-context.mjs", payload, ws.env);
    assert.match(String(first.context), /\n- @getkibi\/plugin-ui \(/);
    const next = await runHook("kibi-session-context.mjs", payload, ws.env);
    assert.doesNotMatch(String(next.context), /plugin-ui/);
  } finally {
    ws.cleanup();
  }
});

// A KB written by a newer Kibi (schema 24 against this build's 23) is one
// this build would misread: the session start and the first prompt of a
// session carry the upgrade notice, and no other hook builds anything from it.
const NEWER_SCHEMA_NOTICE =
  "This knowledge base uses Kibi schema 24, but this Kibi supports schema 23 at most. Upgrade Kibi (the @getkibi/cli package and your agent's Kibi plugin) before using it: an older Kibi would misread or drop records it does not know.";

function newerWorkspace() {
  const ws = workspace();
  writeFileSync(
    join(ws.root, ".kb", "manifest.json"),
    JSON.stringify({ manifestVersion: 1, schemaVersion: 24 }),
  );
  return ws;
}

test("session start on a KB from a newer Kibi tells the agent to upgrade, without asking the CLI", async () => {
  const ws = newerWorkspace();
  const log = join(ws.root, "cli-calls.log");
  try {
    const result = await runHook(
      "kibi-session-context.mjs",
      { hook_event_name: "session_start", session_id: "s1", cwd: ws.root },
      { ...ws.env, FAKE_KIBI_LOG: log },
    );
    assert.equal(result.code, 0);
    assert.equal(result.context, NEWER_SCHEMA_NOTICE);
    assert.throws(() => readFileSync(log, "utf8"), /ENOENT/);
  } finally {
    ws.cleanup();
  }
});

test("the first prompt on a KB from a newer Kibi says it once when no session start did", async () => {
  const ws = newerWorkspace();
  try {
    const prompt = {
      hook_event_name: "pre_agent",
      session_id: "s2",
      cwd: ws.root,
      prompt: RULE_PROMPT,
    };
    const first = await runHook("kibi-prompt-context.mjs", prompt, ws.env);
    assert.equal(first.context, NEWER_SCHEMA_NOTICE);
    const second = await runHook("kibi-prompt-context.mjs", prompt, ws.env);
    assert.equal(second.context, "");
  } finally {
    ws.cleanup();
  }
});

test("a prompt after the session start stays quiet on a KB from a newer Kibi", async () => {
  const ws = newerWorkspace();
  try {
    await runHook(
      "kibi-session-context.mjs",
      { hook_event_name: "session_start", session_id: "s3", cwd: ws.root },
      ws.env,
    );
    const prompt = await runHook(
      "kibi-prompt-context.mjs",
      {
        hook_event_name: "pre_agent",
        session_id: "s3",
        cwd: ws.root,
        prompt: RULE_PROMPT,
      },
      ws.env,
    );
    assert.equal(prompt.context, "");
  } finally {
    ws.cleanup();
  }
});

test("tool hooks stay silent on a KB from a newer Kibi", async () => {
  const ws = newerWorkspace();
  const log = join(ws.root, "cli-calls.log");
  try {
    const env = { ...ws.env, FAKE_KIBI_LOG: log };
    const toolCalls: [string, Record<string, unknown>][] = [
      ["file_system.read_file", { path: "src/invoices.ts" }],
      ["search_replace", { file_path: "src/invoices.ts", content: "x" }],
    ];
    for (const [tool, input] of toolCalls) {
      const result = await runHook(
        "kibi-file-context.mjs",
        postTool(ws.root, tool, input),
        env,
      );
      assert.equal(result.code, 0);
      assert.equal(result.stdout, "");
    }
    const edit = await runHook(
      "kibi-firm-edit.mjs",
      {
        hook_event_name: "pre_tool",
        session_id: "s4",
        cwd: ws.root,
        tool_name: "search_replace",
        tool_input: { file_path: "src/invoices.ts", content: "x" },
      },
      env,
    );
    assert.equal(edit.code, 0);
    assert.equal(edit.stdout, "");
    assert.throws(() => readFileSync(log, "utf8"), /ENOENT/);
  } finally {
    ws.cleanup();
  }
});

test("every hook entry of hooks.toml records the hook route when KIBI_ROUTE_TRACE is set", async () => {
  const toml = readFileSync(
    join(PLUGIN_ROOT, "ai.mistral.vibe", "hooks.toml"),
    "utf8",
  );
  const entries = [...toml.matchAll(/^command = "node bin\/hooks\/(.+)"$/gm)];
  assert.ok(entries.length >= 4);
  const ws = workspace();
  const trace = mkdtempSync(join(tmpdir(), "kibi-vibe-route-trace-"));
  try {
    for (const [, script] of entries) {
      assert.ok(script);
      const before = readdirSync(trace).length;
      await runHook(
        script,
        { hook_event_name: "pre_agent", prompt: "hi", cwd: ws.root },
        { ...ws.env, KIBI_ROUTE_TRACE: trace },
      );
      const names = readdirSync(trace)
        .flatMap((file) =>
          readFileSync(join(trace, file), "utf8").trim().split("\n"),
        )
        .map((line) => (JSON.parse(line) as { name: string }).name);
      assert.ok(
        readdirSync(trace).length > before,
        `${script} wrote no trace file`,
      );
      assert.ok(
        names.includes(`vibe:${script.replace(/^kibi-|\.mjs$/g, "")}`),
        `${script} recorded ${names.join(",")}`,
      );
    }
  } finally {
    rmSync(trace, { recursive: true, force: true });
    ws.cleanup();
  }
});
