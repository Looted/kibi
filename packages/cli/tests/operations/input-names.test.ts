/**
 * Two tables that close two classes of input. Every property an entity write
 * accepts is either kept in the authored file, and survives a sync, or listed
 * as ignored. Every name one Kibi write takes for a field is read by the other
 * writes that have that field, or has a stated reason not to be, and the agent
 * guards decide on each name as they do on the canonical call.
 */

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { load } from "js-yaml";

import { isRequirementUpsert } from "../../../agent-core/src/decision-guard.js";
import { guardedChangeOf } from "../../../agent-core/src/level-guard.js";
import { loadOperationSpec } from "../../src/cli-operation-loader.js";
import { executeOperation } from "../../src/cli-protocol.js";
import { normalizeDeleteInput } from "../../src/operations/mutation/delete-input.js";
import { normalizeRecordInput } from "../../src/operations/mutation/record-input.js";
import { normalizeUpsertInput } from "../../src/operations/mutation/upsert-input.js";
import { semanticClaimKey } from "../../src/operations/semantic-advisor/clauses.js";
import { normalizeSupersedeInput } from "../../src/operations/supersede/input.js";
import type { NormalizedInput } from "../../src/public/operations/input-recovery.js";
import { normalizeReviewInput } from "../../src/public/operations/review-input.js";
import { ENTITY_PROPERTIES_SCHEMA } from "../../src/public/operations/specs/mutation-schemas.js";
import type { OperationName } from "../../src/public/operations/types.js";
import { createCliRuntime } from "../../src/runtime/cli-runtime.js";

type Json = Record<string, unknown>;

const KIBI_CLI = path.resolve(import.meta.dir, "../../bin/kibi");

/** The value at a dotted path, where a number segment is a list index. */
function at(input: unknown, dotted: string): unknown {
  return dotted
    .split(".")
    .reduce<unknown>((node, key) => (node as Json | undefined)?.[key], input);
}

/** `base` with `value` set at a dotted path. */
function withAt(base: Json, dotted: string, value: unknown): Json {
  const input = structuredClone(base);
  const keys = dotted.split(".");
  let node: Json = input;
  for (const [index, key] of keys.slice(0, -1).entries()) {
    node[key] ??= /^\d+$/.test(keys[index + 1] as string) ? [] : {};
    node = node[key] as Json;
  }
  node[keys.at(-1) as string] = value;
  return input;
}

// ---------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------

type Write = "upsert" | "record" | "supersede" | "review";

const WRITES: Record<
  Write,
  { normalize: (input: Json) => NormalizedInput; base: Json }
> = {
  upsert: {
    normalize: normalizeUpsertInput,
    base: { type: "req", id: "REQ-a", properties: {} },
  },
  record: { normalize: normalizeRecordInput, base: {} },
  supersede: {
    normalize: normalizeSupersedeInput,
    base: { from: "REQ-a", to: "REQ-b" },
  },
  review: {
    normalize: normalizeReviewInput,
    base: { reviews: [{ requirementId: "REQ-a" }] },
  },
};

type Field = {
  /** Where each write that has the field takes it. */
  at: Partial<Record<Write, string>>;
  /** Every name Kibi's writes give it, and the value sent under it. */
  names: Record<string, unknown>;
  /** What the value is read as; the sent value when not given. */
  read?: Record<string, unknown>;
  /** Writes and names that are not read, and why. */
  not?: Partial<Record<Write, Record<string, string>>>;
};

