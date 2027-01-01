import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { appendHookUsage, finishHookTelemetry } from "../src/hook-usage-log";
import {
  CI_ENV_KEYS,
  DEFAULT_TELEMETRY_HOST,
  TEST_ENV_KEYS,
  detectTelemetryChannel,
  detectTelemetryHost,
  detectTelemetrySession,
  flushTelemetry,
  hashTelemetryId,
  moduleFileFromUrl,
  readBuildCommit,
  readTelemetryConfig,
  recordHookTelemetry,
  recordOperationTelemetry,
  rememberHookSession,
  setTelemetryPreference,
  takeTelemetryNotice,
  telemetryCategory,
  telemetryChannel,
  telemetryStatus,
  workspaceSessionHash,
} from "../src/usage-telemetry";

const temporaryRoots: string[] = [];

afterEach(() => {
  for (const root of temporaryRoots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

/**
 * An environment with its own state directory. The test runner sets
 * NODE_ENV=test on the process, which turns telemetry off, so `onByDefault`
 * clears it for the checks that need the outside-of-tests default.
 */
function telemetryEnv(extra: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-telemetry-"));
  temporaryRoots.push(directory);
  return { KIBI_TELEMETRY_DIR: directory, ...extra };
}

function onByDefault<T>(run: () => T): T {
  const names = [...CI_ENV_KEYS, ...TEST_ENV_KEYS].map(
    (key) => key.split("=")[0] as string,
  );
  const saved = new Map(names.map((name) => [name, process.env[name]]));
  for (const name of names) Reflect.deleteProperty(process.env, name);
  try {
    return run();
  } finally {
    for (const [name, value] of saved) {
      if (value !== undefined) process.env[name] = value;
    }
  }
}

/** Telemetry explicitly on, as `KIBI_TELEMETRY=1` sets it under a test runner. */
function enabledEnv(extra: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  return telemetryEnv({ KIBI_TELEMETRY: "1", ...extra });
}

type Sent = { url: string; body: { api_key: string; batch: unknown[] } };

function recordingFetch(status = 200): {
  fetchImpl: typeof fetch;
  sent: Sent[];
} {
  const sent: Sent[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    sent.push({ url, body: JSON.parse(String(init.body)) });
    return new Response("{}", { status });
  }) as unknown as typeof fetch;
  return { fetchImpl, sent };
}

const SOURCE = {
  packageName: "kibi-mcp",
  packageVersion: "9.9.9",
  host: "claude-code",
  sessionId: "session-secret-id",
};

const OPERATION = {
  interface: "mcp" as const,
  operation: "kb_search",
  status: "error" as const,
  durationMs: 41.6,
  errorCategory: "tool_timeout",
};

describe("anonymous usage telemetry switches", () => {
  test("is on by default and every opt-out wins", () => {
    onByDefault(() => {
      expect(telemetryStatus(telemetryEnv())).toMatchObject({
        enabled: true,
        reason: "on by default; anonymous, opt-out",
      });
      expect(telemetryStatus(telemetryEnv({ CI: "true" })).enabled).toBe(false);
    });
    // The test runner's own NODE_ENV=test turns it off as well.
    expect(telemetryStatus(telemetryEnv()).enabled).toBe(false);
    for (const off of [
      { KIBI_TELEMETRY: "0" },
      { KIBI_TELEMETRY: "false" },
      { DO_NOT_TRACK: "1" },
      { DO_NOT_TRACK: "1", KIBI_TELEMETRY: "1" },
      { KIBI_TELEMETRY: "0", CI: "true" },
      { CI: "true" },
      { CI: "1" },
      { GITHUB_ACTIONS: "true" },
      { GITLAB_CI: "true" },
      { BUILDKITE: "true" },
      { JENKINS_URL: "https://ci.example" },
      { TF_BUILD: "True" },
      { NODE_ENV: "test" },
      { JEST_WORKER_ID: "1" },
      { VITEST: "true" },
      { KIBI_TELEMETRY_KEY: "" },
    ]) {
      expect(telemetryStatus(telemetryEnv(off)).enabled).toBe(false);
    }
  });

  test("an explicit opt-in overrides the CI and test defaults", () => {
    expect(
      telemetryStatus(telemetryEnv({ CI: "true", KIBI_TELEMETRY: "1" }))
        .enabled,
    ).toBe(true);
    expect(
      telemetryStatus(telemetryEnv({ NODE_ENV: "test", KIBI_TELEMETRY: "1" }))
        .enabled,
    ).toBe(true);
  });

  test("kibi telemetry disable persists and drops queued events", async () => {
    const env = enabledEnv();
    recordOperationTelemetry(SOURCE, OPERATION, env);
    setTelemetryPreference("disabled", env);
    expect(telemetryStatus(env)).toMatchObject({
      enabled: false,
      reason: "disabled with `kibi telemetry disable`",
    });
    expect(fs.readdirSync(env.KIBI_TELEMETRY_DIR as string)).toEqual([
      "telemetry.json",
    ]);
    // A disabled install records and sends nothing.
    recordOperationTelemetry(SOURCE, OPERATION, env);
    const { fetchImpl, sent } = recordingFetch();
    expect(await flushTelemetry({ force: true, fetchImpl }, env)).toBe(0);
    expect(sent).toEqual([]);

    setTelemetryPreference("enabled", env);
    const { KIBI_TELEMETRY: _explicit, ...withoutExplicit } = env;
    onByDefault(() => {
      expect(telemetryStatus(withoutExplicit).enabled).toBe(true);
      // CI and test runs stay off even after `kibi telemetry enable`.
      expect(telemetryStatus({ ...withoutExplicit, CI: "true" }).enabled).toBe(
        false,
      );
    });
  });

  test("a CI or test marker on the process wins over an env object without it", () => {
    onByDefault(() => {
      process.env.GITHUB_ACTIONS = "true";
      try {
        expect(telemetryStatus(telemetryEnv())).toMatchObject({
          enabled: false,
          reason: "CI environment (GITHUB_ACTIONS)",
        });
      } finally {
        Reflect.deleteProperty(process.env, "GITHUB_ACTIONS");
      }
    });
  });

  test("a harness home under the temp directory keeps telemetry off", () => {
    onByDefault(() => {
      const sandboxHome = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-home-"));
      temporaryRoots.push(sandboxHome);
      expect(
        telemetryStatus(telemetryEnv({ HOME: sandboxHome })),
      ).toMatchObject({
        enabled: false,
        reason: "sandboxed home in the temp directory (harness run)",
      });
      expect(
        telemetryStatus(telemetryEnv({ HOME: os.homedir() })).enabled,
      ).toBe(true);
      expect(
        telemetryStatus(
          telemetryEnv({ HOME: sandboxHome, KIBI_TELEMETRY: "1" }),
        ).enabled,
      ).toBe(true);
    });
  });

  test("the first-run notice is returned once and names the off switch", () => {
    const env = enabledEnv();
    const notice = takeTelemetryNotice(env);
    expect(notice).toContain("anonymous usage statistics");
    expect(notice).toContain("kibi telemetry disable");
    expect(notice).toContain("KIBI_TELEMETRY=0");
    expect(takeTelemetryNotice(env)).toBeNull();
    expect(takeTelemetryNotice(telemetryEnv({ KIBI_TELEMETRY: "0" }))).toBe(
      null,
    );
  });
});

describe("anonymous usage telemetry host and session", () => {
  test("names the host from explicit settings, host variables or AI_AGENT", () => {
    expect(detectTelemetryHost({ KIBI_MCP_HOST: "Claude Code" })).toBe(
      "claude-code",
    );
    expect(detectTelemetryHost({ KIBI_HOST: "cursor", CLAUDECODE: "1" })).toBe(
      "cursor",
    );
    expect(detectTelemetryHost({ CLAUDECODE: "1" })).toBe("claude-code");
    expect(detectTelemetryHost({ CURSOR_AGENT: "1" })).toBe("cursor");
    expect(detectTelemetryHost({ CODEX_SANDBOX: "seatbelt" })).toBe("codex");
    expect(detectTelemetryHost({ GEMINI_CLI: "1" })).toBe("gemini-cli");
    expect(detectTelemetryHost({ OPENCODE: "1" })).toBe("opencode");
    expect(detectTelemetryHost({ AI_AGENT: "amp_1-2_agent" })).toBe("amp");
    expect(detectTelemetryHost({})).toBeUndefined();
  });

  test("reads the host session id from the environment", () => {
    expect(detectTelemetrySession({ CLAUDE_CODE_SESSION_ID: "s-1" })).toBe(
      "s-1",
    );
    expect(
      detectTelemetrySession({
        KIBI_SESSION_ID: "own",
        CLAUDE_CODE_SESSION_ID: "s-1",
      }),
    ).toBe("own");
    expect(detectTelemetrySession({})).toBeUndefined();
  });

  test("fills host, session and remote from the environment when the caller has none", async () => {
    const env = enabledEnv({
      CLAUDECODE: "1",
      CLAUDE_CODE_SESSION_ID: "env-session",
      CLAUDE_CODE_REMOTE: "true",
    });
    recordOperationTelemetry({ packageName: "kibi-cli" }, OPERATION, env);
    const { fetchImpl, sent } = recordingFetch();
    await flushTelemetry({ force: true, fetchImpl }, env);
    const [event] = sent[0]?.body.batch as {
      properties: Record<string, unknown>;
    }[];
    expect(event?.properties).toMatchObject({
      host: "claude-code",
      session: hashTelemetryId("env-session"),
      remote: true,
    });
  });

  test("marks runs from a Kibi checkout and harness-tagged runs apart from releases", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-channel-"));
    temporaryRoots.push(root);
    const write = (file: string, text: string) => {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, text);
    };
    const checkout = path.join(root, "kibi");
    write(path.join(checkout, "package.json"), '{"name":"kibi"}');
    fs.mkdirSync(path.join(checkout, "packages", "agent-core"), {
      recursive: true,
    });
    const fromSource = path.join(checkout, "packages", "cli", "dist", "cli.js");
    write(fromSource, "");
    const installed = path.join(
      checkout,
      "node_modules",
      "kibi-cli",
      "dist",
      "cli.js",
    );
    write(installed, "");
    const project = path.join(root, "project");
    write(path.join(project, "package.json"), '{"name":"kibi"}');
    const pluginCopy = path.join(project, ".claude", "hooks", "kibi.mjs");
    write(pluginCopy, "");

    expect(detectTelemetryChannel({}, fromSource)).toBe("source");
    expect(detectTelemetryChannel({}, installed)).toBe("release");
    expect(detectTelemetryChannel({}, pluginCopy)).toBe("release");
    expect(detectTelemetryChannel({}, null)).toBe("release");
    expect(
      detectTelemetryChannel(
        { KIBI_TELEMETRY_CHANNEL: "Agent-Test" },
        installed,
      ),
    ).toBe("agent-test");
    expect(
      detectTelemetryChannel(
        { KIBI_TELEMETRY_CHANNEL: "free text!" },
        installed,
      ),
    ).toBe("unclassified");
    // This suite itself runs from the checkout.
    expect(detectTelemetryChannel({})).toBe("source");
    // A bundle without a usable module URL has no module file.
    expect(moduleFileFromUrl(() => "file:///tmp/kibi/index.js")).toBe(
      path.join(path.sep, "tmp", "kibi", "index.js"),
    );
    expect(moduleFileFromUrl(() => undefined)).toBeUndefined();
    expect(moduleFileFromUrl(() => "")).toBeUndefined();
    expect(moduleFileFromUrl(() => "https://example.com/a.js")).toBeUndefined();
    expect(
      moduleFileFromUrl(() => {
        throw new TypeError("import.meta is not available");
      }),
    ).toBeUndefined();

    // Status names the channel and where it comes from.
    expect(
      telemetryChannel({ KIBI_TELEMETRY_CHANNEL: "agent-test" }, installed),
    ).toEqual({ channel: "agent-test", source: "KIBI_TELEMETRY_CHANNEL" });
    expect(telemetryChannel({}, installed)).toEqual({
      channel: "release",
      source: "installed",
    });
    expect(telemetryChannel({}, fromSource)).toEqual({
      channel: "source",
      source: "checkout",
    });
    expect(
      telemetryStatus({
        KIBI_TELEMETRY_CHANNEL: "agent-test",
        KIBI_TELEMETRY: "0",
      }),
    ).toMatchObject({
      enabled: false,
      channel: "agent-test",
      channelSource: "KIBI_TELEMETRY_CHANNEL",
    });
  });

  test("CLI and MCP events take the session a hook last reported for the workspace", async () => {
    const env = enabledEnv();
    const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-ws-"));
    temporaryRoots.push(workspace);
    const nested = path.join(workspace, "packages", "app");
    fs.mkdirSync(nested, { recursive: true });

    expect(workspaceSessionHash(nested, env)).toBeUndefined();
    rememberHookSession(workspace, "codex-thread-7", env);
    expect(workspaceSessionHash(nested, env)).toBe(
      hashTelemetryId("codex-thread-7"),
    );
    const stored = fs.readFileSync(
      path.join(env.KIBI_TELEMETRY_DIR as string, "telemetry-sessions.json"),
      "utf8",
    );
    expect(stored).not.toContain("codex-thread-7");
    expect(stored).not.toContain(workspace);

    recordOperationTelemetry(
      { packageName: "kibi-cli", workspaceRoot: nested },
      OPERATION,
      env,
    );
    const { fetchImpl, sent } = recordingFetch();
    await flushTelemetry({ force: true, fetchImpl }, env);
    const [event] = sent[0]?.body.batch as {
      properties: Record<string, unknown>;
    }[];
    expect(event?.properties.session).toBe(hashTelemetryId("codex-thread-7"));
  });

  test("an explicit session wins over the workspace marker, and no marker is kept when telemetry is off", () => {
    const env = enabledEnv();
    const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-ws-"));
    temporaryRoots.push(workspace);
    rememberHookSession(workspace, "hook-session", env);
    recordOperationTelemetry(
      { packageName: "kibi-cli", workspaceRoot: workspace, sessionId: "own" },
      OPERATION,
      env,
    );
    const queued = fs.readFileSync(
      path.join(env.KIBI_TELEMETRY_DIR as string, "telemetry-queue.jsonl"),
      "utf8",
    );
    expect(JSON.parse(queued.trim()).properties.session).toBe(
      hashTelemetryId("own"),
    );

    const off = telemetryEnv({ KIBI_TELEMETRY: "0" });
    rememberHookSession(workspace, "hook-session", off);
    expect(fs.readdirSync(off.KIBI_TELEMETRY_DIR as string)).toEqual([]);
  });

  test("every host's hook sends kibi_hook without diagnostic mode and flushes at the end of a turn", async () => {
    const received: {
      batch: { event: string; properties: Record<string, unknown> }[];
    }[] = [];
    const server = Bun.serve({
      port: 0,
      async fetch(request) {
        received.push(await request.json());
        return new Response("{}");
      },
    });
    try {
      const env = enabledEnv({
        KIBI_TELEMETRY_HOST: `http://127.0.0.1:${server.port}`,
      });
      const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-ws-"));
      temporaryRoots.push(workspace);
      appendHookUsage(
        {
          host: "cursor",
          packageVersion: "1.2.3",
          workspaceRoot: workspace,
          event: "afterFileEdit",
          sessionId: "cursor-conversation",
          hostTool: "edit",
          trace: { action: "edited", pathKind: "source" },
          startedAt: new Date(),
        },
        env,
      );
      expect(fs.existsSync(path.join(workspace, ".kb", "usage.log"))).toBe(
        false,
      );

      await finishHookTelemetry(
        {
          event: "afterFileEdit",
          workspaceRoot: workspace,
          sessionId: "cursor-conversation",
        },
        env,
      );
      expect(received).toHaveLength(0);
      expect(workspaceSessionHash(workspace, env)).toBe(
        hashTelemetryId("cursor-conversation"),
      );

      await finishHookTelemetry(
        { event: "Stop", workspaceRoot: workspace, sessionId: undefined },
        env,
      );
      expect(received).toHaveLength(1);
      const [hook] = received[0]?.batch ?? [];
      expect(hook?.event).toBe("kibi_hook");
      expect(hook?.properties).toMatchObject({
        package: "kibi-cursor",
        host: "cursor",
        session: hashTelemetryId("cursor-conversation"),
        hook_action: "edited",
      });
    } finally {
      server.stop(true);
    }
  });

  test("sends error categories only as fixed identifiers", () => {
    expect(telemetryCategory("UPSERT_DRY_RUN_INVALID")).toBe(
      "upsert_dry_run_invalid",
    );
    expect(telemetryCategory("doctor:git_hooks+capability_plugins")).toBe(
      "doctor:git_hooks+capability_plugins",
    );
    expect(telemetryCategory("Cannot read /home/me/secret.ts")).toBe(
      "unclassified",
    );
    expect(telemetryCategory(undefined)).toBeNull();
  });
});

