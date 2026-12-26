/**
 * No answer repeats a secret a caller sends. Each way a secret is written is
 * put in each place of each write: a declared field, an unknown one, inside
 * properties, a nested row and one side of a conflict. Nothing Kibi answers or
 * records for the call may hold the value. Values are made here, so the file
 * holds none.
 */

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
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
import { OPERATION_DATA_SCHEMAS } from "../../src/public/operations/contracts.js";
import type { OperationName } from "../../src/public/operations/types.js";
import { createCliRuntime } from "../../src/runtime/cli-runtime.js";
import { operationTelemetrySignals } from "../../src/telemetry-details.js";

type Input = Record<string, unknown>;

const KIBI_CLI = path.resolve(import.meta.dir, "../../bin/kibi");
const STATEMENT = "API keys must expire ninety days after they are created.";

let workspace: string;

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
  await answer("kb_upsert", {
    type: "symbol",
    id: "SYM-expire-key",
    title: "expireKey",
    status: "active",
    sourceFile: "src/keys.ts",
    relationships: [{ type: "implements", target: "REQ-key-expiry" }],
  });
}, 600_000);

afterAll(() => {
  spawnSync("node", [KIBI_CLI, "engine", "stop"], {
    cwd: workspace,
    timeout: 60_000,
  });
  rmSync(workspace, { recursive: true, force: true });
}, 180_000);

/** What one call answers, and the usage log and signals it leaves. */
async function answer(operation: OperationName, input: Input): Promise<string> {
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
  return [
    result.stdout,
    result.stderr,
    readFileSync(logPath, "utf8"),
    // The retry key holds the id as sent, and is only ever recorded hashed.
    JSON.stringify({ ...signals, retryKey: undefined }),
  ].join("\n");
}

/** A secret value no run shares, of letters in both cases and digits. */
const secret = () => `Zq7Kd${randomBytes(12).toString("hex")}xP`;

/** A way to write a secret: the value to look for, and the field's value. */
type Written = Readonly<{ value: string; field: string; sent: unknown }>;
const asText = (write: (value: string) => string) => (): Written => {
  const value = secret();
  return { value, field: "note", sent: write(value) };
};
const FORMS: Readonly<Record<string, () => Written>> = {
  "a bare issued token": () => {
    const value = ["ghp", "_", randomBytes(18).toString("hex")].join("");
    return { value, field: "note", sent: value };
  },
  "name=value": asText((value) => `DB_PASSWORD=${value}`),
  "name='value'": asText((value) => `DB_PASSWORD='${value}'`),
  'name="value"': asText((value) => `DB_PASSWORD="${value}"`),
  'name: "value"': asText((value) => `Set password: "${value}" there.`),
  "JSON inside a string": asText((value) => `{"api_key": "${value}"}`),
  "a command flag": asText((value) => `curl --password "${value}" host`),
  "a password in an address": asText(
    (value) => `postgres://admin:${value}@db.local/app`,
  ),
  "a private key block": asText((value) =>
    [["-----BEGIN RSA", "PRIVATE KEY-----"].join(" "), value + value].join(
      "\n",
    ),
  ),
  "a value under a secret field name": () => {
    const value = secret();
    return { value, field: "api_key", sent: value };
  },
};

const code = [{ file: "src/keys.ts", symbol: "expireKey" }];
const review = {
  requirementId: "REQ-key-expiry",
  sourceFile: "src/keys.ts",
  symbol: "expireKey",
  verdict: "keeps",
  note: "the change keeps it",
};
const upsert = {
  type: "req",
  id: "REQ-secret-case",
  why: "Audit.",
  properties: { title: "Keys", status: "open" },
  document: { body: STATEMENT },
};
const record = {
  statement: "Session tokens must be replaced weekly.",
  why: "Audit.",
  saidBy: "agent",
  code,
};

