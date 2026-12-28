/**
 * No value a caller sends disappears. Marker strings are put into every place
 * of otherwise ordinary writes (the call, properties, document, each list
 * entry, planned facts, containers of the wrong kind, second spellings), the
 * real operation runs, and each marker must then be recorded in the
 * workspace, said in the result, or be part of a refusal (its retry or its
 * words). A refusal that offers no retry writes nothing and leaves the caller
 * with the input it sent.
 *
 * KIBI_MARKER_CASES and KIBI_MARKER_SEED run more, or other, cases.
 */

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import { loadOperationSpec } from "../../src/cli-operation-loader.js";
import { executeOperation } from "../../src/cli-protocol.js";
import { prepareOperationInput } from "../../src/cli-validate.js";
import type { OperationName } from "../../src/public/operations/types.js";
import { createCliRuntime } from "../../src/runtime/cli-runtime.js";

type Input = Record<string, unknown>;
type Random = () => number;

const CASES = Number(process.env.KIBI_MARKER_CASES ?? 60);
const SEED = Number(process.env.KIBI_MARKER_SEED ?? 20261223);
const KIBI_CLI = path.resolve(import.meta.dir, "../../bin/kibi");
const STATEMENT = "API keys must expire ninety days after they are created.";

let workspace: string;

beforeAll(async () => {
  workspace = mkdtempSync(path.join(os.tmpdir(), "kibi-markers-"));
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
  const linked = await call("kb_upsert", {
    type: "symbol",
    id: "SYM-expire-key",
    title: "expireKey",
    status: "active",
    sourceFile: "src/keys.ts",
    relationships: [{ type: "implements", target: "REQ-key-expiry" }],
  });
  expect(linked.answer.status).toBe("success");
  const asked = await call("kb_review_firm_edit", { ...keeps });
  version = /statementVersion\\?": ?\\?"([0-9a-f]{8})/.exec(
    asked.stdout,
  )?.[1] as string;
  expect(version).toBeDefined();
}, 600_000);

/** A review of the one firm requirement, without its statement's version. */
const keeps = {
  requirementId: "REQ-key-expiry",
  sourceFile: "src/keys.ts",
  symbol: "expireKey",
  verdict: "keeps",
  note: "the change keeps it",
};
let version: string;

afterAll(() => {
  spawnSync("node", [KIBI_CLI, "engine", "stop"], {
    cwd: workspace,
    timeout: 60_000,
  });
  rmSync(workspace, { recursive: true, force: true });
}, 180_000);

/** The text of every authored file of the workspace, with its path. */
const read = new Map<string, readonly [number, string]>();
function recorded(directory = workspace): string {
  let all = "";
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (![".git", "branches", "cache", "node_modules"].includes(entry.name))
        all += recorded(file);
    } else if (/\.(md|ya?ml|json|jsonl|toml)$/.test(entry.name)) {
      const { mtimeMs } = statSync(file);
      let held = read.get(file);
      if (held?.[0] !== mtimeMs) {
        held = [mtimeMs, `${file}\n${readFileSync(file, "utf8")}`];
        read.set(file, held);
      }
      all += held[1];
    }
  }
  return all.toLowerCase();
}

type Answer = {
  status: string;
  data: (Record<string, unknown> & { aliasesApplied?: string[] }) | null;
  error?: { message: string };
};

async function call(operation: OperationName, input: Input) {
  const spec = await loadOperationSpec(operation);
  const runtime = createCliRuntime({ workspaceRoot: workspace });
  const context = await runtime.open(spec, { workspaceRoot: workspace });
  const executed = await executeOperation(operation, input, context);
  if (executed.exitCode === 0 && spec.effects.includes("kb-write"))
    await runtime.afterSuccess(spec, context);
  await runtime.close(context, { status: "success", result: executed });
  const stdout = executed.stdout as string;
  return { answer: JSON.parse(stdout) as Answer, stdout };
}

/** Ordinary writes of each operation that reads input in other forms. */
const TEMPLATES: ReadonlyArray<
  readonly [OperationName, (n: number) => Input | Promise<Input>]
