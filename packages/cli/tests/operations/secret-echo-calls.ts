/**
 * The repository, the calls and the writes the secret tests share: what one
 * call answers, and the usage log and signals it leaves.
 */

import { afterAll, beforeAll } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import { loadOperationSpec } from "../../src/cli-operation-loader.js";
import { executeOperation } from "../../src/cli-protocol.js";
import { appendCliDiagnosticUsage } from "../../src/public/diagnostic-usage.js";
import type { OperationName } from "../../src/public/operations/types.js";
import { createCliRuntime } from "../../src/runtime/cli-runtime.js";
import { operationTelemetrySignals } from "../../src/telemetry-details.js";

export type Input = Record<string, unknown>;

const KIBI_CLI = path.resolve(import.meta.dir, "../../bin/kibi");
export const STATEMENT =
  "API keys must expire ninety days after they are created.";

const POOL =
  "The postgres pool must report its status, data, success and title.";

export let workspace: string;

/** A repository of its own for the calls of one test file. */
export function useWorkspace(): void {
  beforeAll(async () => {
    workspace = mkdtempSync(path.join(os.tmpdir(), "kibi-secrets-"));
    const write = (file: string, content: string) => {
      mkdirSync(path.dirname(path.join(workspace, file)), { recursive: true });
      writeFileSync(path.join(workspace, file), content);
    };
    const run = (command: string, args: string[]) =>
      execFileSync(command, args, {
        cwd: workspace,
        stdio: "pipe",
        timeout: 180_000,
      });
    run("git", ["init", "-q", "-b", "main"]);
    run("node", [KIBI_CLI, "init"]);
    write(
      "src/keys.ts",
      "export function expireKey(): boolean { return true; }\n",
    );
    write(
      ".kb/requirements/REQ-key-expiry.md",
      `---\nid: REQ-key-expiry\ntitle: API keys expire\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
    );
    write(
      ".kb/requirements/REQ-firm-keys.md",
      `---\nid: REQ-firm-keys\ntitle: Keys are firm\ntype: req\nstatus: open\nfirmness: firm\norigin:\n  kind: human\n  ref: Keys are firm.\n  recorded_at: 2026-01-01T00:00:00.000Z\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
    );
    run("git", ["add", "-A"]);
    run("git", [
      "-c",
      "user.name=t",
      "-c",
      "user.email=t@example.com",
      "commit",
      "--no-verify",
      "-q",
      "-m",
      "base",
    ]);
    run("node", [KIBI_CLI, "sync"]);
    write(
      ".kb/requirements/REQ-postgres-pool.md",
      `---\nid: REQ-postgres-pool\ntitle: Postgres status data success title\nstatus: open\nsource: docs/postgres.md\nsemantic_text: ${POOL}\n---\n\n${POOL}\n`,
    );
    run("node", [KIBI_CLI, "sync"]);
    await answer("kb_upsert", {
      type: "symbol",
      id: "SYM-expire-key",
      title: "expireKey",
      status: "active",
      sourceFile: "src/keys.ts",
      relationships: [
        { type: "implements", target: "REQ-key-expiry" },
        { type: "implements", target: "REQ-firm-keys" },
      ],
    });
  }, 600_000);

  afterAll(() => {
    spawnSync("node", [KIBI_CLI, "engine", "stop"], {
      cwd: workspace,
      timeout: 60_000,
    });
    rmSync(workspace, { recursive: true, force: true });
  }, 180_000);
}

/** What one call answers, and the usage log and signals it leaves. */
export async function answer(
  operation: OperationName,
  input: Input,
  { echoes = false } = {},
): Promise<string> {
  const spec = await loadOperationSpec(operation);
  const runtime = createCliRuntime({ workspaceRoot: workspace });
  const opened = await runtime.open(spec, { workspaceRoot: workspace });
  const result = await executeOperation(operation, input, opened);
  if (result.exitCode === 0 && spec.effects.includes("kb-write"))
    await runtime.afterSuccess(spec, opened);
  await runtime.close(opened, { status: "success", result });
  const envelope = JSON.parse(result.stdout ?? "null") as unknown;
  const logPath = path.join(workspace, ".kb", "usage.log");
  rmSync(logPath, { force: true });
  appendCliDiagnosticUsage({
    workspaceRoot: workspace,
    logPath,
    tool: operation,
    businessArgs: input,
    telemetry: null,
    startedAt: new Date(),
    status: "error",
    result: envelope,
    error: result.stderr ?? "",
  });
  const signals = operationTelemetrySignals({
    operation,
    args: input,
    result: envelope,
  });
  // An accepted call answers what it wrote; only its log is held to this.
  const accepted = result.exitCode === 0;
  return [
    accepted && !echoes ? "" : result.stdout,
    result.stderr,
    readFileSync(logPath, "utf8"),
    // The retry key holds the id as sent, and is only ever recorded hashed.
    JSON.stringify({ ...signals, retryKey: undefined }),
  ].join("\n");
}