const FIELDS: Record<string, Field> = {
  reason: {
    at: { upsert: "why", record: "why", supersede: "why" },
    names: { why: "w", rationale: "w" },
    not: {
      upsert: {
        rationale: "it is the requirement property the reason is stored in",
      },
    },
  },
  droppedReason: {
    at: {
      upsert: "dropsReason",
      record: "dropsReason",
      supersede: "dropsReason",
    },
    names: { dropsReason: "d", drops_reason: "d" },
  },
  assumptions: {
    at: {
      upsert: "properties.rests_on",
      record: "restsOn",
      supersede: "rests_on",
    },
    names: { rests_on: ["a"], restsOn: ["a"] },
  },
  statement: {
    at: {
      upsert: "properties.semantic_text",
      record: "statement",
      supersede: "statement",
    },
    names: { statement: "s", semantic_text: "s" },
  },
  statedByKind: {
    at: {
      upsert: "properties.origin.kind",
      record: "saidBy",
      supersede: "origin.kind",
    },
    names: { saidBy: "user", "origin.kind": "human" },
    read: {
      "upsert saidBy": "human",
      "supersede saidBy": "human",
      "record origin.kind": "user",
    },
  },
  words: {
    at: {
      upsert: "properties.origin.ref",
      record: "quote",
      supersede: "origin.ref",
    },
    names: { quote: "q", "origin.ref": "q" },
  },
  sourceFile: {
    at: {
      upsert: "properties.sourceFile",
      record: "code.0.file",
      review: "reviews.0.sourceFile",
    },
    names: { sourceFile: "a.ts", file: "a.ts", path: "a.ts" },
  },
  code: {
    at: { upsert: "implementedBy", record: "code" },
    names: {
      implementedBy: [{ sourceFile: "a.ts", symbol: "f" }],
      code: [{ file: "a.ts", symbol: "f" }],
    },
    read: {
      "upsert code": [{ sourceFile: "a.ts", symbol: "f" }],
      "record implementedBy": [{ file: "a.ts", symbol: "f" }],
    },
  },
  test: {
    at: { record: "test", review: "reviews.0.testId" },
    names: { test: "TEST-a", testId: "TEST-a" },
  },
};

/**
 * Names that look alike and are not one field, so a write never reads one as
 * the other.
 */
const NEVER_READ: ReadonlyArray<
  [write: Write | "delete", name: string, value: unknown, reason: string]
> = [
  ["record", "approved_by", "Ann", "an approval is never read from a record"],
  [
    "supersede",
    "approved_by",
    "Ann",
    "an approval is sent as origin.approved_by",
  ],
  [
    "supersede",
    "approvedBy",
    "Ann",
    "an approval is never read from another name",
  ],
  [
    "upsert",
    "approvedBy",
    "Ann",
    "an approval is never read from another name",
  ],
  ["review", "approval_ref", "yes", "a receipt records no approval"],
  [
    "review",
    "quote",
    "q",
    "requestQuote is the words of this request, not the rule's",
  ],
  [
    "supersede",
    "planHash",
    "h",
    "approving a plan is sent as approvedPlanHash",
  ],
  ["delete", "planHash", "h", "approving a plan is sent as approvedPlanHash"],
  ["delete", "id", "REQ-a", "what to delete is never inferred"],
  [
    "supersede",
    "supersedes",
    ["REQ-a"],
    "from and to say which way; a list does not",
  ],
  ["record", "from", "REQ-a", "supersedes names what a recorded rule replaces"],
];

/** The fields of each write's schema that no other write names differently. */
const ONE_NAME: Readonly<Record<string, readonly string[]>> = {
  kb_upsert: [
    "type",
    "id",
    "properties",
    "relationships",
    "dryRun",
    "plannedFacts",
    "removeRelationships",
    "document",
  ],
  kb_validate_upsert: [
    "type",
    "id",
    "properties",
    "relationships",
    "dryRun",
    "plannedFacts",
    "removeRelationships",
    "document",
  ],
  kb_record: ["title", "supersedes", "dryRun"],
  // origin is the object whose kind and ref are in the table above.
  kb_supersede: [
    "title",
    "from",
    "to",
    "origin",
    "firmness",
    "keep",
    "plannedFacts",
    "approvedPlanHash",
    "dryRun",
  ],
  kb_delete: ["ids", "relationships", "approvedPlanHash", "dryRun"],
  kb_review_firm_edit: ["reviews", "staged", "dryRun"],
  kb_apply_plan: [
    "plan",
    "approvedPlanHash",
    "approvedActionIds",
    "recoveryJournalId",
    "async",
  ],
};