> = [
  [
    "kb_upsert",
    (n) => ({
      type: "req",
      id: `REQ-m-${n}`,
      properties: { title: `Rule ${n}`, status: "open" },
      document: { body: `The rule ${n}.` },
      why: "Asked for.",
      relationships: [
        { type: "relates_to", from: `REQ-m-${n}`, to: "REQ-key-expiry" },
      ],
    }),
  ],
  [
    "kb_upsert",
    (n) => ({
      type: "fact",
      id: `FACT-m-${n}`,
      title: `Fact ${n}`,
      status: "active",
      fact_kind: "observation",
      body: `Seen ${n}.`,
    }),
  ],
  [
    "kb_upsert",
    (n) => ({
      type: "req",
      id: `REQ-p-${n}`,
      properties: { title: `Planned ${n}`, status: "open" },
      document: { body: `Planned rule ${n}.` },
      why: "Asked for.",
      plannedFacts: [
        {
          type: "fact",
          id: `FACT-p-${n}`,
          properties: {
            title: `One ${n}`,
            status: "active",
            fact_kind: "observation",
          },
          document: { body: `One ${n}.` },
          relationships: [
            { type: "relates_to", from: `FACT-p-${n}`, to: "REQ-key-expiry" },
          ],
        },
        {
          type: "fact",
          id: `FACT-q-${n}`,
          title: `Two ${n}`,
          status: "active",
          fact_kind: "observation",
        },
      ],
    }),
  ],
  [
    "kb_upsert",
    (n) => ({
      type: "req",
      id: `REQ-i-${n}`,
      properties: { title: `Linked ${n}`, status: "open", tags: ["a"] },
      document: { body: `Linked rule ${n}.` },
      why: "Asked for.",
      implementedBy: [{ file: "src/keys.ts", symbol: "expireKey" }],
    }),
  ],
  [
    "kb_upsert",
    (n) => ({
      type: "symbol",
      id: `SYM-m-${n}`,
      title: `helper${n}`,
      status: "active",
      sourceFile: "src/keys.ts",
      granularity_reason: "module-level-behavior",
      relationships: [{ type: "implements", target: "REQ-key-expiry" }],
    }),
  ],
  [
    "kb_validate_upsert",
    (n) => ({
      type: "fact",
      id: `FACT-v-${n}`,
      properties: {
        title: `Checked ${n}`,
        status: "active",
        fact_kind: "observation",
        tags: ["a"],
      },
      relationships: [{ type: "relates_to", target: "REQ-key-expiry" }],
    }),
  ],
  [
    "kb_record",
    (n) => ({
      statement: `Session ${n} tokens must expire after one hour.`,
      why: "Asked for by the owner of the sessions.",
      saidBy: "user",
      quote: "tokens expire after an hour",
      code: [{ file: "src/keys.ts", symbol: "expireKey" }],
      restsOn: ["one server"],
    }),
  ],
  [
    "kb_supersede",
    (n) => ({
      from: "REQ-key-expiry",
      to: `REQ-key-expiry-${n}`,
      statement: "API keys must expire thirty days after they are created.",
      why: "The security review of this month asked for a much shorter lifetime of keys.",
      origin: { kind: "human", ref: "keys live thirty days" },
      keep: [],
      plannedFacts: [
        {
          type: "fact",
          id: `FACT-s-${n}`,
          properties: {
            title: `Life ${n}`,
            status: "active",
            fact_kind: "observation",
          },
        },
      ],
    }),
  ],
  [
    "kb_delete",
    (n) => ({
      relationships: [
        { type: "relates_to", from: `REQ-none-${n}`, to: "REQ-key-expiry" },
      ],
    }),
  ],
  ["kb_delete", (n) => ({ ids: [`FACT-none-${n}`] })],
  [
    "kb_upsert",
    async (n) => {
      const entity = {
        type: "fact",
        id: `FACT-r-${n}`,
        properties: {
          title: `Removes ${n}`,
          status: "active",
          fact_kind: "observation",
        },
      };
      const row = {
        type: "relates_to",
        from: entity.id,
        to: "REQ-key-expiry",
      };
      // What it removes, written first.
      await call("kb_upsert", { ...entity, relationships: [row] });
      return { ...entity, removeRelationships: [row] };
    },
  ],
  [
    "kb_record",
    async (n) => {
      const rule = {
        statement: `Invite ${n} links must expire after one day.`,
        why: "Asked for by the owner of the invites.",
        saidBy: "user",
        quote: "invite links expire after a day",
        code: [{ file: "src/keys.ts", symbol: "expireKey" }],
      };
      const { answer } = await call("kb_record", rule);
      return {
        ...rule,
        statement: `Invite ${n} links must expire after two days.`,
        quote: "invite links expire after two days",
        why: `${rule.why} They now last longer for people who read mail late.`,
        supersedes: [answer.data?.id],
      };
    },
  ],
  [
    "kb_delete",
    (n) => ({
      relationships: [
        { type: "relates_to", from: `REQ-none-${n}`, target: "REQ-key-expiry" },
      ],
    }),
  ],
  ["kb_review_firm_edit", () => ({ ...keeps, statementVersion: version })],
  [
    "kb_review_firm_edit",
    () => ({ reviews: [{ ...keeps, statementVersion: version }] }),
  ],
  [
    "kb_review_firm_edit",
    () => ({ reviews: [{ ...keeps, verdict: "changes" }] }),
  ],
  [
    "kb_apply_plan",
    async (n) => {
      // A deletion plan, as deleting an authored entity returns it.
      const id = `FACT-d-${n}`;
      await call("kb_upsert", {
        type: "fact",
        id,
        properties: {
          title: `Deleted ${n}`,
          status: "active",
          fact_kind: "observation",
        },
      });
      const { answer } = await call("kb_delete", { ids: [id] });
      const plan = answer.data?.deletionPlan as Input;
      return { plan, approvedPlanHash: plan.planHash };
    },
  ],
];

