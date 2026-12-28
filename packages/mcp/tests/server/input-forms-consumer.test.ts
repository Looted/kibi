import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { firmEditStatementVersion } from "@getkibi/agent-core/firm-edit-review";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { AjvJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/ajv";
import { loadOperationSpec } from "../../../cli/src/cli-operation-loader.js";
import { semanticClaimKey } from "../../../cli/src/operations/semantic-advisor/clauses.js";
import { OPERATION_DATA_SCHEMAS } from "../../../cli/src/public/operations/contracts.js";
import { isolatedMcpSandboxEnv } from "../helpers/isolated-env.js";

/**
 * A value given under another of Kibi's names, or beside the object it
 * belongs in, records what the canonical input records. Two workspaces run the
 * same writes, one in the canonical form on the CLI JSON route and one in the
 * other form through kibi-mcp; their authored .kb files stay equal byte for
 * byte, timestamps aside.
 */

const REPO_ROOT = path.resolve(import.meta.dir, "../../../..");
const KIBI_CLI = path.join(REPO_ROOT, "packages/cli/bin/kibi");
const KIBI_MCP = path.join(REPO_ROOT, "packages/mcp/bin/kibi-mcp");

type Json = Record<string, unknown>;

const STATEMENT = "API keys must expire ninety days after they are created.";
const SOURCE = `export function expireKey(createdAt: number, now: number): boolean {
  return now - createdAt > 90 * 86_400_000;
}
`;

function sandboxEnv(): Record<string, string> {
  const env = isolatedMcpSandboxEnv({ KIBI_MCP_TOOLS: "full" });
  for (const key of Object.keys(env)) {
    if (
      key.startsWith("KIBI_PROOF_") ||
      key === "KIBI_WORKSPACE" ||
      key === "KIBI_PROJECT_ROOT" ||
      key === "KIBI_ROOT" ||
      key === "KIBI_DIAGNOSTIC_MODE"
    )
      Reflect.deleteProperty(env, key);
  }
  return Object.fromEntries(
    Object.entries(env).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}

function write(root: string, relativePath: string, content: string): void {
  const target = path.join(root, relativePath);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content);
}

function workspaceOf(label: string): string {
  const dir = realpathSync(
    mkdtempSync(path.join(os.tmpdir(), `kibi-forms-${label}-`)),
  );
  const run = (command: string, args: string[]) =>
    execFileSync(command, args, {
      cwd: dir,
      env: sandboxEnv(),
      stdio: "pipe",
      timeout: 180_000,
    });
  run("git", ["init", "-q", "-b", "main"]);
  run("node", [KIBI_CLI, "init"]);
  write(dir, "src/keys.ts", SOURCE);
  write(
    dir,
    ".kb/requirements/REQ-key-expiry.md",
    `---\nid: REQ-key-expiry\ntitle: API keys expire\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
  );
  write(
    dir,
    ".kb/symbols.yaml",
    [
      "symbols:",
      "  - id: SYM-expire-key",
      "    title: expireKey",
      "    sourceFile: src/keys.ts",
      "    relationships:",
      "      - type: implements",
      "        target: REQ-key-expiry",
      "",
    ].join("\n"),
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
  return dir;
}

/** The CLI JSON route: the envelope, whether it succeeded or refused. */
function cli(cwd: string, route: string, input: Json): Json {
  const run = spawnSync("node", [KIBI_CLI, route, "--input", "-"], {
    cwd,
    env: sandboxEnv(),
    encoding: "utf8",
    input: `${JSON.stringify(input)}\n`,
    timeout: 180_000,
  });
  return JSON.parse(run.stdout) as Json;
}

/** The authored knowledge of a workspace, timestamps blanked. */
function authored(root: string): Record<string, string> {
  const files: Record<string, string> = {};
  const walk = (relative: string) => {
    for (const name of readdirSync(path.join(root, relative)).sort()) {
      const next = path.join(relative, name);
      // The compiled store, and journals that hash the timestamped bytes.
      if (["branches", "briefs", "pending-sources"].includes(name)) continue;
      if (statSync(path.join(root, next)).isDirectory()) walk(next);
      else if (
        /\.(md|yaml|yml|json|jsonl)$/.test(name) &&
        name !== "symbol-coordinates.yaml"
      )
        files[next] = readFileSync(path.join(root, next), "utf8").replace(
          /\d{4}-\d\d-\d\dT[\d:.]+Z/g,
          "<time>",
        );
    }
  };
  walk(".kb");
  return files;
}

let canonical: string;
let other: string;
let client: Client;

beforeAll(async () => {
  canonical = workspaceOf("canonical");
  other = workspaceOf("other");
  client = new Client({ name: "kibi-consumer", version: "1.0.0" });
  await client.connect(
    new StdioClientTransport({
      command: "node",
      args: [KIBI_MCP],
      cwd: other,
      env: sandboxEnv(),
      stderr: "pipe",
    }),
  );
}, 600_000);

afterAll(async () => {
  await client.close();
  for (const dir of [canonical, other]) {
    spawnSync("node", [KIBI_CLI, "engine", "stop"], {
      cwd: dir,
      env: sandboxEnv(),
      timeout: 60_000,
    });
    rmSync(dir, { recursive: true, force: true });
  }
}, 180_000);

async function mcp(name: string, args: Json) {
  const result = await client.callTool({ name, arguments: args });
  const content = result.content as { type: string; text: string }[];
  return {
    failed: result.isError === true,
    text: content.map((part) => part.text).join("\n"),
    envelope: result.structuredContent as Json,
  };
}

/** Write `plain` in one workspace and `alternative` in the other. */
async function same(
  tool: string,
  route: string,
  plain: Json,
  alternative: Json,
  applied: string[],
): Promise<void> {
  const first = cli(canonical, route, plain);
  expect(first.status, JSON.stringify(first)).not.toBe("error");
  expect((first.data as Json).aliasesApplied).toBeUndefined();
  const second = await mcp(tool, alternative);
  expect(second.failed, second.text).toBe(false);
  expect((second.envelope.data as Json).aliasesApplied).toEqual(applied);
  expect(authored(other)).toEqual(authored(canonical));
}

/** `input` is refused on both routes, names each form and writes nothing. */
async function refusedTwice(
  tool: string,
  route: string,
  input: Json,
  named: string[],
): Promise<void> {
  const before = [authored(canonical), authored(other)];
  const first = cli(canonical, route, input);
  expect(first.status).toBe("error");
  const second = await mcp(tool, input);
  expect(second.failed).toBe(true);
  for (const name of named) {
    expect(JSON.stringify(first)).toContain(name);
    expect(second.text).toContain(name);
  }
  expect([authored(canonical), authored(other)]).toEqual(before);
}

const RULE = "Sessions must end after one hour of inactivity.";

describe("a planned fact", () => {
  const fact = {
    type: "fact",
    id: "FACT-planned-seen",
    title: "Keys were seen to expire",
    status: "active",
    fact_kind: "observation",
  };
  const requirement = {
    type: "req",
    id: "REQ-planned-keys",
    properties: { title: "Planned keys", status: "open" },
    document: {
      body: "Keys of a planned kind must be listed for their owner.",
    },
    why: "Owners asked to see them.",
  };

  test("is refused for a key or a differing copy that would not be recorded", async () => {
    const withKey = { ...fact, statement: "zed", why: "asked for" };
    const refused = cli(canonical, "upsert", {
      ...requirement,
      plannedFacts: [withKey],
    });
    expect(refused.status).toBe("error");
    await refusedTwice(
      "kb_upsert",
      "upsert",
      { ...requirement, plannedFacts: [withKey] },
      ["must NOT have additional properties: statement", "zed"],
    );
    await refusedTwice(
      "kb_supersede",
      "supersede",
      {
        from: "REQ-key-expiry",
        to: "REQ-key-expiry-planned",
        statement: "API keys must expire ten days after they are created.",
        why: "The security review on Monday asked for a much shorter lifetime.",
        origin: { kind: "human", ref: "ten days" },
        plannedFacts: [withKey],
      },
      ["must NOT have additional properties: statement"],
    );
    await refusedTwice(
      "kb_upsert",
      "upsert",
      {
        ...requirement,
        plannedFacts: [{ ...fact, properties: { title: "Another title" } }],
      },
      ["plannedFacts[0].properties.title and plannedFacts[0].title"],
    );
  }, 600_000);

  test("is planned as one document however its path is written, and refused outside the workspace", () => {
    const { title, status, fact_kind, ...rest } = fact;
    const planFor = (documentPath: string) =>
      cli(canonical, "supersede", {
        from: "REQ-key-expiry",
        to: "REQ-key-expiry-planned",
        statement: "API keys must expire ten days after they are created.",
        why: "The security review on Monday asked for a much shorter key lifetime after an incident.",
        origin: { kind: "human", ref: "ten days" },
        plannedFacts: [
          {
            ...rest,
            properties: { title, status, fact_kind },
            document: { path: documentPath, body: "Seen on Monday." },
          },
        ],
      });
    const relative = ".kb/facts/FACT-planned-seen.md";
    const hashOf = (answer: Json) => (answer.data as Json)?.planHash;
    const plain = planFor(relative);
    expect(hashOf(plain), JSON.stringify(plain)).toBeString();
    for (const spelling of [
      `./${relative}`,
      relative.replaceAll("/", "\\"),
      path.join(canonical, relative),
    ])
      expect(hashOf(planFor(spelling))).toBe(hashOf(plain));
    const outside = planFor(path.join(path.dirname(canonical), "FACT.md"));
    expect(outside.status).toBe("error");
    expect(JSON.stringify(outside.error)).toContain("document.path must be");
  }, 600_000);

  test("takes a document given as text as its body", async () => {
    const { title, status, fact_kind, ...rest } = fact;
    const properties = { title, status, fact_kind };
    await same(
      "kb_upsert",
      "upsert",
      {
        ...requirement,
        plannedFacts: [
          { ...rest, properties, document: { body: "Seen on Monday." } },
        ],
      },
      {
        ...requirement,
        plannedFacts: [{ ...rest, properties, document: "Seen on Monday." }],
      },
      ["plannedFacts[0].document read as plannedFacts[0].document.body"],
    );
    expect(Object.values(authored(other)).join()).toContain("Seen on Monday.");
  }, 600_000);

  test("is refused for a document given as null or as a file name", async () => {
    for (const document of [null, "facts.md"]) {
      const before = authored(other);
      await refusedTwice(
        "kb_upsert",
        "upsert",
        { ...requirement, plannedFacts: [{ ...fact, document }] },
        ["document"],
      );
      expect(authored(other)).toEqual(before);
    }
  }, 600_000);
});

describe("one value given in two forms", () => {
  test("is recorded once by kb_upsert, and the copy is listed", async () => {
    const base = {
      type: "adr",
      id: "ADR-idle-window",
      properties: { title: "Idle window", status: "accepted" },
    };
    const prose = "One window for every session.";
    const origin = { kind: "human", ref: "they said: one window" };
    const reordered = { ref: origin.ref, kind: origin.kind };
    const link = {
      type: "relates_to",
      from: "ADR-idle-window",
      to: "REQ-key-expiry",
    };
    const plain = {
      ...base,
      properties: { ...base.properties, origin },
      document: { body: prose },
      relationships: [link],
    };
    await same(
      "kb_upsert",
      "upsert",
      plain,
      {
        ...plain,
        origin: reordered,
        properties: { ...plain.properties, body: prose },
        relationships: [{ ...link, target: "REQ-key-expiry" }],
      },
      [
        "origin dropped: properties.origin says it",
        "properties.body dropped: document.body says it",
        "relationships[0].target dropped: relationships[0].to says it",
      ],
    );
    await refusedTwice(
      "kb_upsert",
      "upsert",
      { ...plain, relationships: [{ ...link, target: "REQ-session-idle" }] },
      ["relationships[0].to", "relationships[0].target"],
    );
  }, 600_000);

  test("is reviewed once by kb_review_firm_edit", async () => {
    const review = {
      requirementId: "REQ-key-expiry",
      sourceFile: "src/keys.ts",
      symbol: "expireKey",
      verdict: "keeps",
      note: "Still ninety days, checked again.",
      statementVersion: firmEditStatementVersion(STATEMENT),
    };
    await same(
      "kb_review_firm_edit",
      "review-firm-edit",
      { reviews: [review] },
      { reviews: [review], ...review },
      Object.keys(review).map(
        (name) => `${name} dropped: reviews[0].${name} says it`,
      ),
    );
  }, 600_000);

  test("is recorded once by kb_record", async () => {
    const quote = "they said: log out idle keys";
    const call = {
      statement: "Idle keys must be disabled after thirty days.",
      why: "Unused keys were abused.",
      saidBy: "user",
      quote,
      code: [{ file: "src/keys.ts", symbol: "expireKey" }],
    };
    const copied = {
      ...call,
      origin: { kind: "human", ref: quote },
      rationale: call.why,
      properties: { why: call.why },
      code: [
        {
          file: "src/keys.ts",
          sourceFile: "src/keys.ts",
          path: "src/keys.ts",
          symbol: "expireKey",
        },
      ],
    };
    await same("kb_record", "record", call, copied, [
      "rationale dropped: why says it",
      "properties.why dropped: why says it",
      "code[0].sourceFile dropped: code[0].file says it",
      "code[0].path dropped: code[0].file says it",
      "origin.kind dropped: saidBy says it",
      "origin.ref dropped: quote says it",
    ]);
    const next = {
      ...call,
      statement: "Idle keys must be listed for their owner.",
    };
    for (const differing of [
      { origin: { ref: "other words" } },
      { rationale: "Another reason." },
      { properties: { why: "Another reason." } },
      {
        code: [
          {
            file: "src/keys.ts",
            sourceFile: "src/other.ts",
            symbol: "expireKey",
          },
        ],
      },
    ]) {
      const before = [authored(canonical), authored(other)];
      expect(cli(canonical, "record", { ...next, ...differing }).status).toBe(
        "error",
      );
      const answer = await mcp("kb_record", { ...next, ...differing });
      expect(answer.failed).toBe(true);
      expect([authored(canonical), authored(other)]).toEqual(before);
    }
  }, 600_000);
});

describe("a value in another of Kibi's forms", () => {
  test("prose in properties is the document body", async () => {
    const base = {
      type: "adr",
      id: "ADR-session-store",
      properties: { title: "Sessions live in one store", status: "accepted" },
    };
    const prose = "One store holds sessions so they end together.";
    await same(
      "kb_upsert",
      "upsert",
      { ...base, document: { body: prose } },
      { ...base, properties: { ...base.properties, body: prose } },
      ["properties.body read as document.body"],
    );
    const second = { ...base, id: "ADR-session-cache" };
    await same(
      "kb_upsert",
      "upsert",
      { ...second, document: { body: prose } },
      { ...second, properties: { ...second.properties, document: prose } },
      ["properties.document read as document.body"],
    );
    await refusedTwice(
      "kb_upsert",
      "upsert",
      {
        ...base,
        document: { body: prose },
        properties: { ...base.properties, body: "Other prose." },
      },
      ["document.body and properties.body"],
    );
  }, 600_000);

  test("requirement fields beside properties are read into it", async () => {
    const properties = { title: "Sessions end", status: "open" };
    const base = {
      type: "req",
      id: "REQ-session-idle",
      document: { body: RULE },
      why: "Unattended screens.",
    };
    const origin = { kind: "human", ref: "they said: end idle sessions" };
    await same(
      "kb_upsert",
      "upsert",
      {
        ...base,
        properties: { ...properties, origin, rests_on: ["one user per key"] },
      },
      { ...base, properties, origin, restsOn: ["one user per key"] },
      [
        "origin read as properties.origin",
        "restsOn read as properties.rests_on",
      ],
    );
    await refusedTwice(
      "kb_upsert",
      "upsert",
      {
        ...base,
        origin,
        properties: { ...properties, origin: { kind: "agent" } },
      },
      ["properties.origin and origin"],
    );
    await refusedTwice(
      "kb_upsert",
      "upsert",
      {
        ...base,
        restsOn: ["a"],
        properties: { ...properties, rests_on: ["b"] },
      },
      ["properties.rests_on and restsOn"],
    );
  }, 600_000);

  test("camelCase fact fields are their snake_case fields", async () => {
    const subject = {
      type: "fact",
      id: "FACT-SUBJECT-session",
      document: { body: "A signed-in session." },
    };
    const names = { title: "Session", status: "active" };
    await same(
      "kb_upsert",
      "upsert",
      {
        ...subject,
        properties: {
          ...names,
          fact_kind: "subject",
          subject_key: "auth.session",
        },
      },
      {
        ...subject,
        properties: {
          ...names,
          factKind: "subject",
          subjectKey: "auth.session",
        },
      },
      [
        "properties.factKind read as properties.fact_kind",
        "properties.subjectKey read as properties.subject_key",
      ],
    );
    await refusedTwice(
      "kb_upsert",
      "upsert",
      {
        ...subject,
        properties: {
          ...names,
          fact_kind: "subject",
          factKind: "observation",
          subject_key: "auth.session",
        },
      },
      ["properties.fact_kind and properties.factKind"],
    );
    expect(authored(other)).toEqual(authored(canonical));
  }, 600_000);

  test("the inventory and pair reviews beside properties, and their other names", async () => {
    const second = "Sessions must end after two hours of inactivity at night.";
    const properties = {
      title: "Sessions end at night",
      status: "open",
      origin: { kind: "agent" },
    };
    const base = {
      type: "req",
      id: "REQ-session-night",
      document: { body: second },
      why: "Unattended screens.",
      relationships: [
        {
          type: "relates_to",
          from: "REQ-session-night",
          to: "REQ-session-idle",
        },
      ],
    };
    const inventory = [
      {
        claim_key: semanticClaimKey(second.replace(/\.$/, "")),
        status: "ontology_gap",
        subjects: ["auth.session"],
      },
    ];
    const review = {
      verdict: "no_conflict",
      origin: { kind: "agent" },
      claims: [semanticClaimKey(second.replace(/\.$/, ""))],
    };
    await same(
      "kb_upsert",
      "upsert",
      {
        ...base,
        properties: {
          ...properties,
          semantic_inventory: inventory,
          pair_reviews: [
            {
              ...review,
              with: "REQ-session-idle",
              separated_by: "at night",
            },
          ],
        },
      },
      {
        ...base,
        properties,
        semantic_inventory: inventory,
        pair_reviews: [
          { ...review, partner: "REQ-session-idle", separatedBy: "at night" },
        ],
      },
      [
        "semantic_inventory read as properties.semantic_inventory",
        "pair_reviews read as properties.pair_reviews",
        "properties.pair_reviews[0].partner read as properties.pair_reviews[0].with",
        "properties.pair_reviews[0].separatedBy read as properties.pair_reviews[0].separated_by",
      ],
    );
    await refusedTwice(
      "kb_upsert",
      "upsert",
      {
        ...base,
        properties: {
          ...properties,
          pair_reviews: [
            {
              ...review,
              with: "REQ-session-idle",
              requirementId: "REQ-key-expiry",
            },
          ],
        },
      },
      ["pair_reviews[0].with and properties.pair_reviews[0].requirementId"],
    );
    await same(
      "kb_upsert",
      "upsert",
      {
        ...base,
        properties: {
          ...properties,
          tags: ["sessions", "night"],
          semantic_inventory: inventory,
          pair_reviews: [
            { ...review, with: "REQ-session-idle", separated_by: "at night" },
          ],
        },
      },
      {
        ...base,
        properties: { ...properties, semantic_inventory: inventory },
        tags: ["sessions", "night"],
        pair_reviews: [
          {
            ...review,
            requirement: "REQ-session-idle",
            separated_by: "at night",
          },
        ],
      },
      [
        "tags read as properties.tags",
        "pair_reviews read as properties.pair_reviews",
        "properties.pair_reviews[0].requirement read as properties.pair_reviews[0].with",
      ],
    );
  }, 600_000);

  test("an empty list beside a filled one is absent from kb_delete", async () => {
    const relationships = [
      { type: "relates_to", from: "REQ-session-night", to: "REQ-session-idle" },
    ];
    await same(
      "kb_delete",
      "delete",
      { relationships },
      { relationships, ids: [] },
      ["empty ids read as absent"],
    );
    for (const input of [
      { id: "ADR-session-cache" },
      { type: "adr", id: "ADR-session-cache" },
    ]) {
      await refusedTwice("kb_delete", "delete", input, ["ids: ["]);
      const refused = cli(canonical, "delete", input);
      expect(JSON.stringify(refused)).not.toContain('"retry"');
    }
  }, 600_000);

  test("one flat review is reviews: [it]", async () => {
    const review = {
      requirementId: "REQ-key-expiry",
      sourceFile: "src/keys.ts",
      symbol: "expireKey",
      verdict: "keeps",
      note: "Still ninety days.",
      statementVersion: firmEditStatementVersion(STATEMENT),
    };
    await same(
      "kb_review_firm_edit",
      "review-firm-edit",
      { reviews: [review] },
      review,
      [
        "requirementId, sourceFile, symbol, verdict, note, statementVersion read as reviews: [{...}]",
      ],
    );
    await refusedTwice(
      "kb_review_firm_edit",
      "review-firm-edit",
      { reviews: [review], verdict: "changes" },
      ["reviews[0].verdict and verdict name the same field"],
    );
  }, 600_000);

  test("kb_supersede takes restsOn as rests_on", async () => {
    const call = {
      from: "REQ-session-idle",
      to: "REQ-session-idle-short",
      statement: "Sessions must end after ten minutes of inactivity.",
      why: "The security review on Monday asked for a much shorter idle window than one hour.",
      origin: { kind: "human", ref: "they said: ten minutes" },
    };
    const restsOn = ["one user per key"];
    const plan = cli(canonical, "supersede", { ...call, rests_on: restsOn });
    const planned = await mcp("kb_supersede", { ...call, restsOn });
    expect(planned.failed, planned.text).toBe(false);
    const hash = (envelope: Json) => (envelope.data as Json).planHash as string;
    expect(hash(planned.envelope)).toBeString();
    await same(
      "kb_supersede",
      "supersede",
      { ...call, rests_on: restsOn, approvedPlanHash: hash(plan) },
      { ...call, restsOn, approvedPlanHash: hash(planned.envelope) },
      ["restsOn read as rests_on"],
    );
    await refusedTwice(
      "kb_supersede",
      "supersede",
      { ...call, restsOn, rests_on: ["two users per key"] },
      ["rests_on and restsOn"],
    );
  }, 600_000);

  test("kb_record names the TEST entities for a file, or how to make one", async () => {
    const call = {
      statement: "Keys must be revoked when their owner leaves.",
      why: "Leavers kept access.",
      saidBy: "agent",
      code: [{ file: "src/keys.ts", symbol: "expireKey" }],
      test: "test/keys.test.ts",
    };
    const refused = cli(canonical, "record", call);
    const first = JSON.stringify(refused);
    expect(first).toContain("No TEST entity is linked to test/keys.test.ts");
    expect(first).toContain("<the id of the TEST entity you create first>");
    // What the refusal says to send is accepted.
    const created = cli(canonical, "upsert", {
      type: "test",
      id: "TEST-keys-revoked",
      properties: { title: "Leavers lose their keys", status: "pending" },
      document: { body: "A leaver's key no longer signs in." },
    });
    expect(created.status, JSON.stringify(created)).not.toBe("error");
    const recorded = cli(canonical, "record", {
      ...call,
      test: "TEST-keys-revoked",
    });
    expect(recorded.status, JSON.stringify(recorded)).not.toBe("error");
    // Now that a symbol of the file is covered by it, it is named.
    const again = cli(canonical, "record", {
      ...call,
      statement: "Keys must be revoked when their team is deleted.",
      test: "TEST-nothing",
    });
    expect(again.status).toBe("error");
    expect(JSON.stringify(again)).toContain(
      "TEST entities linked to src/keys.ts: TEST-keys-revoked",
    );
  }, 600_000);
});

/** Per operation, an input it refuses that carries a value it does not take. */
const REFUSED: Readonly<Record<string, { route: string; input: Json }>> = {
  kb_upsert: {
    route: "upsert",
    input: {
      type: "adr",
      id: "ADR-marker",
      properties: { title: "A cache", status: "accepted" },
      approved_by: "zz-marker",
    },
  },
  kb_validate_upsert: {
    route: "validate-upsert",
    input: { type: "adr", surplus: "zz-marker" },
  },
  kb_record: {
    route: "record",
    input: { statement: "Keys must rotate.", surplus: "zz-marker" },
  },
  kb_review_firm_edit: {
    route: "review-firm-edit",
    input: { reviews: [{ verdict: "keeps", approved_by: "zz-marker" }] },
  },
  kb_delete: { route: "delete", input: { id: "zz-marker" } },
  kb_supersede: {
    route: "supersede",
    input: { from: "REQ-a", implementedBy: ["zz-marker"] },
  },
  kb_apply_plan: { route: "apply-plan", input: { plan: "zz-marker" } },
};

describe("a value a write records nowhere", () => {
  test("is listed as ignored by kb_upsert for a symbol's prose", async () => {
    for (const given of [{ body: "Why." }, { document: "Why." }]) {
      const symbol = await mcp("kb_upsert", {
        type: "symbol",
        id: "SYM-prose-nowhere",
        title: "expireKey",
        status: "active",
        sourceFile: "src/keys.ts",
        ...given,
      });
      expect(symbol.failed, symbol.text).toBe(false);
      expect((symbol.envelope.data as Json).aliasesApplied).toContain(
        "document.body ignored: a symbol record holds no prose",
      );
    }
  }, 600_000);

  test("is listed as ignored by kb_upsert and kb_review_firm_edit", async () => {
    const dropsReason = "the person dropped it";
    const upsert = await mcp("kb_upsert", {
      type: "fact",
      id: "FACT-unused-reason",
      properties: {
        title: "Unused",
        status: "active",
        fact_kind: "observation",
      },
      dropsReason,
    });
    expect(upsert.failed, upsert.text).toBe(false);
    expect((upsert.envelope.data as Json).aliasesApplied).toEqual([
      "dropsReason ignored: the write drops no earlier reason",
    ]);
    const review = cli(canonical, "review-firm-edit", {
      dryRun: true,
      reviews: [
        {
          requirementId: "REQ-key-expiry",
          sourceFile: "src/keys.ts",
          symbol: "expireKey",
          verdict: "keeps",
          note: "Still ninety days.",
          statementVersion: firmEditStatementVersion(STATEMENT),
          testId: "TEST-none",
        },
      ],
    });
    expect(
      (review.data as Json).aliasesApplied,
      JSON.stringify(review),
    ).toEqual(["reviews[0].testId ignored: a keeps review does not record it"]);
  }, 600_000);
});

describe("a name another write takes", () => {
  const rule = "Audit entries must be kept for thirty days.";

  test("kb_upsert records saidBy and quote as its origin, and no approval", async () => {
    const plain = {
      type: "req",
      id: "REQ-audit-kept",
      properties: { title: "Audit entries are kept", status: "open" },
      document: { body: rule },
      why: "The auditors asked for a month of history.",
    };
    const first = cli(canonical, "upsert", {
      ...plain,
      properties: {
        ...plain.properties,
        origin: { kind: "human", ref: "keep a month" },
      },
    });
    expect(first.status, JSON.stringify(first)).not.toBe("error");
    const second = await mcp("kb_upsert", {
      ...plain,
      saidBy: "user",
      quote: "keep a month",
    });
    expect(second.failed, second.text).toBe(false);
    expect((second.envelope.data as Json).aliasesApplied).toEqual([
      "saidBy read as properties.origin.kind",
      "quote read as properties.origin.ref",
    ]);
    const file = ".kb/requirements/REQ-audit-kept.md";
    expect(authored(other)[file]).toBe(authored(canonical)[file] as string);
    expect(authored(other)[file]).toContain("ref: keep a month");
    expect(authored(other)[file]).not.toContain("approved_by");
  }, 600_000);

  test("a firm requirement refuses either name of who said it alike", async () => {
    const change = {
      type: "req",
      id: "REQ-audit-kept",
      properties: { semantic_text: "Audit entries must be kept for one day." },
    };
    const replacement = {
      from: "REQ-audit-kept",
      to: "REQ-audit-kept-shortly",
      statement: "Audit entries must be kept for one day.",
      why: "An agent decided on its own that one day of history would be enough.",
      firmness: "firm",
    };
    const before = authored(canonical);
    for (const [route, canonicalForm, otherForm] of [
      [
        "upsert",
        {
          ...change,
          properties: { ...change.properties, origin: { kind: "agent" } },
        },
        { ...change, saidBy: "agent" },
      ],
      [
        "supersede",
        { ...replacement, origin: { kind: "agent" } },
        { ...replacement, saidBy: "agent" },
      ],
    ] as const) {
      const first = cli(canonical, route, canonicalForm);
      const second = cli(canonical, route, otherForm);
      expect(first.status, JSON.stringify(first)).toBe("error");
      expect((second.error as Json).message).toBe(
        (first.error as Json).message,
      );
    }
    expect(authored(canonical)).toEqual(before);
  }, 600_000);

  test("kb_supersede reads drops_reason, rationale and semantic_text", () => {
    const why =
      "The person said the archive moved, so the month of history is not needed.";
    const base = {
      from: "REQ-audit-kept",
      to: "REQ-audit-kept-shortly",
      origin: { kind: "human", ref: "the archive moved, keep a week" },
    };
    const text = "Audit entries must be kept for seven days.";
    const hashOf = (input: Json) => {
      const answer = cli(canonical, "supersede", input);
      expect(answer.status, JSON.stringify(answer)).not.toBe("error");
      return (answer.data as Json).planHash;
    };
    expect(
      hashOf({
        ...base,
        semantic_text: text,
        rationale: why,
        drops_reason: "the archive moved",
      }),
    ).toBe(
      hashOf({
        ...base,
        statement: text,
        why,
        dropsReason: "the archive moved",
      }),
    );
  }, 600_000);

  test("a property the authored file does not keep is listed as ignored", async () => {
    const answer = await mcp("kb_upsert", {
      type: "adr",
      id: "ADR-ticketed",
      title: "Ticketed",
      status: "accepted",
      links: ["https://tickets.example/8"],
      source: "https://tickets.example/7",
    });
    expect(answer.failed, answer.text).toBe(false);
    for (const name of ["source", "links"])
      expect((answer.envelope.data as Json).aliasesApplied).toContain(
        `properties.${name} ignored: the authored file does not keep it`,
      );
    expect(JSON.stringify(authored(other))).not.toContain("tickets.example");
  }, 600_000);

  test("a document string that names a file is refused, not read as text", async () => {
    for (const document of ["docs/my rules.md", "docs/rules.txt"]) {
      const before = authored(other);
      await refusedTwice(
        "kb_upsert",
        "upsert",
        {
          type: "adr",
          id: "ADR-named-file",
          title: "Named file",
          status: "accepted",
          document,
        },
        ["document must be object"],
      );
      expect(authored(other)).toEqual(before);
    }
  }, 600_000);

  test("one code location in both lists is recorded once", async () => {
    const link = { symbol: "bothLists" };
    const file = "src/both.ts";
    for (const root of [canonical, other])
      write(root, file, "export function bothLists() {}\n");
    const call = {
      type: "req",
      id: "REQ-both-lists",
      properties: { title: "Both lists", status: "open" },
      document: { body: "A key must expire after one day." },
      why: "Old keys leak.",
    };
    const implementedBy = [{ ...link, sourceFile: file }];
    const first = cli(canonical, "upsert", { ...call, implementedBy });
    expect(first.status, JSON.stringify(first)).not.toBe("error");
    const second = await mcp("kb_upsert", {
      ...call,
      code: [{ ...link, file }],
      implementedBy,
    });
    expect(second.failed, second.text).toBe(false);
    expect((second.envelope.data as Json).aliasesApplied).toEqual([
      "code[0].file read as code[0].sourceFile",
      "code dropped: implementedBy says it",
    ]);
    // Earlier tests leave the two workspaces apart, so only this record.
    const record = path.join(".kb", "requirements", "REQ-both-lists.md");
    expect(authored(other)[record]).toBe(authored(canonical)[record]);
  }, 600_000);

  test("a symbol's why is not sent to a body it does not have", async () => {
    await refusedTwice(
      "kb_upsert",
      "upsert",
      { type: "symbol", id: "SYM-expire-key", why: "it caps sessions" },
      ["give it to the requirement the symbol implements"],
    );
  }, 600_000);
});

describe("a value that is secret because of its field's name", () => {
  // Built from parts, so no scanner reads this file as holding a secret.
  const VALUE = ["Zx9v", "Q2wE77", "kLm4"].join("");
  const review = {
    requirementId: "REQ-key-expiry",
    sourceFile: "src/keys.ts",
    symbol: "expireKey",
    verdict: "changes",
    note: "the change keeps it",
  };
  const upsert = {
    type: "req",
    id: "REQ-named-secret",
    why: "Asked for.",
    properties: { title: "Keys", status: "open" },
  };
  const record = {
    statement: "Keys must be replaced yearly.",
    why: "Audit.",
    saidBy: "agent",
    code: [{ file: "src/keys.ts", symbol: "expireKey" }],
  };

  // One test for each name and tool: every call spawns the CLI once.
  const cases = ["password", "token", "api_key", "DB_PASS"].flatMap((name) =>
    ["kb_upsert", "kb_record", "kb_review_firm_edit"].map(
      (tool) => [name, tool] as const,
    ),
  );

  test.each(cases)(
    "under %s is repeated by no refusal or retry of %s, on either route",
    async (name, only) => {
      const held = { [name]: VALUE };
      const calls: [string, string, Json][] = [];
      calls.push(
        ["kb_upsert", "upsert", { ...upsert, ...held }],
        [
          "kb_upsert",
          "upsert",
          { ...upsert, properties: { ...upsert.properties, ...held } },
        ],
        [
          "kb_upsert",
          "upsert",
          { ...upsert, properties: { ...upsert.properties, extra: held } },
        ],
        [
          "kb_upsert",
          "upsert",
          { ...upsert, [name]: VALUE, properties: { [name]: "other" } },
        ],
        ["kb_record", "record", { ...record, ...held }],
        ["kb_record", "record", { ...record, properties: held }],
        [
          "kb_record",
          "record",
          { ...record, code: [{ ...record.code[0], ...held }] },
        ],
        [
          "kb_record",
          "record",
          {
            ...record,
            implementedBy: [{ ...record.code[0], extra: held }],
          },
        ],
        [
          "kb_review_firm_edit",
          "review-firm-edit",
          { reviews: [review], ...held },
        ],
        ["kb_review_firm_edit", "review-firm-edit", { ...review, ...held }],
        [
          "kb_review_firm_edit",
          "review-firm-edit",
          { reviews: [{ ...review, extra: held }] },
        ],
        [
          "kb_review_firm_edit",
          "review-firm-edit",
          { reviews: [review, { ...review, symbol: "other" }], ...held },
        ],
      );
      const before = authored(canonical);
      const repeated: string[] = [];
      for (const [tool, route, input] of calls.filter(([t]) => t === only)) {
        const first = cli(canonical, route, input);
        expect(first.status).toBe("error");
        const second = await mcp(tool, input);
        expect(second.failed).toBe(true);
        if (JSON.stringify(first).includes(VALUE))
          repeated.push(`cli ${JSON.stringify(input)}`);
        if (JSON.stringify(second).includes(VALUE))
          repeated.push(`mcp ${JSON.stringify(input)}`);
      }
      expect(repeated).toEqual([]);
      expect(authored(canonical)).toEqual(before);
    },
  );

  // A value inside quotes, which JSON text would hide behind its escapes,
  // and a retry that keeps the field a value is secret under.
  const quoted = `DB_PASSWORD="${VALUE}"`;
  const written: readonly [string, string, Json][] = [
    ["kb_record", "record", { ...record, statement: quoted, extra: 1 }],
    ["kb_record", "record", { ...record, semantic_text: quoted }],
    ["kb_upsert", "upsert", { ...upsert, note: quoted }],
    [
      "kb_upsert",
      "upsert",
      { ...upsert, properties: { title: "Keys", api_key: VALUE }, extra: 1 },
    ],
    [
      "kb_review_firm_edit",
      "review-firm-edit",
      {
        reviews: [
          { ...review, note: quoted },
          { ...review, symbol: "other" },
        ],
        note: "kept",
      },
    ],
  ];

  test.each(written)(
    "written into %s is repeated on neither route (%#)",
    async (tool, route, input) => {
      const first = cli(canonical, route, input);
      expect(first.status).toBe("error");
      expect(JSON.stringify(first)).not.toContain(VALUE);
      const second = await mcp(tool, input);
      expect(second.failed).toBe(true);
      expect(JSON.stringify(second)).not.toContain(VALUE);
    },
  );
});

describe("a secret a refused write was sent", () => {
  test("shows <redacted> on both routes, the words beside it kept", async () => {
    // Made here, so the file itself holds no secret.
    const value = ["Zx9v", "Q2wE77", "kLm4"].join("");
    const input = {
      statement: `Sign in with password: "${value}" before the job starts.`,
      why: "Audit.",
      saidBy: "agent",
      surplus: 1,
    };
    const first = cli(canonical, "record", input);
    const second = await mcp("kb_record", input);
    for (const answered of [JSON.stringify(first), JSON.stringify(second)]) {
      expect(answered).not.toContain(value);
      expect(answered).toContain("<redacted>");
      expect(answered).toContain("before the job starts.");
    }
  });

  test("leaves no copy of it in another field, on both routes", async () => {
    // Made here, so the file itself holds no secret.
    const value = ["Zx9v", "Q2wE77", "kLm4"].join("");
    const why = `Sign in with password: "${value}" there.`;
    const refused = {
      record: [
        "kb_record",
        {
          statement: why,
          why: "Audit.",
          saidBy: "agent",
          surplus: `use ${value} now`,
        },
      ],
      upsert: [
        "kb_upsert",
        {
          type: "req",
          id: "REQ-copied-secret",
          why,
          properties: { title: "Keys", status: "open" },
          relationships: [{ type: "relates_to", to: value }],
        },
      ],
    } as const;
    for (const [route, [tool, input]] of Object.entries(refused)) {
      const first = cli(canonical, route, input);
      const second = await mcp(tool, input);
      expect(first.status, route).toBe("error");
      expect(second.failed, route).toBe(true);
      expect(JSON.stringify(first), route).not.toContain(value);
      expect(JSON.stringify(second), route).not.toContain(value);
    }
  });
});

describe("a refused write's retry", () => {
  test("for a field given two values is never marked ready", async () => {
    const before = authored(canonical);
    const refused = cli(canonical, "record", {
      statement: "Keys must be replaced yearly.",
      why: "Audit.",
      rationale: "Another reason.",
      saidBy: "agent",
    });
    expect(refused.status).toBe("error");
    const [retry] = refused.nextActions as Json[];
    expect(retry?.reason).toStartWith("Not ready to send");
    expect(JSON.stringify(refused)).toContain("Another reason.");
    expect(authored(canonical)).toEqual(before);
  });

  test("keeps or names each value sent, for each operation that recovers input", async () => {
    const before = [authored(canonical), authored(other)];
    const recovering: string[] = [];
    for (const name of Object.keys(OPERATION_DATA_SCHEMAS)) {
      const spec = await loadOperationSpec(
        name as keyof typeof OPERATION_DATA_SCHEMAS,
      ).catch(() => undefined);
      if (spec?.inputRecovery !== undefined) recovering.push(name);
    }
    expect(Object.keys(REFUSED).sort()).toEqual(recovering.sort());
    for (const name of recovering) {
      const { route, input } = REFUSED[name] as { route: string; input: Json };
      const first = cli(canonical, route, input);
      expect(first.status, name).toBe("error");
      // The value is in the retry, in the refusal, or there is no retry.
      const said = JSON.stringify(first);
      expect(
        said.includes("zz-marker") || !said.includes('"retry"'),
        name,
      ).toBe(true);
      // kb_validate_upsert is a CLI route only.
      if (name === "kb_validate_upsert") continue;
      const second = await mcp(name, input);
      expect(second.failed, name).toBe(true);
      const answered = `${second.text} ${JSON.stringify(second.envelope)}`;
      expect(
        answered.includes("zz-marker") || !answered.includes('"retry"'),
        name,
      ).toBe(true);
    }
    expect([authored(canonical), authored(other)]).toEqual(before);
  }, 600_000);
});

describe("an ordinary word given as a password over MCP", () => {
  // Each is a word of Kibi's own answers, which must stay as it is.
  const WORDS = ["postgres", "status", "success", "title"];
  const TOOLS = [
    "kb_search",
    "kb_query",
    "kb_status",
    "kb_graph",
    "kb_upsert",
    "kb_record",
    "kb_delete",
    "kb_review_firm_edit",
  ];

  // Listed by a client of its own: the one that calls would else hold each
  // refusal, which carries no data, against the schema of an answer.
  let tools: Awaited<ReturnType<Client["listTools"]>>["tools"];
  beforeAll(async () => {
    const lister = new Client({ name: "kibi-lister", version: "1.0.0" });
    await lister.connect(
      new StdioClientTransport({
        command: "node",
        args: [KIBI_MCP],
        cwd: other,
        env: sandboxEnv(),
        stderr: "pipe",
      }),
    );
    ({ tools } = await lister.listTools());
    await lister.close();
  }, 120_000);

  test.each(TOOLS)(
    "leaves every answer of %s whole and valid",
    async (tool) => {
      const listed = tools.find((entry) => entry.name === tool);
      const fields = Object.entries(
        (listed?.inputSchema.properties ?? {}) as Record<
          string,
          { type?: string }
        >,
      ).filter(([, { type }]) => type === "string");
      for (const word of WORDS)
        for (const [field] of fields.slice(0, 3)) {
          const url = `why does the pool use postgres://postgres:${word}@localhost/app`;
          const { failed, text, envelope } = await mcp(tool, { [field]: url });
          expect(text).not.toContain("Output validation");
          expect(JSON.stringify(envelope ?? {})).not.toContain('"<redacted>":');
          if (!failed && listed?.outputSchema !== undefined)
            expect(
              new AjvJsonSchemaValidator().getValidator(listed.outputSchema)(
                envelope,
              ).errorMessage,
            ).toBeUndefined();
        }
    },
    120_000,
  );
});