describe("one field, every name", () => {
  for (const [label, field] of Object.entries(FIELDS))
    for (const [write, canonical] of Object.entries(field.at) as [
      Write,
      string,
    ][])
      for (const [name, value] of Object.entries(field.names)) {
        // The name a write takes the field under itself.
        if (canonical === name || canonical === `properties.${name}`) continue;
        const reason = field.not?.[write]?.[name];
        const { normalize } = WRITES[write];
        // Only a symbol has a source file of its own.
        const base =
          write === "upsert" && label === "sourceFile"
            ? { type: "symbol", id: "SYM-a", properties: {} }
            : WRITES[write].base;
        // A review's fields sit in its entry; the others at the call.
        const sentAt = canonical.startsWith("reviews.0.")
          ? `reviews.0.${name}`
          : canonical.startsWith("code.0.")
            ? `code.0.${name}`
            : name;
        test(`${write} ${reason ? "leaves" : "reads"} ${label} sent as ${name}`, () => {
          const sent = withAt(base, sentAt, value);
          const { input, conflicts } = normalize(sent);
          expect(conflicts).toBeUndefined();
          if (reason !== undefined) {
            expect(at(input, canonical)).toBeUndefined();
            return;
          }
          expect(at(input, canonical)).toEqual(
            (field.read?.[`${write} ${name}`] ?? value) as never,
          );
          if (!canonical.startsWith(sentAt))
            expect(at(input, sentAt)).toBeUndefined();
        });
      }

  test("a flat review's test is its testId", () => {
    const flat = {
      requirementId: "REQ-a",
      sourceFile: "a.ts",
      symbol: "f",
      verdict: "sibling_holds",
      test: "TEST-a",
    };
    expect(normalizeReviewInput(flat).input.reviews).toEqual([
      {
        requirementId: "REQ-a",
        sourceFile: "a.ts",
        symbol: "f",
        verdict: "sibling_holds",
        testId: "TEST-a",
      },
    ]);
  });

  test("names that are not one field are left as sent, for the schema to refuse", () => {
    for (const [write, name, value, reason] of NEVER_READ) {
      const { normalize, base } =
        write === "delete"
          ? { normalize: normalizeDeleteInput, base: {} }
          : WRITES[write];
      const sent = { ...base, [name]: value };
      const { input } = normalize(structuredClone(sent));
      // A review written beside its list is read into the one review.
      const held = write === "review" ? (input.reviews as Json[])[0] : input;
      expect({
        write,
        name,
        reason,
        held: (input as Json)[name] ?? held?.[name],
      }).toEqual({
        write,
        name,
        reason,
        held: value,
      });
    }
  });

  test("every field of every write schema is in a table", async () => {
    for (const [operation, single] of Object.entries(ONE_NAME)) {
      const spec = await loadOperationSpec(operation as OperationName);
      const schema = spec.businessInputSchema as { properties: Json };
      const write = operation
        .replace("kb_review_firm_edit", "review")
        .replace("kb_validate_upsert", "upsert")
        .replace("kb_", "") as Write;
      const listed = new Set([
        ...single,
        ...Object.values(FIELDS)
          .filter((field) => field.at[write] !== undefined)
          .flatMap((field) => Object.keys(field.names)),
      ]);
      expect({
        operation,
        unlisted: Object.keys(schema.properties).filter(
          (name) => !listed.has(name),
        ),
      }).toEqual({ operation, unlisted: [] });
    }
  });
});

// ---------------------------------------------------------------------------
// Properties
// ---------------------------------------------------------------------------

const STATEMENT = "The limit must be 3 items.";

type Case = {
  type: "req" | "fact" | "symbol" | "test";
  value: unknown;
  extra?: Json;
  /** The write does not keep it, and says so. */
  ignored?: true;
};

const req = (value: unknown, extra?: Json): Case => ({
  type: "req",
  value,
  ...(extra ? { extra } : {}),
});
const fact = (value: unknown, extra: Json = {}): Case => ({
  type: "fact",
  value,
  extra: { fact_kind: "observation", ...extra },
});
const symbol = (value: unknown): Case => ({ type: "symbol", value });
const lost = (held: Case): Case => ({ ...held, ignored: true });
const words = (name: string) => `zq ${name}`;
const texts = (...names: string[]): Record<string, Case> =>
  Object.fromEntries(names.map((name) => [name, fact(words(name))]));

const RECEIPT = (
  load(
    readFileSync(
      path.resolve(import.meta.dir, "../../../../.kb/tests/TEST-kb-record.md"),
      "utf8",
    ).split("---\n")[1] as string,
  ) as { proof_receipts: Json[] }
).proof_receipts[0] as Json;