/** Field names, their other spellings, and names no operation has. */
const KEYS = [
  "type",
  "id",
  "title",
  "status",
  "body",
  "text",
  "document",
  "path",
  "properties",
  "why",
  "rationale",
  "dropsReason",
  "drops_reason",
  "statement",
  "semantic_text",
  "subject_key",
  "subjectKey",
  "fact_kind",
  "value_string",
  "valueString",
  "origin",
  "ref",
  "kind",
  "tags",
  "rests_on",
  "restsOn",
  "quote",
  "saidBy",
  "firmness",
  "file",
  "sourceFile",
  "symbol",
  "code",
  "relationships",
  "removeRelationships",
  "plannedFacts",
  "implementedBy",
  "from",
  "to",
  "target",
  "keep",
  "reviews",
  "note",
  "verdict",
  "requirementId",
  "requestQuote",
  "testId",
  "approval_ref",
  "extra",
  "comment",
  // Not "source": a relationship row's own source is accepted and not
  // recorded, on the canonical row too.
  "links",
  "updated_at",
  "test",
  "logic_claims",
  "semantic_source_hash",
] as const;

function randomOf(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let next = state;
    next = Math.imul(next ^ (next >>> 15), next | 1);
    next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(random: Random, from: readonly T[]): T {
  return from[Math.floor(random() * from.length)] as T;
}

/** Every object and array in `value`, the value itself first. */
function containers(value: unknown): Array<Record<string, unknown>> {
  if (value === null || typeof value !== "object") return [];
  return [
    value as Record<string, unknown>,
    ...Object.values(value).flatMap(containers),
  ];
}

/** The fields whose value is free text. */
const TEXTS = [
  "title",
  "body",
  "why",
  "statement",
  "note",
  "quote",
  "ref",
  "tags",
  "restsOn",
];

/** Change `input` in one way, putting `marker` somewhere in it. */
function mutate(random: Random, input: Input, marker: string): void {
  const nodes = containers(input);
  const node = pick(random, nodes);
  const objects = nodes.filter((entry) => !Array.isArray(entry));
  const wrapped = (): unknown =>
    pick(random, [marker, marker, marker, [marker], { extra: marker }]);
  const add = (target: Record<string, unknown>) => {
    if (Array.isArray(target)) target.push(wrapped());
    else {
      const free = KEYS.filter((key) => !Object.hasOwn(target, key));
      target[pick(random, free)] = wrapped();
    }
  };
  switch (Math.floor(random() * 8)) {
    case 6:
    case 7: {
      // Words added to a text or a text list the call holds, or one added.
      const texts = objects.flatMap((entry) =>
        Object.keys(entry)
          .filter((key) => TEXTS.includes(key))
          .map((key) => [entry, key] as const),
      );
      if (texts.length === 0) {
        add(node);
        return;
      }
      const [holder, key] = pick(random, texts);
      const held = holder[key];
      if (Array.isArray(held)) held.push(marker);
      else holder[key] = `${held} ${marker}`;
      return;
    }
    case 0:
    case 1:
      add(node);
      return;
    case 2: {
      // Replace a value the call holds with the marker.
      const keys = Object.keys(node);
      if (keys.length === 0) {
        add(node);
        return;
      }
      node[pick(random, keys)] = wrapped();
      return;
    }
    case 3: {
      // A container of the wrong kind, holding what was there and a marker.
      const inner = Object.keys(node).filter((key) => {
        const held = node[key];
        return held !== null && typeof held === "object";
      });
      if (inner.length === 0) {
        add(node);
        return;
      }
      const key = pick(random, inner);
      const held = node[key];
      node[key] = Array.isArray(held)
        ? { ...held, extra: marker }
        : pick(random, [[], [held, marker], marker, [marker]]);
      return;
    }
    case 4: {
      // The same field given in a second place, saying something else.
      const source = pick(random, objects);
      const keys = Object.keys(source);
      if (keys.length === 0) {
        add(source);
        return;
      }
      const key = pick(random, keys);
      const other = pick(random, objects);
      if (other !== source && !Object.hasOwn(other, key)) other[key] = marker;
      else add(other);
      return;
    }
    default: {
      // A value moved elsewhere, and a marker where it was.
      const source = pick(random, objects);
      const keys = Object.keys(source);
      if (keys.length === 0) {
        add(source);
        return;
      }
      const key = pick(random, keys);
      const other = pick(random, objects);
      if (other === source || Object.hasOwn(other, key)) {
        add(source);
        return;
      }
      other[key] = source[key];
      source[key] = marker;
    }
  }
}

/** The input of case `index` and the markers it holds. */
async function caseOf(seed: number, index: number) {
  const random = randomOf(seed * 100_003 + index);
  const [operation, template] = TEMPLATES[
    index % TEMPLATES.length
  ] as (typeof TEMPLATES)[number];
  const input = structuredClone(await template(seed * 1000 + index));
  const changes = pick(random, [1, 1, 1, 2, 3]);
  for (let change = 0; change < changes; change += 1)
    mutate(random, input, `zq${index}m${change}qz`);
  const sent = JSON.parse(JSON.stringify(input)) as Input;
  const markers = [
    ...new Set(JSON.stringify(sent).match(/zq\d+m\d+qz/g) ?? []),
  ];
  return { operation, sent, markers };
}

/** Whether the call was refused: an error, or a check that found it invalid. */
function refused(answer: Answer): boolean {
  return answer.status === "error" || answer.data?.valid === false;
}

const OTHER_NAMES: Readonly<Record<string, string>> = {
  drops_reason: "dropsReason",
  test: "testId",
};

/** The values of the fields an applied line says were ignored. */
function ignoredBy(sent: Input, applied: readonly string[]): string {
  const fields = applied.flatMap((line) =>
    line.includes(" ignored: ")
      ? (line.split(" ignored: ")[0] as string)
          .split(", ")
          .map((name) => name.split(".").at(-1) as string)
          // A body may have been sent as a document that is a string.
          .flatMap((name) => (name === "body" ? [name, "document"] : [name]))
      : [],
  );
  return JSON.stringify(
    containers(sent).flatMap((node) =>
      Object.entries(node)
        .filter(([key]) =>
          // A field sent under another of its names is ignored as itself.
          fields.includes(OTHER_NAMES[key] ?? key),
        )
        .map(([, value]) => value),
    ),
  ).toLowerCase();
}

/** The markers of `sent` that are nowhere the caller can see them. */
function lostOf(
  sent: Input,
  markers: readonly string[],
  { answer, stdout }: { answer: Answer; stdout: string },
): string[] {
  const succeeded = !refused(answer);
  if (!succeeded && !stdout.includes('"retry"') && !/"input":/.test(stdout))
    return [];
  let seen = stdout.toLowerCase();
  if (succeeded) {
    // The input echoed back, and the lines about it, record nothing.
    const {
      normalizedInput: _input,
      aliasesApplied = [],
      ...reported
    } = answer.data ?? {};
    seen = JSON.stringify(reported).toLowerCase() + recorded();
    // A field the answer says it ignores is disclosed by name.
    seen += ignoredBy(sent, aliasesApplied as string[]);
  }
  return markers.filter((marker) => !seen.includes(marker));
}

describe("no sent value disappears", () => {
  test("the writes the cases start from are accepted", async () => {
    const rejected: string[] = [];
    for (const [index, [operation, template]] of TEMPLATES.entries()) {
      const { answer } = await call(operation, await template(900_000 + index));
      if (refused(answer))
        rejected.push(`${index} ${operation}: ${answer.error?.message}`);
    }
    expect(rejected).toEqual([]);
  }, 600_000);

  test(
    `${CASES} generated writes keep, say or return every value (seed ${SEED})`,
    async () => {
      const failures: string[] = [];
      const tally = { accepted: 0, refused: 0 };
      for (let index = 0; index < CASES; index += 1) {
        const { operation, sent, markers } = await caseOf(SEED, index);
        if (markers.length === 0) continue;
        let outcome = await call(operation, structuredClone(sent));
        // A check records nothing: what it accepts is judged as the write.
        if (operation === "kb_validate_upsert" && !refused(outcome.answer))
          outcome = await call("kb_upsert", structuredClone(sent));
        tally[refused(outcome.answer) ? "refused" : "accepted"] += 1;
        const lost = lostOf(sent, markers, outcome);
        if (lost.length > 0)
          failures.push(
            `case ${index} ${operation} ${outcome.answer.status} lost ${lost.join(",")}: ${JSON.stringify(sent)} -> ${outcome.stdout.slice(0, 900)}`,
          );
      }
      if (process.env.KIBI_MARKER_CASES !== undefined)
        console.log(JSON.stringify({ ...tally, failures: failures.length }));
      expect(failures.slice(0, 25)).toEqual([]);
    },
    CASES * 5_000,
  );
});

/**
 * One field sent under two spellings with two values: every pair of places a
 * field can be written, for every operation that reads more than one.
 */

/** One way to write a field: the path, and how it writes each of the values. */
type Spelling = readonly [string, (readonly [unknown, unknown])?];

type Group = Readonly<{
  operation: OperationName;
  what: string;
  base: Input;
  values: readonly [unknown, unknown];
  spellings: readonly Spelling[];
}>;

const spelled = (paths: string) =>
  paths.split(" ").map((path): Spelling => [path]);

function groupsOf(
  operation: OperationName,
  base: Input,
  rows: ReadonlyArray<
    readonly [string, readonly [unknown, unknown], (readonly Spelling[])?]
  >,
): Group[] {
  return rows.map(([what, values, spellings]) => ({
    operation,
    what,
    base,
    values,
    spellings: spellings ?? spelled(what),
  }));
}

const words = (name: string): [string, string] => [`${name} a`, `${name} b`];
const LOCATION = { symbol: "expireKey" };
const lists = (key: "file" | "sourceFile") => [
  [{ [key]: "src/a.ts", symbol: "expireKey" }],
  [{ [key]: "src/b.ts", symbol: "expireKey" }],
];
const FILES: [string, string] = ["src/a.ts", "src/b.ts"];
const fileNames = (list: string) =>
  spelled(`${list}.0.file ${list}.0.sourceFile ${list}.0.path`);

/** kb_record's saidBy and quote beside the origin that stores them. */
const statedBy = (beside: readonly string[]): Spelling[] => [
  ...beside.map((path): Spelling => [path]),
  [
    beside[0]?.startsWith("properties")
      ? "properties.origin.kind"
      : "origin.kind",
    ["human", "agent"],
  ],
];

function upsertGroups(operation: OperationName): Group[] {
  const req = {
    type: "req",
    id: "REQ-s",
    properties: { title: "Title", status: "open" },
    why: "Asked for.",
  };
  const fact = {
    type: "fact",
    id: "FACT-s",
    properties: {
      title: "Title",
      status: "active",
      fact_kind: "property_value",
      subject_key: "api.keys",
      property_key: "lifetime",
      operator: "eq",
      value_type: "string",
      value_string: "x",
    },
  };
  const symbol = {
    type: "symbol",
    id: "SYM-s",
    properties: { title: "helper", status: "active" },
  };
  const planned = {
    type: "fact",
    id: "FACT-sp",
    properties: {
      title: "Planned",
      status: "active",
      fact_kind: "observation",
    },
  };
  const beside = (name: string) => spelled(`${name} properties.${name}`);
  const review = { with: "REQ-key-expiry", separated_by: ["a"] };
  return [
    ...groupsOf(operation, req, [
      ["title", words("title"), beside("title")],
      ["status", ["open", "deprecated"], beside("status")],
      [
        "statement",
        words("statement"),
        spelled(
          "statement semantic_text properties.statement properties.semantic_text",
        ),
      ],
      [
        "restsOn",
        [["one a"], ["one b"]],
        spelled("restsOn rests_on properties.restsOn properties.rests_on"),
      ],
      ["body", words("body"), spelled("document.body body properties.body")],
      ["document", words("prose"), spelled("document properties.document")],
      [
        "saidBy",
        ["user", "agent"],
        statedBy(["saidBy"]).map(
          ([path, values]): Spelling => [
            path === "origin.kind" ? "properties.origin.kind" : path,
            values,
          ],
        ),
      ],
      ["dropsReason", words("drops"), spelled("dropsReason drops_reason")],
      [
        "implementedBy",
        lists("sourceFile") as [unknown, unknown],
        spelled("implementedBy code"),
      ],
    ]),
    ...groupsOf(
      operation,
      { ...req, properties: { ...req.properties, saidBy: "user" } },
      [
        [
          "quote",
          words("quote"),
          spelled("quote properties.quote properties.origin.ref"),
        ],
      ],
    ),
    ...groupsOf(operation, { ...req, implementedBy: [LOCATION] }, [
      ["implementedBy files", FILES, fileNames("implementedBy")],
    ]),
    ...groupsOf(operation, { ...req, code: [LOCATION] }, [
      ["code files", FILES, fileNames("code")],
    ]),
    ...groupsOf(
      operation,
      {
        ...req,
        code: [{ ...LOCATION, sourceFile: "src/c.ts" }],
        implementedBy: [LOCATION],
      },
      [["files beside code", FILES, fileNames("implementedBy")]],
    ),
    ...groupsOf(
      operation,
      {
        ...req,
        implementedBy: [{ ...LOCATION, sourceFile: "src/c.ts" }],
        code: [LOCATION],
      },
      [["files beside implementedBy", FILES, fileNames("code")]],
    ),
    ...groupsOf(
      operation,
      {
        ...req,
        relationships: [{ type: "relates_to", from: "REQ-s" }],
      },
      [
        [
          "relationship end",
          ["REQ-a", "REQ-b"],
          spelled("relationships.0.to relationships.0.target"),
        ],
      ],
    ),
    ...groupsOf(operation, fact, [
      [
        "subject_key",
        ["api.a", "api.b"],
        spelled(
          "subject_key subjectKey properties.subject_key properties.subjectKey",
        ),
      ],
      [
        "value_string",
        words("value"),
        spelled(
          "value_string valueString properties.value_string properties.valueString",
        ),
      ],
    ]),
    ...groupsOf(operation, symbol, [
      [
        "sourceFile",
        FILES,
        spelled(
          "sourceFile file path properties.sourceFile properties.file properties.path",
        ),
      ],
    ]),
    ...groupsOf(
      operation,
      { ...req, properties: { ...req.properties, pair_reviews: [review] } },
      [
        [
          "pair review partner",
          ["REQ-a", "REQ-b"],
          spelled(
            ["with", "partner", "requirementId", "requirement"]
              .map((name) => `properties.pair_reviews.0.${name}`)
              .join(" "),
          ),
        ],
        [
          "pair review separation",
          [["a"], ["b"]],
          spelled(
            "properties.pair_reviews.0.separated_by properties.pair_reviews.0.separatedBy",
          ),
        ],
      ],
    ),
    ...groupsOf(operation, { ...req, plannedFacts: [planned] }, [
      [
        "planned title",
        words("planned"),
        spelled("plannedFacts.0.title plannedFacts.0.properties.title"),
      ],
    ]),
  ];
}

function recordGroups(): Group[] {
  const record = {
    statement: "Sessions must expire after one hour.",
    why: "Asked for by the owner of the sessions.",
    saidBy: "user",
    quote: "sessions expire after an hour",
    code: [{ file: "src/keys.ts", symbol: "expireKey" }],
  };
  return [
    ...groupsOf("kb_record", record, [
      ["statement", words("statement"), spelled("statement semantic_text")],
      ["why", words("why"), spelled("why rationale properties.why")],
      [
        "dropsReason",
        words("drops"),
        spelled(
          "dropsReason drops_reason properties.dropsReason properties.drops_reason",
        ),
      ],
      ["test", ["TEST-a", "TEST-b"], spelled("test testId")],
      ["restsOn", [["one a"], ["one b"]], spelled("restsOn rests_on")],
      [
        "code",
        lists("file") as [unknown, unknown],
        spelled("code implementedBy"),
      ],
      ["code files", FILES, fileNames("code")],
      ["quote", words("quote"), spelled("quote origin.ref")],
      ["saidBy", ["user", "agent"], statedBy(["saidBy"])],
    ]),
    ...groupsOf(
      "kb_record",
      {
        ...record,
        implementedBy: [{ ...LOCATION, file: "src/c.ts" }],
        code: [LOCATION],
      },
      [["files beside implementedBy", FILES, fileNames("code")]],
    ),
    ...groupsOf(
      "kb_record",
      {
        ...record,
        code: [{ ...LOCATION, file: "src/c.ts" }],
        implementedBy: [LOCATION],
      },
      [["files beside code", FILES, fileNames("implementedBy")]],
    ),
  ];
}

function supersedeGroups(): Group[] {
  const supersede = {
    from: "REQ-key-expiry",
    to: "REQ-key-expiry-s",
    statement: "API keys must expire thirty days after they are created.",
    why: "The security review of this month asked for a shorter lifetime.",
    origin: { kind: "human", ref: "keys live thirty days" },
    keep: [{ type: "relates_to", from: "REQ-key-expiry-s" }],
    plannedFacts: [
      {
        type: "fact",
        id: "FACT-sp",
        properties: { status: "active", fact_kind: "observation" },
      },
    ],
  };
  return groupsOf("kb_supersede", supersede, [
    ["rests_on", [["one a"], ["one b"]], spelled("rests_on restsOn")],
    ["why", words("why"), spelled("why rationale")],
    ["dropsReason", words("drops"), spelled("dropsReason drops_reason")],
    ["statement", words("statement"), spelled("statement semantic_text")],
    ["saidBy", ["user", "agent"], statedBy(["saidBy"])],
    ["quote", words("quote"), spelled("quote origin.ref")],
    ["kept row", ["REQ-a", "REQ-b"], spelled("keep.0.to keep.0.target")],
    [
      "planned title",
      words("planned"),
      spelled("plannedFacts.0.title plannedFacts.0.properties.title"),
    ],
  ]);
}

function reviewGroups(): Group[] {
  const entry = { ...keeps, verdict: "changes" };
  const other = { ...entry, symbol: "other" };
  const one = { reviews: [entry] };
  const two = { reviews: [entry, other] };
  const stagedTwo = {
    reviews: [
      { ...entry, staged: true },
      { ...other, staged: true },
    ],
  };
  const FIELDS: ReadonlyArray<readonly [string, [unknown, unknown]]> = [
    ["requirementId", ["REQ-a", "REQ-b"]],
    ["symbol", ["first", "second"]],
    ["verdict", ["changes", "keeps"]],
    ["note", words("note")],
    ["requestQuote", words("quote")],
    ["conflictQuestion", words("question")],
    ["statementVersion", ["aaaaaaaa", "bbbbbbbb"]],
  ];
  const fileSpellings = (...at: string[]) =>
    at.flatMap((prefix) =>
      spelled(`${prefix}sourceFile ${prefix}file ${prefix}path`),
    );
  const testSpellings = (...at: string[]) =>
    at.flatMap((prefix) => spelled(`${prefix}testId ${prefix}test`));
  const review = (
    base: Input,
    what: string,
    values: [unknown, unknown],
    spellings: readonly Spelling[],
  ) => groupsOf("kb_review_firm_edit", base, [[what, values, spellings]]);
  return [
    ...FIELDS.flatMap(([field, values]) =>
      review(one, `one review ${field}`, values, [
        [field],
        [`reviews.0.${field}`],
      ]),
    ),
    ...review(one, "one review file", FILES, fileSpellings("", "reviews.0.")),
    ...review(
      one,
      "one review test",
      ["TEST-a", "TEST-b"],
      testSpellings("", "reviews.0."),
    ),
    ...review(
      one,
      "one review staged",
      [true, false],
      spelled("staged reviews.0.staged"),
    ),
    ...review(entry, "flat file", FILES, fileSpellings("")),
    ...review(entry, "flat test", ["TEST-a", "TEST-b"], testSpellings("")),
    ...review(
      two,
      "several reviews staged",
      [true, false],
      spelled("reviews.0.staged reviews.1.staged"),
    ),
    ...review(
      stagedTwo,
      "call and review staged",
      [true, false],
      spelled("staged reviews.0.staged"),
    ),
    ...review(two, "a later review file", FILES, fileSpellings("reviews.1.")),
    ...review(
      two,
      "a later review test",
      ["TEST-a", "TEST-b"],
      testSpellings("reviews.1."),
    ),
    ...review(two, "flat note beside reviews", words("note"), [
      ["note"],
      ["reviews.0.note"],
    ]),
    ...review(
      two,
      "flat file beside reviews",
      FILES,
      fileSpellings("", "reviews.1."),
    ),
    ...review(
      two,
      "flat test beside reviews",
      ["TEST-a", "TEST-b"],
      testSpellings("", "reviews.1."),
    ),
    ...review(
      { reviews: [] },
      "flat file beside no review",
      FILES,
      fileSpellings(""),
    ),
  ];
}

const GROUPS: readonly Group[] = [
  ...upsertGroups("kb_upsert"),
  ...upsertGroups("kb_validate_upsert"),
  ...recordGroups(),
  ...supersedeGroups(),
  ...groupsOf(
    "kb_delete",
    { relationships: [{ type: "relates_to", from: "REQ-none" }] },
    [
      [
        "relationship end",
        ["REQ-a", "REQ-b"],
        spelled("relationships.0.to relationships.0.target"),
      ],
    ],
  ),
];

function put(input: Input, path: string, value: unknown): void {
  const segments = path.split(".");
  let node = input as Record<string, unknown>;
  for (const [index, segment] of segments.slice(0, -1).entries()) {
    node[segment] ??= /^\d+$/.test(segments[index + 1] as string) ? [] : {};
    node = node[segment] as Record<string, unknown>;
  }
  node[segments.at(-1) as string] = value;
}

function drop(input: Input, path: string): void {
  const segments = path.split(".");
  let node: unknown = input;
  for (const segment of segments.slice(0, -1))
    node = (node as Input | undefined)?.[segment];
  if (node !== undefined) delete (node as Input)[segments.at(-1) as string];
}

/** `retry` with each placeholder for a field given twice filled from `from`. */
function filled(retry: unknown, from: unknown): unknown {
  if (typeof retry === "string" && retry.startsWith("<the one "))
    return structuredClone(from);
  if (Array.isArray(retry))
    return retry.map((entry, at) =>
      filled(entry, (from as unknown[] | undefined)?.[at]),
    );
  if (retry === null || typeof retry !== "object") return retry;
  return Object.fromEntries(
    Object.entries(retry).map(([key, entry]) => [
      key,
      filled(entry, (from as Input | undefined)?.[key]),
    ]),
  );
}

/** Retries filled and checked. */
let accepted = 0;

/** What is wrong with the refusal of `group` written as `first` and `second`. */
async function problemsOf(
  group: Group,
  first: Spelling,
  second: Spelling,
): Promise<string[]> {
  const spec = await loadOperationSpec(group.operation);
  const sent = structuredClone(group.base) as Input;
  for (const [path] of group.spellings) drop(sent, path);
  const written = (spelling: Spelling, which: 0 | 1) =>
    (spelling[1] ?? group.values)[which];
  const alone = [
    [first, 0],
    [second, 1],
  ].map(([spelling, which]) => {
    const input = structuredClone(sent);
    put(
      input,
      (spelling as Spelling)[0],
      written(spelling as Spelling, which as 0 | 1),
    );
    return input;
  });
  put(sent, first[0], written(first, 0));
  put(sent, second[0], written(second, 1));
  const label = `${group.operation} ${group.what}: ${first[0]} + ${second[0]}`;
  const before = recorded();
  const { answer } = await call(group.operation, sent);
  const problems: string[] = [];
  const say = (problem: string) =>
    problems.push(
      `${label}: ${problem}\n  sent ${JSON.stringify(sent)}\n  ${answer.error?.message}`,
    );
  if (recorded() !== before) say("wrote");
  const prepared = prepareOperationInput(
    sent,
    spec.businessInputSchema,
    spec.inputRecovery,
  );
  if (prepared.valid || answer.status === "success") {
    say("accepted");
    return problems;
  }
  const message = answer.error?.message ?? "";
  for (const value of [written(first, 0), written(second, 1)]) {
    const json = JSON.stringify(value);
    if (
      typeof value === "boolean"
        ? !message.includes(`= ${json}`) && !message.includes(`:${json}`)
        : !message.includes(typeof value === "string" ? value : json) &&
          !message.includes(JSON.stringify(value).slice(1, -1))
    )
      say(`does not name ${json}`);
  }
  const { retryInput, retryLossy } = prepared;
  if (retryInput === undefined) return problems;
  if (retryLossy !== true) say("is marked ready");
  for (const input of alone) {
    // A spelling Kibi refuses by itself cannot fill a retry either.
    if (
      !prepareOperationInput(
        input,
        spec.businessInputSchema,
        spec.inputRecovery,
      ).valid
    )
      continue;
    const marked = JSON.stringify(retryInput).includes("<the one ");
    if (marked) accepted += 1;
    const read = spec.inputRecovery?.normalize?.(input).input ?? input;
    const retried = prepareOperationInput(
      filled(retryInput, read) as Input,
      spec.businessInputSchema,
      spec.inputRecovery,
    );
    if (!retried.valid)
      say(
        `filled from ${JSON.stringify(input)} is refused: ${retried.errors.join("; ")}\n  retry ${JSON.stringify(retryInput)}`,
      );
  }
  return problems;
}

describe("one field written twice with two values", () => {
  test("is refused, never ready, both values named, either one accepted", async () => {
    const problems: string[] = [];
    let cases = 0;
    for (const group of [...GROUPS, ...reviewGroups()])
      for (const first of group.spellings)
        for (const second of group.spellings) {
          if (first === second) continue;
          cases += 1;
          problems.push(...(await problemsOf(group, first, second)));
        }
    expect(problems.slice(0, 20).join("\n\n")).toBe("");
    expect(problems).toEqual([]);
    // Guards against a group list or a filled retry going quietly empty.
    expect(cases).toBeGreaterThan(400);
    expect(accepted).toBeGreaterThan(200);
  }, 1_800_000);
});