/** A write, and where its own fields are. */
type Write = Readonly<{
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

const WRITES: Readonly<Record<string, Write>> = {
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

/** Each place `form` can be sent to `write`, each with a fresh value. */
function placements(write: Write, form: () => Written) {
  const sent = (input: (written: Written) => Input) => {
    const written = form();
    return { value: written.value, input: input(written) };
  };
  const { base } = write;
  // A declared field's own name is not secret, so such a value is one only
  // when it is written with its name.
  const properties = base.properties as Input | undefined;
  return {
    "a declared field": sent(({ field, value, sent: written }) => ({
      ...base,
      [write.declared]:
        field === "note" ? written : `${field}=${String(value)}`,
    })),
    "an unknown field": sent(({ field, sent: value }) => ({
      ...base,
      [field]: value,
    })),
    "inside properties": sent(({ field, sent: value }) => ({
      ...base,
      properties: { ...properties, [field]: value },
    })),
    "inside properties beside a refused field": sent(
      ({ field, sent: value }) => ({
        ...base,
        properties: { ...properties, [field]: value },
        extra: 1,
      }),
    ),
    "a nested row": sent(({ field, sent: value }) => ({
      ...base,
      ...write.row({ [field]: value }),
    })),
    "one side of a conflict": sent(({ field, sent: value }) => ({
      ...base,
      ...write.conflict(
        field === "note" ? value : { [field]: value },
        "Another one.",
      ),
    })),
  };
}

test("every write operation is in the table", async () => {
  const writes: string[] = [];
  for (const name of Object.keys(OPERATION_DATA_SCHEMAS)) {
    const spec = await loadOperationSpec(name as OperationName).catch(
      () => undefined,
    );
    if (spec?.effects.some((effect) => effect.endsWith("-write")))
      writes.push(name);
  }
  expect(writes.filter((name) => WRITES[name] === undefined)).toEqual([]);
});

const cases = Object.keys(WRITES).flatMap((operation) =>
  Object.keys(FORMS).map((form) => [operation, form] as const),
);

describe("a refusal", () => {
  test.each(cases)("of %s never repeats %s", async (operation, form) => {
    const places = placements(
      WRITES[operation] as Write,
      FORMS[form] as () => Written,
    );
    const repeated: string[] = [];
    for (const [place, { value, input }] of Object.entries(places)) {
      const said = await answer(operation as OperationName, input);
      if (said.includes(value)) repeated.push(place);
    }
    expect(repeated).toEqual([]);
  });

  // These pass the schema and are refused while the operation runs.
  const executed: Readonly<Record<string, (sent: unknown) => Input>> = {
    "kb_record with a symbol its file lacks": (sent) => ({
      ...record,
      why: sent,
      code: [{ file: "src/keys.ts", symbol: "noSuchSymbol" }],
    }),
    "kb_record with a test that does not exist": (sent) => ({
      ...record,
      test: sent,
    }),
    "kb_upsert with a relationship to nothing": (sent) => ({
      ...upsert,
      why: sent,
      relationships: [{ type: "relates_to", to: "REQ-absent" }],
    }),
    "kb_upsert with an id that is too long": (sent) => ({
      ...upsert,
      id: `${String(sent)} ${"x".repeat(300)}`,
    }),
    "kb_review_firm_edit with a note and no version": (sent) => ({
      reviews: [{ ...review, note: sent }],
    }),
    "kb_supersede of nothing": (sent) => ({
      from: "REQ-key-expiry",
      to: "REQ-absent",
      reason: sent,
    }),
  };

  test.each(
    Object.keys(executed).flatMap((call) =>
      Object.keys(FORMS).map((form) => [call, form] as const),
    ),
  )("of %s never repeats %s", async (call, form) => {
    const written = (FORMS[form] as () => Written)();
    const sent =
      written.field === "note" ? written.sent : `api_key=${written.value}`;
    const operation = call.slice(0, call.indexOf(" ")) as OperationName;
    const said = await answer(operation, executed[call]?.(sent) as Input);
    const at = said.indexOf(written.value);
    expect(at === -1 ? "" : said.slice(Math.max(0, at - 300), at + 80)).toBe("");
  });
});