const CONTRACT = {
  version: "kibi.proof-contract.v1",
  integration: "self-proof",
  required_proofs: [{ symbol_id: "SYM-zq-proof", target: "default" }],
  success_policy: "all_required_first_attempt",
};
const SCHEMA_FACT = {
  fact_kind: "predicate_schema",
  predicate_name: "zq_rule",
  predicate_namespace: "zq",
  predicate_arity: 1,
  argument_names: ["subject"],
  argument_types: ["entity_kind"],
  argument_descriptions: ["The subject."],
};

/** Keyed by `name` or, for a second entity type, `name (type)`. */
const PROPERTIES: Record<string, Case> = {
  source: lost(req("https://tickets.example/7")),
  "source (symbol)": lost(symbol("https://tickets.example/7")),
  links: lost(req(["https://tickets.example/8"])),
  "links (symbol)": symbol(["https://tickets.example/8"]),
  updated_at: lost(req("2001-02-03T04:05:06.000Z")),
  created_at: req("2001-02-03T04:05:06.000Z"),
  title: req("zq title"),
  status: req("closed"),
  owner: req(words("owner")),
  priority: req(words("priority")),
  severity: req(words("severity")),
  text_ref: req(words("text_ref")),
  tags: req(["zqtag"]),
  origin: req({
    kind: "agent",
    ref: "zq origin",
    recorded_at: "2001-02-03T04:05:06.000Z",
  }),
  semantic_text: req("The zq limit must be 3 items."),
  logic_claims: lost(req(["CLAIM-0000000000000000"])),
  semantic_clauses: req([STATEMENT]),
  semantic_inventory_version: lost(req("zq version")),
  semantic_source_field: lost(req("zq field")),
  semantic_source_hash: lost(req("zq hash")),
  approved_by: req(words("approved_by")),
  approval_ref: req(words("approval_ref")),
  failure_side_waiver: req(words("failure_side_waiver")),
  failure_side_waiver_approved_by: req(words("waiver approver")),
  firmness: req("exploratory"),
  required_evidence: req("tested"),
  rationale: req(words("rationale")),
  rests_on: req(["zq assumption"]),
  exempts_claims: req(["CLAIM-ABCDEF0123456789"]),
  sourceFile: symbol("src/limit.ts"),
  granularity_reason: symbol("test-suite"),
  symbol_role: symbol("config"),
  verification_scope: { type: "test", value: "unit" },
  verification_perspective: { type: "test", value: "consumer" },
  proof_contract: { type: "test", value: CONTRACT },
  proof_bindings: {
    type: "test",
    value: [{ symbol_id: "SYM-zq-proof", target: "default" }],
  },
  proof_receipts: {
    type: "test",
    value: [{ ...RECEIPT, test_id: "TEST-zq-proof_receipts" }],
    extra: { verification_scope: "end_to_end" },
  },
  fact_kind: { type: "fact", value: "meta" },
  // A key holds no spaces, so these two cannot take the prose sample.
  subject_key: fact("zq.subject_key"),
  property_key: fact("zq.property_key"),
  ...texts(
    "value_string",
    "unit",
    "scope",
    "canonical_key",
    "claim_text",
    "dimension_waiver",
    "dimension_waiver_approved_by",
    "case_waiver",
    "case_waiver_approved_by",
    "domain_field",
    "predicate_name",
    "predicate_namespace",
    "rule_schema_id",
    "rule_name",
  ),
  operator: fact("eq"),
  value_type: fact("string"),
  value_int: fact(7771),
  value_number: fact(7771.5),
  value_bool: fact(true),
  value_set: fact(["zqset"]),
  polarity: fact("deny"),
  closed_world: fact(true),
  claim_key: fact("CLAIM-2D711642B726B044", { claim_text: "x" }),
  domain_source: fact("SYM-zq-domain"),
  rule_hash: fact("a".repeat(64)),
  semantic_key: fact(`SEM-${"A".repeat(24)}`),
  claim_span_start: fact(1),
  claim_span_end: fact(2),
  predicate_args: fact(["zqarg"]),
  predicate_arity: fact(7),
  argument_names: fact(["zqname"]),
  argument_types: fact(["zqtype"]),
  argument_descriptions: fact(["zqdescription"]),
  key_arguments: fact(["zqkey"]),
  argument_constants: {
    type: "fact",
    value: { subject: ["zq.const"] },
    extra: SCHEMA_FACT,
  },
  argument_aliases: {
    type: "fact",
    value: { subject: { zqalias: "zq.const" } },
    extra: { ...SCHEMA_FACT, argument_constants: { subject: ["zq.const"] } },
  },
  aliases: fact(["zqaliases"]),
  examples: fact(["zqexample"]),
  part_of: fact(["zqwhole"]),
  kind_of: fact(["zqkind"]),
  distinct_from: fact(["zqother"]),
  semantic_inventory: req([
    {
      claim_key: semanticClaimKey(STATEMENT.slice(0, -1)),
      claim_text: STATEMENT.slice(0, -1),
      role: "normative",
      status: "missing",
      span: { start: 0, end: STATEMENT.length - 1 },
    },
  ]),
  pair_reviews: req([
    { with: "REQ-zq-other", verdict: "no_conflict", note: "zq unrelated" },
  ]),
  rule_ir: fact({
    version: "kibi.logic.v1",
    kind: "atom",
    modality: "oblige",
    head: {
      kind: "atom",
      name: "review_content_invalidation",
      args: [
        {
          kind: "const",
          value: "kibi.impact_policy",
          type: "enforcement_surface",
        },
        { kind: "const", value: "source_bytes", type: "policy_scope" },
        { kind: "const", value: "git_index", type: "policy_scope" },
        { kind: "const", value: "head", type: "policy_scope" },
        { kind: "const", value: "policy", type: "policy_scope" },
        { kind: "const", value: "provider", type: "policy_scope" },
        { kind: "const", value: "evaluator", type: "policy_scope" },
      ],
    },
    ruleSchemaId: "FACT-RULE-SCHEMA-LOGIC-V1",
  }),
};

