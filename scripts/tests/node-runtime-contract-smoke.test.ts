import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  CONSUMER_SOURCES,
  DIRECT_PACKAGES,
  FOLLOW_UP_UPSERTS,
  MCP_CALLS,
  REQUIREMENT_PAYLOAD,
  assertDaemonRunning,
  assertDirectTarballs,
  assertDoctorSwipl,
  assertEnvelopeMentions,
  assertEsmResult,
  assertHostSurfaced,
  assertMcpResult,
  assertMcpTools,
  assertNoViolations,
  assertPureNodeRuntime,
  assertSameDaemon,
  assertUpserted,
  clipOutput,
  collectJsonStrings,
  commandResult,
  consumerEnv,
  consumerPackageJson,
  createRpcRouter,
  esmProbeScript,
  hostHookEnv,
  hostHookSpecs,
  hostStateDirName,
  npmInstallCommand,
  packageBinPath,
  parseJson,
  parseSmokeArgs,
  smokeFailure,
  smokeSettings,
  smokeSummary,
  swiplOnPath,
} from "../node-runtime-contract.mjs";

const REPO_ROOT = path.resolve(import.meta.dir, "..", "..");

describe("node-runtime-contract-smoke helpers", () => {
  test("assertPureNodeRuntime rejects Bun globals, Node < 22, and mismatched expected major", () => {
    expect(() =>
      assertPureNodeRuntime({
        globals: { Bun: {} },
        nodeVersion: "24.21.0",
      }),
    ).toThrow(/Node\.js, not Bun/);
    // With no arguments it judges the running process, which here is Bun.
    expect(() => assertPureNodeRuntime()).toThrow(/Node\.js, not Bun/);

    expect(() =>
      assertPureNodeRuntime({
        globals: {},
        nodeVersion: "20.18.1",
      }),
    ).toThrow(/Expected Node\.js >= 22/);

    expect(() =>
      assertPureNodeRuntime({
        globals: {},
        nodeVersion: "24.21.0",
        expectedMajor: 22,
      }),
    ).toThrow(/Expected Node\.js major 22/);

    expect(
      assertPureNodeRuntime({
        globals: {},
        nodeVersion: "22.14.0",
        expectedMajor: 22,
      }),
    ).toBe(22);

    expect(
      assertPureNodeRuntime({
        globals: {},
        nodeVersion: "24.21.0",
        expectedMajor: 24,
      }),
    ).toBe(24);
  });

  test("parseSmokeArgs parses --tarballs, --expect-node-major, and --repo-root and rejects invalid inputs", () => {
    const parsed = parseSmokeArgs([
      "--tarballs",
      "packages",
      "--expect-node-major",
      "22",
      "--repo-root",
      ".",
    ]);
    expect(parsed).toEqual({
      packagesDir: path.resolve("packages"),
      expectedMajor: 22,
      repoRoot: path.resolve("."),
    });

    expect(() => parseSmokeArgs([])).toThrow(
      /Usage: node-runtime-contract-smoke/,
    );
    expect(() =>
      parseSmokeArgs(["--tarballs", "packages", "--expect-node-major", "20"]),
    ).toThrow(/Invalid --expect-node-major/);
    expect(() =>
      parseSmokeArgs(["--tarballs", "packages", "--unknown"]),
    ).toThrow(/Unknown argument: --unknown/);
  });
});