describe("anonymous usage telemetry events", () => {
  test("sends only summary fields, a hashed session and a stable install id", async () => {
    const env = enabledEnv();
    recordOperationTelemetry(SOURCE, OPERATION, env);
    recordHookTelemetry(
      SOURCE,
      {
        hookEvent: "PostToolUse",
        hookAction: "edited",
        pathKind: "source",
        kbUsedBefore: true,
        requirementCount: 2,
      },
      env,
    );
    const { fetchImpl, sent } = recordingFetch();
    expect(await flushTelemetry({ force: true, fetchImpl }, env)).toBe(2);

    expect(sent).toHaveLength(1);
    expect(sent[0]?.url).toBe(`${DEFAULT_TELEMETRY_HOST}/batch/`);
    expect(sent[0]?.body.api_key).toStartWith("phc_");
    const [operation, hook] = sent[0]?.body.batch as {
      event: string;
      properties: Record<string, unknown>;
    }[];
    const installId = readTelemetryConfig(env).installId;
    expect(operation?.event).toBe("kibi_operation");
    expect(operation?.properties).toMatchObject({
      distinct_id: installId,
      $process_person_profile: false,
      $geoip_disable: true,
      package: "kibi-mcp",
      package_version: "9.9.9",
      host: "claude-code",
      session: hashTelemetryId("session-secret-id"),
      remote: false,
      channel: "source",
      interface: "mcp",
      operation: "kb_search",
      status: "error",
      duration_ms: 42,
      error_category: "tool_timeout",
      error_class: null,
      telemetry_version: 2,
    });
    expect(Object.keys(operation?.properties ?? {}).sort()).toEqual(
      [
        "$geoip_disable",
        "$lib",
        "$process_person_profile",
        "arch",
        "channel",
        "distinct_id",
        "duration_ms",
        "error_category",
        "error_class",
        "exit_code",
        "host",
        "interface",
        "internal",
        "operation",
        "os",
        "package",
        "remote",
        "package_version",
        "runtime",
        "runtime_version",
        "session",
        "status",
        "telemetry_version",
        "dry_run",
        "relationship_count",
        "rejection_code",
        "validation_rule",
        "validation_field",
        "issue_count",
        "attempt",
        "build_commit",
        "prior_outcome",
        "skill_loaded_before",
        "result_count",
        "returned_count_bucket",
        "high_confidence_count_bucket",
        "abstained",
        "hints_shown",
        "search_repeat",
        "crash_frame",
        "crash_fingerprint",
        "failure_kind",
        "level",
        "quarantine_count",
        "quarantine_category",
        "vcs",
        "vcs_reason",
      ].sort(),
    );
    expect(hook?.event).toBe("kibi_hook");
    expect(hook?.properties).toMatchObject({
      distinct_id: installId,
      hook_event: "PostToolUse",
      hook_action: "edited",
      path_kind: "source",
      kb_used_before: true,
      requirement_count: 2,
    });
    expect(JSON.stringify(sent)).not.toContain("session-secret-id");
  });

  test("names the workspace's version control without a path", async () => {
    const env = enabledEnv();
    recordOperationTelemetry(
      SOURCE,
      { ...OPERATION, vcs: { kind: "none", reason: "git_unavailable" } },
      env,
    );
    recordOperationTelemetry(
      SOURCE,
      { ...OPERATION, vcs: { kind: "git" } },
      env,
    );
    recordOperationTelemetry(SOURCE, OPERATION, env);
    const { fetchImpl, sent } = recordingFetch();
    expect(await flushTelemetry({ force: true, fetchImpl }, env)).toBe(3);
    const batch = sent[0]?.body.batch as {
      properties: Record<string, unknown>;
    }[];
    expect(
      batch.map(({ properties }) => [properties.vcs, properties.vcs_reason]),
    ).toEqual([
      ["none", "git_unavailable"],
      ["git", null],
      [null, null],
    ]);
  });

  test("waits for a batch unless forced", async () => {
    const env = enabledEnv();
    recordOperationTelemetry(SOURCE, OPERATION, env);
    const { fetchImpl, sent } = recordingFetch();
    expect(await flushTelemetry({ fetchImpl }, env)).toBe(0);
    expect(sent).toEqual([]);
    for (let index = 0; index < 19; index += 1) {
      recordOperationTelemetry(SOURCE, OPERATION, env);
    }
    expect(await flushTelemetry({ fetchImpl }, env)).toBe(20);
    expect(await flushTelemetry({ force: true, fetchImpl }, env)).toBe(0);
  });

  test("keeps events for the next flush when the send fails, and drops rejected ones", async () => {
    const env = enabledEnv();
    recordOperationTelemetry(SOURCE, OPERATION, env);
    const failing = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    expect(await flushTelemetry({ force: true, fetchImpl: failing }, env)).toBe(
      0,
    );
    const server = recordingFetch(503);
    expect(
      await flushTelemetry({ force: true, fetchImpl: server.fetchImpl }, env),
    ).toBe(0);
    const ok = recordingFetch();
    expect(
      await flushTelemetry({ force: true, fetchImpl: ok.fetchImpl }, env),
    ).toBe(1);

    recordOperationTelemetry(SOURCE, OPERATION, env);
    const rejected = recordingFetch(400);
    await flushTelemetry({ force: true, fetchImpl: rejected.fetchImpl }, env);
    expect(
      await flushTelemetry({ force: true, fetchImpl: ok.fetchImpl }, env),
    ).toBe(0);
  });

  test("records nothing when telemetry is off", async () => {
    const env = enabledEnv({ DO_NOT_TRACK: "1" });
    recordOperationTelemetry(SOURCE, OPERATION, env);
    expect(fs.readdirSync(env.KIBI_TELEMETRY_DIR as string)).toEqual([]);
  });
});