const propertyOf = (key: string) => key.split(" ")[0] as string;
const idOf = (key: string, held: Case) =>
  `${held.type === "symbol" ? "SYM" : held.type.toUpperCase()}-zq-${key.replace(/\W+/g, "-").replace(/-$/, "")}`;

let workspace: string;

const run = (command: string, args: string[]) =>
  execFileSync(command, args, {
    cwd: workspace,
    stdio: "pipe",
    timeout: 180_000,
  });

beforeAll(() => {
  workspace = mkdtempSync(path.join(os.tmpdir(), "kibi-names-"));
  mkdirSync(path.join(workspace, "src"));
  writeFileSync(
    path.join(workspace, "src/limit.ts"),
    "export function limit(): number { return 3; }\n",
  );
  run("git", ["init", "-q", "-b", "main"]);
  run("node", [KIBI_CLI, "init"]);
  run("node", [KIBI_CLI, "sync"]);
}, 600_000);

afterAll(() => {
  spawnSync("node", [KIBI_CLI, "engine", "stop"], {
    cwd: workspace,
    timeout: 60_000,
  });
  rmSync(workspace, { recursive: true, force: true });
}, 180_000);

async function call(operation: OperationName, input: Json) {
  const spec = await loadOperationSpec(operation);
  const runtime = createCliRuntime({ workspaceRoot: workspace });
  const context = await runtime.open(spec, { workspaceRoot: workspace });
  const executed = await executeOperation(operation, input, context);
  if (executed.exitCode === 0 && spec.effects.includes("kb-write"))
    await runtime.afterSuccess(spec, context);
  await runtime.close(context, { status: "success", result: executed });
  return JSON.parse(executed.stdout as string) as {
    status: string;
    data?: Json;
    error?: { message?: string };
  };
}

/** The authored record of an entity: its front matter or manifest entry. */
function authored(id: string): Json {
  const root = path.join(workspace, ".kb");
  if (id.startsWith("SYM-"))
    return (
      load(readFileSync(path.join(root, "symbols.yaml"), "utf8")) as {
        symbols: Json[];
      }
    ).symbols.find((entry) => entry.id === id) as Json;
  const find = (directory: string): string | undefined => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.name === `${id}.md`) return file;
      const found = entry.isDirectory() ? find(file) : undefined;
      if (found !== undefined) return found;
    }
    return undefined;
  };
  const file = find(root);
  return file === undefined
    ? {}
    : (load(readFileSync(file, "utf8").split("---\n")[1] as string) as Json);
}