export const code = [{ file: "src/keys.ts", symbol: "expireKey" }];
export const review = {
  requirementId: "REQ-key-expiry",
  sourceFile: "src/keys.ts",
  symbol: "expireKey",
  verdict: "keeps",
  note: "the change keeps it",
};
export const upsert = {
  type: "req",
  id: "REQ-secret-case",
  why: "Audit.",
  properties: { title: "Keys", status: "open" },
  document: { body: STATEMENT },
};
export const record = {
  statement: "Session tokens must be replaced weekly.",
  why: "Audit.",
  saidBy: "agent",
  code,
};

/** A write, and where its own fields are. */
export type Write = Readonly<{
  base: Input;
  /** The field a declared string goes in. */
  declared: string;
  /** The input with `entry` added to a row of one of its lists. */
  row: (entry: Input) => Input;
  /** Two names of one field, given the two values. */
  conflict: (one: unknown, other: unknown) => Input;
}>;

const rows = (key: string, row: Input) => (entry: Input) => ({
  [key]: [{ ...row, ...entry }],
});

export const WRITES: Readonly<Record<string, Write>> = {
  kb_upsert: {
    base: upsert,
    declared: "why",
    row: rows("relationships", { type: "relates_to", to: "REQ-key-expiry" }),
    conflict: (one, other) => ({ why: one, rationale: other }),
  },
  kb_validate_upsert: {
    base: upsert,
    declared: "why",
    row: rows("relationships", { type: "relates_to", to: "REQ-key-expiry" }),
    conflict: (one, other) => ({ why: one, rationale: other }),
  },
  kb_record: {
    base: record,
    declared: "statement",
    row: rows("code", code[0] as Input),
    conflict: (one, other) => ({ why: one, rationale: other }),
  },
  kb_supersede: {
    base: { from: "REQ-key-expiry", to: "REQ-absent", reason: "Weekly now." },
    declared: "reason",
    row: rows("plannedFacts", { type: "fact", id: "FACT-x" }),
    conflict: (one, other) => ({ reason: one, why: other }),
  },
  kb_review_firm_edit: {
    base: { reviews: [review] },
    declared: "note",
    row: rows("reviews", review),
    conflict: (one, other) => ({
      reviews: [{ ...review, note: one }],
      note: other,
    }),
  },
  kb_delete: {
    base: { ids: ["REQ-absent"] },
    declared: "approvedPlanHash",
    row: rows("relationships", {
      type: "relates_to",
      from: "REQ-absent",
      to: "REQ-key-expiry",
    }),
    conflict: (one, other) => ({
      approvedPlanHash: one,
      approved_plan_hash: other,
    }),
  },
  kb_apply_plan: {
    base: { approvedPlanHash: "a".repeat(64), plan: {} },
    declared: "approvedPlanHash",
    row: (entry) => ({ plan: { actions: [entry] } }),
    conflict: (one, other) => ({
      approvedPlanHash: one,
      approved_plan_hash: other,
    }),
  },
  kb_author_impact_review: {
    base: { summary: "Kept." },
    declared: "summary",
    row: rows("decisions", { decision: "no-change" }),
    conflict: (one, other) => ({ summary: one, Summary: other }),
  },
  kb_ingest_proof: {
    base: { snapshot: "workspace", artifact: {} },
    declared: "snapshot",
    row: (entry) => ({ artifact: { results: [entry] } }),
    conflict: (one, other) => ({ snapshot: one, Snapshot: other }),
  },
};