describe("how the smoke judges what it runs", () => {
  test("command output is trimmed and long output is cut at 4000 characters", () => {
    expect(clipOutput("  done\n")).toBe("done");
    expect(clipOutput(undefined)).toBe("");
    expect(clipOutput("x".repeat(4001))).toBe(`${"x".repeat(4000)}\n...`);
  });

  test("a failed or unstartable command throws unless failure is allowed", () => {
    const failed = { status: 3, stdout: "out", stderr: "boom" };
    expect(() => commandResult("npm i", failed)).toThrow(/`npm i` exited 3$/);
    expect(() => commandResult("kibi", failed, { reportStderr: true })).toThrow(
      "`kibi` exited 3: boom",
    );
    expect(commandResult("kibi", failed, { allowFailure: true })).toEqual(
      failed,
    );
    expect(commandResult("ok", { status: 0 })).toEqual({
      status: 0,
      stdout: "",
      stderr: "",
    });
    expect(() =>
      commandResult(
        "x",
        { error: new Error("ENOENT") },
        { allowFailure: true },
      ),
    ).toThrow("ENOENT");
  });

  test("the consumer runs without the caller's Kibi redirections", () => {
    const base = {
      PATH: "/bin",
      KIBI_SWIPL: "system",
      KIBI_BRANCH: "x",
      KIBI_WORKSPACE: "/w",
      NODE_ENV: "test",
    };
    expect(consumerEnv(base)).toEqual({ PATH: "/bin" });
    expect(base.KIBI_SWIPL).toBe("system");
    expect(smokeSettings("/r", "/r/rt")).toMatchObject({
      KIBI_RUNTIME_DIR: "/r/rt",
      KIBI_TELEMETRY: "0",
      npm_config_cache: path.join("/r", "npm-cache"),
    });
  });

  test("swipl is looked up on PATH or Path, under both executable names", () => {
    const found = path.join("/b", "swipl.exe");
    const exists = (file: string): boolean => file === found;
    const value = ["", "/a", "/b"].join(path.delimiter);
    expect(swiplOnPath({ PATH: value }, exists)).toBe(found);
    expect(swiplOnPath({ Path: value }, exists)).toBe(found);
    expect(swiplOnPath({}, exists)).toBeUndefined();
  });

  test("direct packages are required and every other tarball overrides npm", () => {
    const tarballs = Object.fromEntries(
      DIRECT_PACKAGES.map((name) => [name, `/t/${name}.tgz`]),
    );
    expect(() => assertDirectTarballs(tarballs, "packages")).not.toThrow();
    expect(() => assertDirectTarballs({}, "packages")).toThrow(
      "Missing @getkibi/core tarball under packages",
    );
    const manifest = JSON.parse(
      consumerPackageJson({ ...tarballs, "kibi-extra": "/t/extra.tgz" }),
    );
    expect(manifest.overrides).toEqual({ "kibi-extra": "file:/t/extra.tgz" });
    const command = npmInstallCommand(tarballs);
    for (const name of DIRECT_PACKAGES)
      expect(command).toContain(JSON.stringify(`/t/${name}.tgz`));
  });

  test("a bin comes from either manifest form and non-JSON output is named", () => {
    expect(packageBinPath("/p", { bin: "a.js" }, "pkg", "x")).toBe(
      path.join("/p", "a.js"),
    );
    expect(packageBinPath("/p", { bin: { x: "b.js" } }, "pkg", "x")).toBe(
      path.join("/p", "b.js"),
    );
    expect(() => packageBinPath("/p", {}, "pkg", "x")).toThrow(
      "pkg declares no x bin",
    );
    expect(parseJson('{"a":1}', "kibi doctor")).toEqual({ a: 1 });
    expect(() => parseJson("oops", "kibi doctor")).toThrow(
      /kibi doctor did not print JSON/,
    );
  });

  test("doctor must have passed its SWI-Prolog check", () => {
    const check = (extra: object) => ({
      checks: [{ name: "SWI-Prolog", ...extra }],
    });
    expect(
      assertDoctorSwipl(
        check({ passed: true, details: { source: "PATH", version: "10.0" } }),
      ),
    ).toBe("doctor (PATH 10.0)");
    expect(assertDoctorSwipl(check({ passed: true }))).toBe(
      "doctor (unknown )",
    );
    expect(() => assertDoctorSwipl(check({ passed: false }))).toThrow(
      /SWI-Prolog check failed/,
    );
    expect(() => assertDoctorSwipl({})).toThrow(/SWI-Prolog check failed/);
  });

  test("CLI envelopes, violations and the persistent daemon are checked", () => {
    expect(() => assertUpserted({ status: "success" })).not.toThrow();
    expect(() => assertUpserted({ status: "error" })).toThrow(/upsert failed/);
    const found = { status: "success", data: [{ id: "REQ-x" }] };
    expect(() =>
      assertEnvelopeMentions("search", found, "REQ-x"),
    ).not.toThrow();
    expect(() => assertEnvelopeMentions("query", found, "REQ-y")).toThrow(
      /kibi query did not return REQ-y/,
    );
    for (const clean of [
      { structuredContent: { violations: [] } },
      { data: { violations: [] } },
      { violations: [] },
    ])
      expect(() => assertNoViolations(clean)).not.toThrow();
    expect(() => assertNoViolations({ data: { violations: [1] } })).toThrow(
      /zero violations/,
    );
    expect(() => assertNoViolations({})).toThrow(/zero violations/);

    expect(assertDaemonRunning({ running: true, pid: 7 })).toBe(7);
    expect(() => assertDaemonRunning({ running: false, pid: 7 })).toThrow(
      /to be running/,
    );
    expect(() =>
      assertSameDaemon({ running: true, pid: 7 }, 7, "across CLI calls"),
    ).not.toThrow();
    expect(() =>
      assertSameDaemon({ running: true, pid: 8 }, 7, "across CLI calls"),
    ).toThrow(/PID 7 to persist across CLI calls/);
  });

  test("the MCP server must list the tools and answer each call", () => {
    const tools = MCP_CALLS.map(([name]) => ({ name }));
    expect(() =>
      assertMcpTools({ tools: [...tools, { name: "kb_upsert" }] }),
    ).not.toThrow();
    expect(() => assertMcpTools({ tools })).toThrow(/missing kb_upsert/);
    expect(() => assertMcpTools(undefined)).toThrow(/missing kb_status/);
    expect(() => assertMcpResult("kb_check", {}, undefined)).not.toThrow();
    expect(() =>
      assertMcpResult("kb_query", { content: "REQ-x" }, "REQ-x"),
    ).not.toThrow();
    expect(() => assertMcpResult("kb_query", {}, "REQ-x")).toThrow(
      /mcp kb_query failed/,
    );
    expect(() =>
      assertMcpResult("kb_check", { isError: true }, undefined),
    ).toThrow(/mcp kb_check failed/);
  });

  test("replies are matched to requests; errors, exits and silence reject", async () => {
    const written: string[] = [];
    const rpc = createRpcRouter({
      write: (text: string) => written.push(text),
      stderr: () => "server log",
      timeoutMs: 30,
    });
    const first = rpc.request("tools/list");
    const second = rpc.request("tools/call", { name: "kb_check" });
    const third = rpc.request("kb_slow");
    rpc.notify("notifications/initialized");
    expect(written.map((line) => JSON.parse(line))).toEqual([
      { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} },
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "kb_check" },
      },
      { jsonrpc: "2.0", id: 3, method: "kb_slow", params: {} },
      { jsonrpc: "2.0", method: "notifications/initialized" },
    ]);
    for (const noise of ["", "log line", "null", '{"id":99,"result":1}'])
      rpc.receive(noise);
    rpc.receive('{"id":2,"error":{"code":-1}}');
    rpc.receive('{"id":1,"result":{"tools":[]}}');
    expect(await first).toEqual({ tools: [] });
    await expect(second).rejects.toThrow('{"code":-1}');
    await expect(third).rejects.toThrow("kb_slow timed out:\nserver log");

    const pending = rpc.request("tools/list");
    rpc.fail("SIGKILL");
    await expect(pending).rejects.toThrow(
      "kibi-mcp exited (SIGKILL):\nserver log",
    );
  });

  test("the consumer's records and symbols name one another", () => {
    const [scenario, link, proof] = FOLLOW_UP_UPSERTS.map(
      ([, payload]) => payload,
    );
    expect(link.id).toBe(REQUIREMENT_PAYLOAD.id);
    expect(link.relationships[0].to).toBe(scenario.id);
    expect(proof.relationships[0].to).toBe(scenario.id);
    const { symbols } = Bun.YAML.parse(
      CONSUMER_SOURCES[".kb/symbols.yaml"],
    ) as {
      symbols: Array<{
        qualifiedName: string;
        sourceFile: keyof typeof CONSUMER_SOURCES;
        title: string;
        relationships: Array<{ target: string }>;
      }>;
    };
    expect(symbols).toHaveLength(2);
    for (const symbol of symbols) {
      expect(CONSUMER_SOURCES[symbol.sourceFile]).toContain(symbol.title);
      expect(symbol.qualifiedName).toBe(
        `${symbol.sourceFile}::${symbol.title}`,
      );
      expect(symbol.relationships.map((r) => r.target)).toEqual([
        REQUIREMENT_PAYLOAD.id,
        proof.id,
      ]);
    }
  });

  test("the ESM probe imports the packed entrypoints and its answer is checked", () => {
    const script = esmProbeScript("/consumer");
    for (const file of [
      "runtime/dist/index.js",
      "opencode/dist/index.js",
      "opencode/dist/config.js",
    ])
      expect(script).toContain(
        pathToFileURL(path.join("/consumer/node_modules/@getkibi", file)).href,
      );
    expect(() =>
      assertEsmResult({ runtimeExports: 2, opencode: "ok" }),
    ).not.toThrow();
    expect(() =>
      assertEsmResult({ runtimeExports: 0, opencode: "ok" }),
    ).toThrow(/Unexpected ESM probe output/);
  });

  test("each host's runner exists, gets its own state and must surface the rule", () => {
    const specs = hostHookSpecs({ project: "/consumer", repoRoot: REPO_ROOT });
    expect(specs.map((spec) => spec.host)).toEqual([
      "codex (packed)",
      "cursor (packed)",
      "claude (bundle)",
      "zcode (bundle)",
      "antigravity (bundle)",
      "vibe (bundle)",
    ]);
    for (const spec of specs) {
      // Packed runners live in the consumer install; the rest are committed.
      if (spec.host.endsWith("(bundle)"))
        expect(existsSync(spec.bundle)).toBe(true);
      else expect(spec.bundle.startsWith(path.join("/consumer"))).toBe(true);
      for (const payload of spec.payloads)
        expect(payload.cwd).toBe("/consumer");
    }
    expect(hostStateDirName("claude (bundle)")).toBe(
      "host-state-claude-bundle-",
    );
    expect(hostHookEnv({ A: "1" }, specs[2], "/s")).toEqual({
      A: "1",
      CLAUDE_PLUGIN_DATA: "/s",
      KIBI_CONFIRM_FIRM_EDITS: "1",
    });
    const output = collectJsonStrings(
      JSON.stringify({ a: [{ b: REQUIREMENT_PAYLOAD.id }], c: 1, d: null }),
    );
    expect(output).toBe(REQUIREMENT_PAYLOAD.id);
    expect(collectJsonStrings(" ")).toBe("");
    expect(() => assertHostSurfaced("codex", ["", output])).not.toThrow();
    expect(() => assertHostSurfaced("codex", ["nothing"])).toThrow(
      /Host codex did not surface REQ-node-matrix-smoke/,
    );
  });

  test("the summary lists the completed steps and a failure names the script", () => {
    expect(
      smokeSummary(["cli init"], {
        platform: "linux",
        arch: "x64",
        versions: { node: "22.0.0" },
      }),
    ).toBe(
      "Kibi Node.js runtime contract passed on linux-x64 (Node 22.0.0):\n- cli init",
    );
    expect(smokeFailure(new Error("boom"))).toBe(
      "node-runtime-contract-smoke: boom",
    );
    expect(smokeFailure("plain")).toBe("node-runtime-contract-smoke: plain");
  });
});