async function stored(id: string, property: string): Promise<unknown> {
  const answer = await call("kb_query", {
    id,
    includeBody: true,
    fields: "full",
  });
  return (answer.data?.entities as Json[] | undefined)?.[0]?.[property];
}

const plain = (value: unknown) =>
  JSON.parse(JSON.stringify(value ?? null)) as unknown;

describe("every property a write accepts", () => {
  test("is in the table", () => {
    const listed = new Set(Object.keys(PROPERTIES).map(propertyOf));
    expect(
      Object.keys(ENTITY_PROPERTIES_SCHEMA.properties).filter(
        (name) => !listed.has(name),
      ),
    ).toEqual([]);
  });

  test("is kept in the authored file through a sync, or listed as ignored", async () => {
    const problems: string[] = [];
    const written: [string, Case, unknown][] = [];
    for (const [key, held] of Object.entries(PROPERTIES)) {
      const name = propertyOf(key);
      const properties: Json = {
        title: `Entity ${key}`,
        status: {
          req: "open",
          symbol: "active",
          test: "pending",
          fact: "active",
        }[held.type],
        ...held.extra,
        [name]: held.value,
      };
      const input: Json = { type: held.type, id: idOf(key, held), properties };
      if (held.type === "req") {
        input.document = { body: STATEMENT };
        if (name !== "rationale")
          input.why = "The owners asked for this limit when it was written.";
      }
      const answer = await call("kb_upsert", input);
      if (answer.status !== "success") {
        problems.push(`${key}: ${answer.error?.message?.slice(0, 300)}`);
        continue;
      }
      const lines = (answer.data?.aliasesApplied ?? []) as string[];
      const said = lines.some((line) =>
        line.startsWith(`properties.${name} ignored: `),
      );
      if (said !== (held.ignored === true))
        problems.push(`${key}: ignored line ${said ? "given" : "missing"}`);
      written.push([key, held, await stored(idOf(key, held), name)]);
    }
    run("node", [KIBI_CLI, "sync", "--rebuild"]);
    for (const [key, held, before] of written) {
      const name = propertyOf(key);
      const id = idOf(key, held);
      const kept = JSON.stringify(plain(authored(id)[name]));
      if (!held.ignored) {
        if (kept !== JSON.stringify(plain(held.value)))
          problems.push(`${key}: authored file holds ${kept}`);
        const after = await stored(id, name);
        if (JSON.stringify(plain(after)) !== JSON.stringify(plain(before)))
          problems.push(
            `${key}: a sync changed it to ${JSON.stringify(after)}`,
          );
      } else if (kept === JSON.stringify(plain(held.value)))
        problems.push(`${key}: listed as ignored and kept`);
    }
    expect(problems).toEqual([]);
  }, 900_000);
});

// ---------------------------------------------------------------------------
// Guards: the agent hooks read a kb write by hand, so they are held to the
// writes. For every name the table lists, in every place a call may put it,
// each guard decides as it does for the canonical call the write reads it as.
// ---------------------------------------------------------------------------

type Normalize = (input: Json) => NormalizedInput;

const isRecord = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** `first` and `second` in one call, or nothing when one field is in both. */
function joined(first: Json, second: Json): Json | undefined {
  const both: Json = { ...first };
  for (const [key, value] of Object.entries(second)) {
    const held = both[key];
    if (held === undefined) both[key] = value;
    else if (isRecord(held) && isRecord(value)) {
      const inner = joined(held, value);
      if (inner === undefined) return undefined;
      both[key] = inner;
    } else return undefined;
  }
  return both;
}

/** Every call that takes one fragment of each list, on top of `base`. */
function calls(base: Json, lists: readonly (readonly Json[])[]): Json[] {
  let made = [base];
  for (const fragments of lists)
    made = made.flatMap((call) =>
      fragments.flatMap((fragment): Json[] => {
        const both = joined(call, fragment);
        return both === undefined ? [] : [both];
      }),
    );
  return made;
}

/** The fragment sending `value` under the dotted `name`. */
function sent(name: string, value: unknown): Json {
  return name
    .split(".")
    .reduceRight<unknown>((inner, key) => ({ [key]: inner }), value) as Json;
}

/** Nothing, and each name of a field beside and inside `properties`. */
function placed(field: string, value?: unknown): Json[] {
  const names = Object.entries(FIELDS[field]?.names ?? {});
  return [
    {},
    ...names.flatMap(([name, given]) => [
      sent(name, value ?? given),
      { properties: sent(name, value ?? given) },
    ]),
  ];
}