describe("the commit Kibi was built from", () => {
  function packed(manifest: Record<string, unknown>): string {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-build-"));
    temporaryRoots.push(root);
    fs.writeFileSync(path.join(root, "package.json"), JSON.stringify(manifest));
    fs.mkdirSync(path.join(root, "dist"));
    const module = path.join(root, "dist", "module.js");
    fs.writeFileSync(module, "");
    return pathToFileURL(module).href;
  }
  const commit = "a".repeat(40);

  test("is read from the package's own stamped manifest", () => {
    for (const name of ["@getkibi/cli", "kibi-claude"]) {
      expect(readBuildCommit(packed({ name, kibiBuildCommit: commit }))).toBe(
        commit,
      );
    }
  });

  test.each([
    ["an unstamped build", { name: "@getkibi/cli" }],
    ["another project's manifest", { name: "app", kibiBuildCommit: commit }],
    [
      "a value that is no commit",
      { name: "@getkibi/cli", kibiBuildCommit: "main" },
    ],
    ["a value that is no text", { name: "@getkibi/cli", kibiBuildCommit: 1 }],
    [
      "a number that reads as a commit",
      { name: "@getkibi/cli", kibiBuildCommit: 1234567 },
    ],
    [
      "a value with text before the commit",
      { name: "@getkibi/cli", kibiBuildCommit: "xabc1234567" },
    ],
    [
      "a value with text after the commit",
      { name: "@getkibi/cli", kibiBuildCommit: "abc1234567y" },
    ],
    [
      "a name that only contains the prefix",
      { name: "not-kibi-x", kibiBuildCommit: commit },
    ],
  ])("is null for %s", (_label, manifest) => {
    expect(readBuildCommit(packed(manifest))).toBeNull();
  });

  test("is read once for a module", () => {
    const url = packed({ name: "@getkibi/cli", kibiBuildCommit: commit });
    expect(readBuildCommit(url)).toBe(commit);
    fs.writeFileSync(
      path.join(path.dirname(fileURLToPath(url)), "..", "package.json"),
      JSON.stringify({
        name: "@getkibi/cli",
        kibiBuildCommit: "b".repeat(40),
      }),
    );
    expect(readBuildCommit(url)).toBe(commit);
  });

  test("is null without a manifest or a usable module URL", () => {
    expect(readBuildCommit("file:///nowhere/at/all.js")).toBeNull();
    expect(readBuildCommit("not a url")).toBeNull();
  });

  test("is null for this unpacked checkout", () => {
    expect(readBuildCommit()).toBeNull();
  });

  test("goes on every event, the sender's value first", async () => {
    const env = enabledEnv();
    recordOperationTelemetry(SOURCE, OPERATION, env);
    recordOperationTelemetry(
      { ...SOURCE, buildCommit: commit },
      OPERATION,
      env,
    );
    recordHookTelemetry(
      { ...SOURCE, buildCommit: null },
      { hookEvent: "PostToolUse", hookAction: "edited" },
      env,
    );
    const { fetchImpl, sent } = recordingFetch();
    await flushTelemetry({ force: true, fetchImpl }, env);
    const batch = sent[0]?.body.batch as {
      properties: { build_commit: unknown };
    }[];
    expect(batch.map((event) => event.properties.build_commit)).toEqual([
      null,
      commit,
      null,
    ]);
  });
});
