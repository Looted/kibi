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
import { redactCredentialValues } from "../../src/credential-values.js";
import {
  type ImplementedByDeps,
  executeUpsertRequest,
} from "../../src/operations/mutation/implemented-by.js";
import { siblingStepsText } from "../../src/operations/mutation/sibling-requirements.js";
import type {
  UpsertInput,
  UpsertPayload,
} from "../../src/operations/mutation/types.js";
import { appendCliDiagnosticUsage } from "../../src/public/diagnostic-usage.js";
import { OPERATION_DATA_SCHEMAS } from "../../src/public/operations/contracts.js";
import { nothingToConfirm } from "../../src/public/operations/firm-edit-review.js";
import type { FilesystemPort } from "../../src/public/operations/runtime-types.js";
import type {
  OperationName,
  OperationResult,
} from "../../src/public/operations/types.js";
import { createCliRuntime } from "../../src/runtime/cli-runtime.js";
import { operationTelemetrySignals } from "../../src/telemetry-details.js";

type Input = Record<string, unknown>;

const KIBI_CLI = path.resolve(import.meta.dir, "../../bin/kibi");
const STATEMENT = "API keys must expire ninety days after they are created.";

const POOL =
  "The postgres pool must report its status, data, success and title.";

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

/** What one call answers, and the usage log and signals it leaves. */
async function answer(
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

/** A secret value no run shares, of letters in both cases and digits. */
const secret = () => `Zq7Kd${randomBytes(12).toString("hex")}xP`;

/**
 * Where `said` holds a run of 8 characters or more of `value`, what stands
 * around it, and "" where it holds none.
 */
function shownRun(said: string, value: string): string {
  for (let from = 0; from + 8 <= value.length; from += 1) {
    const at = said.indexOf(value.slice(from, from + 8));
    if (at !== -1) return said.slice(Math.max(0, at - 200), at + 60);
  }
  return "";
}

/** A way to write a secret: the value to look for, and the field's value. */
type Written = Readonly<{
  value: string;
  field: string;
  sent: unknown;
  /** The secret as Kibi reads it, where that is more than `value`. */
  whole?: string;
}>;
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
  "a quoted value with a backslash": () => {
    const value = secret();
    const whole = `${value}\\tail`;
    return { value, whole, field: "note", sent: `password: "${whole}"` };
  },
  "JSON encoded twice": asText((value) =>
    JSON.stringify(JSON.stringify({ password: value })),
  ),
  "a private key block": () => {
    const value = secret();
    const whole = value + value;
    const header = ["-----BEGIN RSA", "PRIVATE KEY-----"].join(" ");
    return { value, whole, field: "note", sent: `${header}\n${whole}` };
  },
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
  const bare = ({ value, whole }: Written) => whole ?? value;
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
    "an id that is refused": sent(({ field, sent: value }) => ({
      ...base,
      id: `REQ x ${field === "note" ? String(value) : `${field}=${String(value)}`}`,
    })),
    "an id that holds it in a refused call": sent(({ field, sent: value }) => ({
      ...base,
      id: `REQ-${field === "note" ? String(value) : `${field}=${String(value)}`}`,
      extra: 1,
    })),
    "a bare copy in an unknown field": sent((written) => ({
      ...base,
      [written.field]: written.sent,
      surplus: `use ${bare(written)} now`,
    })),
    "a bare copy in an id that is refused": sent((written) => ({
      ...base,
      [written.field]: written.sent,
      id: `REQ ${bare(written)} x`,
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

/**
 * Groups of places, asked about apart so that no group outlasts one test's
 * time.
 */
const PLACES: Readonly<Record<string, (place: string) => boolean>> = {
  "as an id": (place) => place.startsWith("an id"),
  "as a field": (place) => /^(a declared|an unknown|one side)/.test(place),
  "inside another value": (place) => /^(inside|a nested)/.test(place),
  "as a copy in another field": (place) => place.startsWith("a bare copy"),
};

/** The places of a refused call whose secret the answer repeats. */
async function repeatedIn(operation: string, form: string, group: string) {
  const places = placements(
    WRITES[operation] as Write,
    FORMS[form] as () => Written,
  );
  const repeated: string[] = [];
  for (const [place, { value, input }] of Object.entries(places)) {
    if (!PLACES[group]?.(place)) continue;
    const said = await answer(operation as OperationName, input);
    const shown = shownRun(said, value);
    if (shown !== "") repeated.push(`${place}: ${shown}`);
  }
  return repeated;
}

describe("a refusal", () => {
  describe.each(Object.keys(PLACES))("sent %s", (group) => {
    test.each(cases)("of %s never repeats %s", async (operation, form) => {
      await expect(repeatedIn(operation, form, group)).resolves.toEqual([]);
    });
  });

  // These pass the schema and are refused while the operation runs.
  const executed: Readonly<
    Record<string, (sent: unknown, copy: string) => Input>
  > = {
    "kb_upsert with a bare copy naming nothing": (sent, copy) => ({
      ...upsert,
      why: sent,
      relationships: [{ type: "relates_to", to: copy }],
    }),
    "kb_upsert with a bare copy naming nothing, tried dry": (sent, copy) => ({
      ...upsert,
      why: sent,
      relationships: [{ type: "relates_to", to: copy }],
      dryRun: true,
    }),
    "kb_delete of a bare copy beside its secret": (sent, copy) => ({
      ids: [copy, sent],
    }),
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
    "kb_record resting on nothing": (sent) => ({
      ...record,
      restsOn: [sent],
    }),
    "kb_record superseding nothing": (sent) => ({
      ...record,
      supersedes: [sent],
    }),
    "kb_upsert with a time that is none": (sent) => ({
      ...upsert,
      properties: { ...upsert.properties, created_at: sent },
    }),
    "kb_upsert with a fact value in the wrong field": (sent) => ({
      type: "fact",
      id: "FACT-secret-case",
      why: "Audit.",
      properties: {
        title: "Days",
        status: "active",
        fact_kind: "property_value",
        value: sent,
      },
    }),
    "kb_delete of nothing": (sent) => ({ ids: [sent] }),
    "kb_review_firm_edit holding with no contradiction open": (sent) => ({
      reviews: [
        {
          ...review,
          requirementId: "REQ-firm-keys",
          verdict: "holds",
          requestQuote: sent,
        },
      ],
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
    const copy =
      written.field === "note"
        ? (written.whole ?? written.value)
        : written.value;
    const said = await answer(operation, executed[call]?.(sent, copy) as Input);
    const at = said.indexOf(written.value);
    expect(at === -1 ? "" : said.slice(Math.max(0, at - 300), at + 80)).toBe(
      "",
    );
  });
});

/** A refused call that holds `defined` where it is a secret, and `copy`. */
const COPIED: Readonly<
  Record<string, [OperationName, (defined: string, copy: string) => Input]>
> = {
  "in an unknown field": [
    "kb_upsert",
    (defined, copy) => ({
      ...upsert,
      properties: { ...upsert.properties, note: defined },
      extra: copy,
    }),
  ],
  "later in the field that defines it": [
    "kb_upsert",
    (defined, copy) => ({ ...upsert, note: `${defined}\n${copy}` }),
  ],
  "in one of two differing reasons": [
    "kb_record",
    (defined, copy) => ({
      ...record,
      statement: defined,
      why: copy,
      rationale: "other",
    }),
  ],
  "in a review given twice": [
    "kb_review_firm_edit",
    (defined, copy) => ({
      reviews: [{ ...review, note: copy }],
      note: defined,
    }),
  ],
  "naming what is not there": [
    "kb_upsert",
    (defined, copy) => ({
      ...upsert,
      why: defined,
      relationships: [{ type: "relates_to", to: copy }],
    }),
  ],
};

/** What may stand beside a copy; "" leaves it at its field's start and end. */
const BESIDE = {
  nothing: "",
  "a space": " ",
  "a newline": "\n",
  "a tab": "\t",
  "a CRLF": "\r\n",
  "a quote": '"',
  "an apostrophe": "'",
  "a backslash": "\\",
  "a slash": "/",
  "a comma": ",",
  "a letter outside ASCII": "é",
};

/** Words up to `length` characters, then a space. */
const filler = (length: number) => `${"w ".repeat(length / 2).trimEnd()} `;

describe("a copy of a secret in another place of a refused call", () => {
  /** The places of `copied` whose answer holds a run of a value. */
  async function runsIn(
    values: readonly string[],
    defined: string,
    copy: string,
    places: readonly string[] = Object.keys(COPIED),
  ): Promise<string[]> {
    const shown: string[] = [];
    for (const place of places) {
      const [operation, input] = COPIED[place] as (typeof COPIED)[string];
      const said = await answer(operation, input(defined, copy));
      for (const value of values) {
        const run = shownRun(said, value);
        if (run !== "") shown.push(`${place}: ${run}`);
      }
    }
    return shown;
  }

  test.each(Object.entries(BESIDE))(
    "is redacted with %s before and after it",
    async (_, beside) => {
      const value = secret();
      const defined = `DB_PASSWORD=${value}`;
      for (const copy of [
        `old${beside}${value}${beside}value`,
        `${beside}${value}`,
        `${value}${beside}`,
      ])
        expect(await runsIn([value], defined, copy)).toEqual([]);
    },
  );

  // Where a message cuts a value, and where Kibi stops reading one.
  test.each([
    170, 180, 190, 196, 200, 280, 290, 300, 15_980, 15_990, 16_000, 17_000,
  ])("is redacted %i characters into its field", async (length) => {
    const value = secret();
    const places = ["in an unknown field", "in one of two differing reasons"];
    const copy = `${filler(length)}${value} tail ${"tail ".repeat(30)}`;
    expect(await runsIn([value], `DB_PASSWORD=${value}`, copy, places)).toEqual(
      [],
    );
    expect(
      await runsIn(
        [value],
        `${filler(length)}DB_PASSWORD=${value}`,
        `again ${value}`,
        places,
      ),
    ).toEqual([]);
  });

  test("is redacted for each of two secrets", async () => {
    const [one, two] = [secret(), secret()];
    expect(
      await runsIn(
        [one, two],
        `DB_PASSWORD=${one} API_TOKEN=${two}`,
        `old:\n${two}\nand\t${one}`,
      ),
    ).toEqual([]);
  });

  test.each([
    ["at its start", (inner: string) => `${inner}.Rt5vBq8nLw2x`],
    ["in its middle", (inner: string) => `Rt5vBq8n.${inner}.Lw2xHd6mPz4c`],
  ])("is redacted for a secret that holds another %s", async (_, around) => {
    const inner = secret();
    const outer = around(inner);
    expect(
      await runsIn(
        [outer, inner],
        `DB_PASSWORD=${inner} at postgres://admin:${outer}@db.local/app`,
        `old:\n${outer}\nand:\n${inner}`,
      ),
    ).toEqual([]);
  });
});

/**
 * Kibi's own next steps and recovery payloads, printed for hosts that show
 * only text. A write that stops halfway prints them in its refusal.
 */
describe("a payload Kibi prints to be sent", () => {
  const written = () =>
    ({
      content: [],
      structuredContent: {
        created: 1,
        updated: 0,
        relationships_created: 0,
        warnings: [],
      },
    }) as unknown as OperationResult<UpsertPayload>;
  /** kb_upsert's writes, with a symbol write that fails when told to. */
  const using = (title: string, failSymbols: boolean): ImplementedByDeps => ({
    execute: async (input) => {
      if (failSymbols && input.type === "symbol") throw new Error("disk full");
      return written();
    },
    validate: (async (input: UpsertInput) => ({
      validated: {
        entity: { id: input.id, type: input.type },
        relationships: [],
      },
    })) as unknown as ImplementedByDeps["validate"],
    storedSymbols: async () => [],
    captureReads: () => ({
      entity: async () => ({
        title,
        status: "open",
        firmness: "firm",
        semantic_inventory: [{ claim_key: "C1", status: "missing" }],
      }),
      exists: async () => false,
      implementingSymbols: async () => [],
      scenarios: async () => [],
      covered: async () => true,
      tested: async () => true,
      // A step's reason quotes a stored title, which the call did not send.
      neighbours: async () => [{ id: "REQ-key-age", title: "Keys age out" }],
      proofIntegration: async () => true,
      subjectGaps: async () => [],
      currentRequirements: async () => [],
    }),
    quantityWarnings: () => [],
    pluginDeclarations: async () => ({ candidates: [], aliases: new Map() }),
  });
  const context = () => ({
    workspaceRoot: workspace,
    signal: new AbortController().signal,
    clock: () => new Date(0),
    fs: {
      readFile: async () => "export function expireKey(): boolean {}\n",
    } as unknown as FilesystemPort,
  });
  /** The text a caller reads, as a refusal or a result carries it. */
  const printed = async (input: UpsertInput, deps: ImplementedByDeps) => {
    try {
      const result = await executeUpsertRequest(input, context(), deps);
      return result.content
        .map((part) => ("text" in part ? part.text : ""))
        .join("\n");
    } catch (error) {
      return redactCredentialValues(
        (error as Error).message,
        "<redacted>",
        "text",
      );
    }
  };

  test.each(Object.keys(FORMS))("never repeats %s", async (form) => {
    const { value, field, sent } = (FORMS[form] as () => Written)();
    const held = { [field]: sent };
    const step = siblingStepsText({
      siblings: [],
      warnings: [],
      nextActions: [
        {
          operation: "kb_upsert",
          input: {
            type: "req",
            id: "REQ-key-expiry",
            // Any field a step could carry, to be judged like the others.
            properties: held as unknown as { title: string; status: string },
          },
          reason: "r",
          required: true,
        },
      ],
    })
      .map((part) => part.text)
      .join("\n");
    expect(step).toContain("Input: ");
    expect(step).not.toContain(value);

    const prose = field === "note" ? String(sent) : `${field}=${String(value)}`;
    const followUp = await printed(
      { type: "req", id: "REQ-key-expiry", properties: { title: "Keys" } },
      using(prose, false),
    );
    expect(followUp).toContain("Input: ");
    expect(followUp).not.toContain(value);

    const halfway = await printed(
      {
        type: "req",
        id: `REQ-${prose}`,
        properties: { title: "Keys" },
        implementedBy: [{ sourceFile: "src/keys.ts", symbol: "expireKey" }],
      } as UpsertInput,
      using("Keys", true),
    );
    // An id the write's own check reads as a secret never gets that far.
    expect(halfway).toMatch(
      /remaining symbol payloads|CREDENTIAL_VALUE_IN_KNOWLEDGE/,
    );
    expect(halfway).not.toContain(value);

    // The names a firm-edit review gave, quoted back with the call to send.
    const unheld = nothingToConfirm(
      { requirementId: prose, sourceFile: prose, symbol: prose },
      "Keys expire.",
      "0a1b2c3d",
      { dryRun: false, staged: false },
    );
    expect(unheld).toContain("No open contradiction");
    expect(unheld).not.toContain(value);
  });
});

/** Words of Kibi's own answers, each a password someone may well have. */
const WEAK = ["postgres", "status", "data", "success", "title"];
const address = (word: string) => `postgres://postgres:${word}@localhost/app`;

/** The calls that carry an address: every operation, in each of its texts. */
async function carrying(): Promise<
  (readonly [string, OperationName, (url: string) => Input])[]
> {
  const calls: (readonly [string, OperationName, (url: string) => Input])[] =
    [];
  const why = (url: string) => `why does the pool use ${url}`;
  for (const name of Object.keys(OPERATION_DATA_SCHEMAS) as OperationName[]) {
    // The one operation that reaches another machine is left out.
    if (name === "kb_sparql_remote") continue;
    const spec = await loadOperationSpec(name).catch(() => undefined);
    const fields = (spec?.businessInputSchema.properties ?? {}) as Record<
      string,
      { type?: string }
    >;
    for (const [field, { type }] of Object.entries(fields)) {
      if (type === "string" || type === "array")
        calls.push([
          `${name} with it in ${field}`,
          name,
          (url) => ({ [field]: type === "string" ? why(url) : [why(url)] }),
        ]);
    }
    const write = WRITES[name];
    if (spec && write)
      calls.push([
        `${name} refused for an unknown field`,
        name,
        (url) => ({ ...write.base, [write.declared]: why(url), extra: 1 }),
      ]);
  }
  calls.push([
    "kb_upsert of the requirement the word names",
    "kb_upsert",
    (url) => ({
      type: "req",
      id: "REQ-postgres-pool",
      why: "w",
      properties: {
        title: `Connect with ${url}`,
        source: "docs/postgres.md",
      },
      extra: 1,
    }),
  ]);
  return calls;
}

/** An answer without what differs between any two calls, or the password. */
function comparable(said: string, word: string): string {
  return (
    said
      .replaceAll(`:${word}@localhost`, ":<p>@localhost")
      .replaceAll(":<redacted>@localhost", ":<p>@localhost")
      .replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, "<time>")
      .replace(/generation-[\d-]+(:\d+)?/g, "<generation>")
      .replace(
        /((?:duration|elapsed|took|latency)[A-Za-z_]*\\*":\s*)[\d.]+/gi,
        "$1<n>",
      )
      .replace(/(request_?id\\*":\s*\\*")[^"\\]+/gi, "$1<id>")
      .replace(/\b[0-9a-f]{32,64}\b/g, "<hash>")
      // Ids made from the text of the call, and what a search finds of it.
      .replace(/(CLAIM|FACT-OBS)-[0-9A-F]{16}/g, "$1")
      .replace(/(end\\*":)\d+/g, "$1<n>")
      // A subject's name spelled from the text holds the word as the text does.
      .replaceAll(`postgres_postgres_${word}_localhost`, "<address>")
      .replace(/repair-plan-[0-9a-f]+/g, "<plan>")
      .replace(/(coverage|uncoveredTerms|weak)\\*":(\[[^\]]*\]|[\w.]+)/g, "$1")
      .replace(/((?:bytes|chars|length|size)[A-Za-z_]*\\*":\s*)\d+/gi, "$1<n>")
  );
}

const CARRYING = await carrying();

describe("an ordinary word given as a password", () => {
  const references = new Map<string, Promise<string>>();

  test.each(CARRYING)(
    "changes nothing else of the answer: %s",
    async (label, operation, input) => {
      const asked = async (word: string) =>
        comparable(
          await answer(operation, input(address(word)), { echoes: true }),
          word,
        );
      // The first call may still be settling the store.
      let reference = references.get(label);
      if (!reference) {
        await asked("quagga");
        reference = asked("quagga");
        references.set(label, reference);
      }
      const expected = await reference;
      for (const word of WEAK) expect(await asked(word)).toBe(expected);
    },
    60_000,
  );
});