/**
 * The calls whose guard decision differs from the decision for the call the
 * write reads them as; a call the write refuses as two values is left out.
 */
function drifted(
  normalize: Normalize,
  made: readonly Json[],
  decide: (call: Json) => unknown,
): { call: Json; canonical: unknown; decided: unknown }[] {
  return made.flatMap((call) => {
    const read = normalize(call);
    if (read.conflicts !== undefined) return [];
    const canonical = decide(read.input as Json);
    const decided = decide(call);
    return Bun.deepEquals(canonical, decided)
      ? []
      : [{ call, canonical, decided }];
  });
}

const guardRoots: string[] = [];
afterAll(() => {
  for (const root of guardRoots) rmSync(root, { recursive: true, force: true });
});

/** A workspace whose REQ-a holds `frontMatter`. */
function workspaceHolding(frontMatter: string): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "kibi-guard-names-"));
  guardRoots.push(root);
  mkdirSync(path.join(root, ".kb/requirements"), { recursive: true });
  writeFileSync(
    path.join(root, ".kb/requirements/REQ-a.md"),
    `---\nid: REQ-a\ntitle: A\nstatus: open\n${frontMatter}---\nBody.\n`,
  );
  return root;
}

describe("the agent guards read every name the write reads", () => {
  test("a lowered evidence floor is seen in any spelling", () => {
    const origins: Json[] = [
      {},
      { origin: { ref: "x" } },
      { origin: { kind: "agent" } },
      { properties: { origin: { ref: "x" } } },
      { properties: { origin: { kind: "human" } } },
      { properties: { origin: { approved_by: "Ann" } } },
    ];
    const floors: Json[] = [
      {},
      { required_evidence: "asserted" },
      { properties: { firmness: "default" } },
      { firmness: "" },
    ];
    const made = calls({ type: "req", id: "REQ-a" }, [
      origins,
      [...placed("statedByKind", "agent"), ...placed("statedByKind", "user")],
      placed("words"),
      floors,
    ]);
    expect(made.length).toBeGreaterThan(500);
    let noticed = 0;
    for (const frontMatter of [
      "origin:\n  kind: human\n",
      "origin:\n  kind: agent\n  approved_by: maintainer\n",
      "firmness: firm\norigin:\n  kind: agent\n",
    ]) {
      const root = workspaceHolding(frontMatter);
      expect(
        drifted(normalizeUpsertInput, made, (toolInput) => {
          const change = guardedChangeOf({
            workspaceRoot: root,
            toolName: "kb_upsert",
            toolInput,
          });
          if (change !== undefined) noticed += 1;
          return change;
        }),
      ).toEqual([]);
    }
    // The table of calls does reach lowerings.
    expect(noticed).toBeGreaterThan(100);
  }, 120_000);

  test("a requirement write is told from a symbol link in any spelling", () => {
    const made = calls({ type: "req", id: "REQ-a" }, [
      [
        {},
        ...Object.entries(FIELDS.code?.names ?? {}).map(([n, v]) => sent(n, v)),
      ],
      [{}, { title: "A" }, { properties: { status: "open" } }],
      [
        ...placed("statement"),
        ...placed("statedByKind"),
        ...placed("words"),
        ...placed("reason"),
        ...placed("droppedReason"),
        ...placed("assumptions"),
      ],
    ]);
    expect(drifted(normalizeUpsertInput, made, isRequirementUpsert)).toEqual(
      [],
    );
    expect(made.some((call) => !isRequirementUpsert(call))).toBe(true);
  });

  test("kb_record and kb_supersede writes are seen in any spelling", () => {
    const words = [...placed("statement"), ...placed("statedByKind")];
    for (const [normalize, base] of [
      [normalizeRecordInput, {}],
      [
        normalizeSupersedeInput,
        { from: "REQ-a", to: "REQ-b", approvedPlanHash: "h" },
      ],
    ] as const) {
      const made = calls(base, [words, words]).filter(
        (call) => call.properties === undefined,
      );
      expect(drifted(normalize, made, isRequirementUpsert)).toEqual([]);
      expect(made.some((call) => isRequirementUpsert(call))).toBe(true);
    }
  });
});
