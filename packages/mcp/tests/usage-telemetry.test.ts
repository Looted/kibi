import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { MODEL_ROUTES, dispatchComposite } from "@getkibi/runtime";
import type { PrologProcess } from "@getkibi/runtime";
import { handleKbQuery } from "../src/tools/query.js";
import { handleKbSkillsLoad, handleKbSkillsRead } from "../src/tools/skills.js";
import { recordMcpToolTelemetry } from "../src/usage-telemetry";
import { restoreProcessEnv } from "./helpers/process-env.js";

const savedEnv = { ...process.env };
const temporaryRoots: string[] = [];

afterEach(() => {
  restoreProcessEnv(savedEnv);
  for (const root of temporaryRoots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

describe("MCP anonymous usage telemetry", () => {
  test("queues one summary event per tool call with the error category", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-mcp-telem-"));
    temporaryRoots.push(directory);
    process.env.KIBI_TELEMETRY = "1";
    process.env.KIBI_TELEMETRY_DIR = directory;

    recordMcpToolTelemetry({
      operation: "kb_search",
      startedAt: new Date(),
      status: "success",
    });
    recordMcpToolTelemetry({
      operation: "kb_upsert",
      startedAt: new Date(),
      status: "error",
      error: new Error("stale_snapshot: /home/me/private/.kb was rebuilt"),
    });

    const text = fs.readFileSync(
      path.join(directory, "telemetry-queue.jsonl"),
      "utf8",
    );
    const events = text
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    expect(events.map((event) => event.event)).toEqual([
      "kibi_operation",
      "kibi_operation",
    ]);
    expect(events[0].properties).toMatchObject({
      package: "kibi-mcp",
      interface: "mcp",
      operation: "kb_search",
      status: "success",
      error_category: null,
    });
    expect(events[1].properties).toMatchObject({
      operation: "kb_upsert",
      status: "error",
      error_category: "stale_snapshot",
    });
    expect(text).not.toContain("/home/me/private");
  });

  test("names a returned failure by its error code and the host by its client name", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-mcp-telem-"));
    temporaryRoots.push(directory);
    for (const name of [
      "KIBI_HOST",
      "KIBI_MCP_HOST",
      "CLAUDECODE",
      "CURSOR_AGENT",
      "CODEX_SANDBOX",
      "CODEX_THREAD_ID",
      "GEMINI_CLI",
      "OPENCODE",
      "AI_AGENT",
    ]) {
      Reflect.deleteProperty(process.env, name);
    }
    process.env.KIBI_TELEMETRY = "1";
    process.env.KIBI_TELEMETRY_DIR = directory;

    recordMcpToolTelemetry({
      operation: "kb_validate_upsert",
      startedAt: new Date(),
      status: "error",
      clientName: "claude-code",
      result: {
        status: "error",
        error: { code: "UPSERT_DRY_RUN_INVALID", message: "REQ-secret" },
      },
    });
    recordMcpToolTelemetry({
      operation: "kb_status",
      startedAt: new Date(),
      status: "success",
      result: { status: "success" },
    });

    const text = fs.readFileSync(
      path.join(directory, "telemetry-queue.jsonl"),
      "utf8",
    );
    const [failed, passed] = text
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line).properties);
    expect(failed).toMatchObject({
      host: "claude-code",
      error_category: "upsert_dry_run_invalid",
    });
    expect(passed).toMatchObject({ host: "unknown", error_category: null });
    expect(text).not.toContain("REQ-secret");
  });

  test("counts refusals as rejected and faults as errors with their class", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-mcp-telem-"));
    temporaryRoots.push(directory);
    process.env.KIBI_TELEMETRY = "1";
    process.env.KIBI_TELEMETRY_DIR = directory;
    const call = (input: { error?: unknown; result?: unknown }) =>
      recordMcpToolTelemetry({
        operation: "kb_upsert",
        startedAt: new Date(),
        status: "error",
        ...input,
      });

    // A message the diagnostic classifier names keeps that name.
    call({ error: new Error("Entity validation failed: REQ-secret") });
    // A coded rejection the classifier cannot name is known by its code.
    call({
      error: Object.assign(new Error("Upsert of REQ-secret refused"), {
        code: "UNCOMPILED_SOURCE",
      }),
    });
    // A fault with a code and a class stays an error.
    call({
      error: Object.assign(new TypeError("open /home/me/x"), {
        code: "ENOENT",
      }),
    });
    // Nothing more specific than the handler fallback.
    call({ error: new Error("something broke at /home/me/y") });
    call({ error: { code: 42 } });
    call({ result: { status: "error" } });
    call({
      result: { status: "error", error: { code: "UPSERT_DRY_RUN_INVALID" } },
    });

    const text = fs.readFileSync(
      path.join(directory, "telemetry-queue.jsonl"),
      "utf8",
    );
    const outcomes = text
      .trim()
      .split("\n")
      .map((line) => {
        const { status, error_category, error_class } =
          JSON.parse(line).properties;
        return [status, error_category, error_class];
      });
    expect(outcomes).toEqual([
      ["rejected", "entity_validation_failed", null],
      ["rejected", "uncompiled_source", null],
      ["error", "enoent", "TypeError"],
      ["error", "handler_error", null],
      ["error", "handler_error", null],
      ["error", null, null],
      ["rejected", "upsert_dry_run_invalid", null],
    ]);
    expect(text).not.toContain("/home/me");
    expect(text).not.toContain("REQ-secret");
  });

  test("an unknown skill or resource is rejected with its code, not an error", async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-mcp-telem-"));
    temporaryRoots.push(directory);
    process.env.KIBI_TELEMETRY = "1";
    process.env.KIBI_TELEMETRY_DIR = directory;
    const refused = async (operation: string, call: Promise<unknown>) => {
      const error = await call.catch((thrown: unknown) => thrown);
      recordMcpToolTelemetry({
        operation,
        startedAt: new Date(),
        status: "error",
        error,
      });
    };
    await refused(
      "kb_skills_load",
      handleKbSkillsLoad({ id: "unknown-skill" }),
    );
    await refused(
      "kb_skills_read",
      handleKbSkillsRead({ id: "kibi-usage", resource: "resources/none.md" }),
    );
    const outcomes = fs
      .readFileSync(path.join(directory, "telemetry-queue.jsonl"), "utf8")
      .trim()
      .split("\n")
      .map((line) => {
        const { status, error_category, error_class } =
          JSON.parse(line).properties;
        return [status, error_category, error_class];
      });
    expect(outcomes).toEqual([
      ["rejected", "skill_not_found", null],
      ["rejected", "skill_resource_not_found", null],
    ]);
  });

  test("a kb_query input mistake is rejected, and a crash inside it is named by its cause", async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-mcp-telem-"));
    temporaryRoots.push(directory);
    process.env.KIBI_TELEMETRY = "1";
    process.env.KIBI_TELEMETRY_DIR = directory;
    const prolog = {
      query: async () => {
        throw new RangeError("engine crashed");
      },
    } as unknown as PrologProcess;
    for (const args of [
      { includeBody: true },
      { offset: -1 },
      { factKind: "subject", predicate: "p" },
      { type: "req" },
    ]) {
      const error = await handleKbQuery(prolog, args as never).catch(
        (thrown: unknown) => thrown,
      );
      recordMcpToolTelemetry({
        operation: "kb_query",
        startedAt: new Date(),
        status: "error",
        error,
      });
    }
    const events = fs
      .readFileSync(path.join(directory, "telemetry-queue.jsonl"), "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line).properties);
    expect(
      events.map(({ status, error_category, error_class }) => [
        status,
        error_category,
        error_class,
      ]),
    ).toEqual([
      ["rejected", "validation_failed", null],
      ["rejected", "validation_failed", null],
      ["rejected", "validation_failed", null],
      ["error", "handler_error", "RangeError"],
    ]);
  });

  test("a thrown error's own code counts only when the classifier names nothing and it is a non-empty string on an object", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-mcp-telem-"));
    temporaryRoots.push(directory);
    process.env.KIBI_TELEMETRY = "1";
    process.env.KIBI_TELEMETRY_DIR = directory;
    const call = (error: unknown) =>
      recordMcpToolTelemetry({
        operation: "kb_upsert",
        startedAt: new Date(),
        status: "error",
        error,
      });

    // The classifier's name wins over the error's own code.
    call(
      Object.assign(new Error("Entity validation failed: REQ-secret"), {
        code: "OTHER_CODE",
      }),
    );
    // A thrown null, a function carrying a code and an empty code have no
    // usable code of their own.
    call(null);
    call(Object.assign(() => undefined, { code: "FUNCTION_CODE" }));
    call(Object.assign(new Error("something broke"), { code: "" }));
    // A plain wrapper takes the code of the error it wraps.
    call(
      new Error("Upsert execution failed: x", {
        cause: Object.assign(new Error("x"), { code: "ENOENT" }),
      }),
    );

    const categories = fs
      .readFileSync(path.join(directory, "telemetry-queue.jsonl"), "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line).properties.error_category);
    expect(categories).toEqual([
      "entity_validation_failed",
      "handler_error",
      "handler_error",
      "handler_error",
      "enoent",
    ]);
  });

  test("derives struggle signals from the tool's arguments and result", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-mcp-telem-"));
    temporaryRoots.push(directory);
    process.env.KIBI_TELEMETRY = "1";
    process.env.KIBI_TELEMETRY_DIR = directory;
    const args = {
      type: "req",
      id: "REQ-secret",
      relationships: [{ type: "relates_to", from: "REQ-secret", to: "REQ-y" }],
    };
    recordMcpToolTelemetry({
      operation: "kb_validate_upsert",
      startedAt: new Date(),
      status: "error",
      args,
      result: {
        status: "error",
        error: { code: "UPSERT_DRY_RUN_INVALID", message: "REQ-secret" },
        data: {
          valid: false,
          rejection: {
            code: "INCOMPLETE_PROPOSITIONS",
            issues: [
              { rule: "inventory_missing", field: "semantic_inventory" },
            ],
          },
        },
      },
    });
    recordMcpToolTelemetry({
      operation: "kb_search",
      startedAt: new Date(),
      status: "success",
      args: { query: "secret question" },
      result: {
        status: "success",
        data: {
          count: 7,
          returned: 5,
          answer: { governing: [{ id: "REQ-secret-1" }] },
        },
      },
    });

    const text = fs.readFileSync(
      path.join(directory, "telemetry-queue.jsonl"),
      "utf8",
    );
    const [validate, search] = text
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line).properties);
    expect(validate).toMatchObject({
      status: "rejected",
      error_category: "upsert_dry_run_invalid",
      rejection_code: "incomplete_propositions",
      validation_rule: "inventory_missing",
      validation_field: "semantic_inventory",
      dry_run: true,
      relationship_count: "1",
      attempt: "1",
    });
    expect(search).toMatchObject({
      result_count: "6-10",
      returned_count_bucket: "2-5",
      high_confidence_count_bucket: "1",
      abstained: false,
      search_repeat: false,
    });
    expect(text).not.toContain("REQ-secret");
    expect(text).not.toContain("secret question");
  });

  test("a dispatchComposite validation failure is rejected with rule and field", async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-mcp-telem-"));
    temporaryRoots.push(directory);
    process.env.KIBI_TELEMETRY = "1";
    process.env.KIBI_TELEMETRY_DIR = directory;
    for (const args of [
      {},
      { mode: "predicates", statement: "Orders must ship." },
    ]) {
      const error = await dispatchComposite(
        "mode",
        MODEL_ROUTES,
        args,
        {} as never,
      ).catch((thrown: unknown) => thrown);
      recordMcpToolTelemetry({
        operation: "kb_model",
        startedAt: new Date(),
        status: "error",
        args,
        error,
      });
    }
    const events = fs
      .readFileSync(path.join(directory, "telemetry-queue.jsonl"), "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line).properties);
    expect(
      events.map(
        ({
          status,
          error_category,
          error_class,
          validation_rule,
          validation_field,
        }) => [
          status,
          error_category,
          error_class,
          validation_rule,
          validation_field,
        ],
      ),
    ).toEqual([
      ["rejected", "validation_failed", null, "enum", "mode"],
      ["rejected", "validation_failed", null, "required", "text"],
    ]);
  });

  test("queues nothing when telemetry is off", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-mcp-telem-"));
    temporaryRoots.push(directory);
    process.env.KIBI_TELEMETRY = "0";
    process.env.KIBI_TELEMETRY_DIR = directory;
    recordMcpToolTelemetry({
      operation: "kb_search",
      startedAt: new Date(),
      status: "success",
    });
    expect(fs.readdirSync(directory)).toEqual([]);
  });
});
