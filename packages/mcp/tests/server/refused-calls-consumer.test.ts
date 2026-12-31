import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  firmEditStatementHash,
  firmEditStatementVersion,
} from "@getkibi/agent-core/firm-edit-review";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { isolatedMcpSandboxEnv } from "../helpers/isolated-env.js";

/**
 * Calls Kibi used to refuse although it could read them, and refusals that
 * sent the caller the wrong way, run against one workspace through kibi-mcp
 * and the CLI JSON route.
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
const PAGE = "# Policy\n\n## Retention\n\nLogs are kept for thirty days.\n";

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

let root: string;
let client: Client;

function write(relativePath: string, content: string): void {
  const target = path.join(root, relativePath);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content);
}

const read = (relativePath: string) =>
  readFileSync(path.join(root, relativePath), "utf8");

function run(command: string, args: string[]): void {
  execFileSync(command, args, {
    cwd: root,
    env: sandboxEnv(),
    stdio: "pipe",
    timeout: 180_000,
  });
}

beforeAll(async () => {
  root = realpathSync(mkdtempSync(path.join(os.tmpdir(), "kibi-refused-")));
  run("git", ["init", "-q", "-b", "main"]);
  run("node", [KIBI_CLI, "init"]);
  write("src/keys.ts", SOURCE);
  write("src/other.ts", "export function unrelated(): number { return 1; }\n");
  write("docs/policy.md", PAGE);
  write(
    ".kb/requirements/REQ-key-expiry.md",
    `---\nid: REQ-key-expiry\ntitle: API keys expire\nstatus: open\nfirmness: firm\norigin:\n  kind: human\n  ref: keys expire after ninety days\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n\n## Context\n\nAsked for by the security review.\n`,
  );
  write(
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
  client = new Client({ name: "kibi-consumer", version: "1.0.0" });
  await client.connect(
    new StdioClientTransport({
      command: "node",
      args: [KIBI_MCP],
      cwd: root,
      env: sandboxEnv(),
      stderr: "pipe",
    }),
  );
}, 600_000);

afterAll(async () => {
  await client.close();
  spawnSync("node", [KIBI_CLI, "engine", "stop"], {
    cwd: root,
    env: sandboxEnv(),
    timeout: 60_000,
  });
  rmSync(root, { recursive: true, force: true });
}, 180_000);

async function mcp(name: string, args: Json) {
  const result = await client.callTool({ name, arguments: args });
  const content = result.content as { type: string; text: string }[];
  const envelope = result.structuredContent as Json;
  return {
    failed: result.isError === true,
    text: content.map((part) => part.text).join("\n"),
    data: envelope.data as Json,
    envelope,
  };
}

function cliRun(route: string, input: Json) {
  return spawnSync("node", [KIBI_CLI, route, "--input", "-"], {
    cwd: root,
    env: sandboxEnv(),
    encoding: "utf8",
    input: `${JSON.stringify(input)}\n`,
    timeout: 180_000,
  });
}

function cli(route: string, input: Json): Json {
  const spawned = spawnSync("node", [KIBI_CLI, route, "--input", "-"], {
    cwd: root,
    env: sandboxEnv(),
    encoding: "utf8",
    input: `${JSON.stringify(input)}\n`,
    timeout: 180_000,
  });
  return JSON.parse(spawned.stdout) as Json;
}

const head = () =>
  execFileSync("git", ["rev-parse", "--short", "HEAD"], {
    cwd: root,
    encoding: "utf8",
  }).trim();

const errorOf = (answer: Json) =>
  (answer.error as { message: string } | undefined)?.message;

const TOKENS = "API tokens must expire after ninety days.";
const tokens = (id: string, text: string, claim: string) => ({
  type: "req",
  id,
  properties: {
    title: id,
    status: "open",
    semantic_text: text,
    semantic_inventory: [
      {
        claim_key: "CLAIM-0000000000000000",
        claim_text: claim,
        role: "normative",
        status: "missing",
      },
    ],
  },
});

describe("a semantic_inventory entry without a span", () => {
  test("gets the span of its claim_text when the prose states it once", async () => {
    const plain = await mcp("kb_upsert", {
      type: "req",
      id: "REQ-token-expiry",
      properties: { title: "Tokens", status: "open", semantic_text: TOKENS },
    });
    expect(plain.failed, plain.text).toBe(false);
    const stored = (plain.data.inventoryApplied as Json[])[0] as Json;
    // The stored contract sent back without spans, as a caller rebuilds it.
    const answer = await mcp("kb_upsert", {
      type: "req",
      id: "REQ-token-expiry",
      properties: {
        semantic_inventory: [
          {
            claim_key: stored.claim_key,
            claim_text: stored.claim_text,
            role: stored.role,
            status: stored.status,
          },
        ],
      },
    });
    expect(answer.failed, answer.text).toBe(false);
    expect(answer.data.derivedFields).toContainEqual({
      field: "semantic_inventory[0].span",
      action: "filled",
    });
    expect(read(".kb/requirements/REQ-token-expiry.md")).toContain("end: 40");
  }, 600_000);

  test("is refused when the prose states its claim_text twice or not at all", () => {
    for (const [prose, claim, said] of [
      [
        "Logs rotate daily. Logs rotate daily.",
        "Logs rotate daily",
        "2 times in semantic_text",
      ],
      [
        "Logs must rotate daily.",
        "Logs rotate weekly",
        "0 times in semantic_text",
      ],
    ] as const) {
      const answer = cli("upsert", tokens("REQ-logs", prose, claim));
      expect(errorOf(answer)).toContain("semantic_inventory[0]");
      expect(errorOf(answer)).toContain(said);
    }
    const twice = "The limit must be 3. The limit must be 30.";
    expect(
      errorOf(cli("upsert", tokens("REQ-limit", twice, "The limit must be 3"))),
    ).toContain('({"start":0,"end":19} or {"start":21,"end":40})');
  }, 600_000);

  test("gets it on an ADR ledger too", async () => {
    const text = "Boxes must close.";
    const analyzed = await mcp("kb_model", { mode: "analyze", text });
    const [claim] = (
      JSON.stringify(analyzed.data).match(/CLAIM-[0-9A-F]{16}/g) ?? []
    ).slice(0, 1);
    const answer = await mcp("kb_upsert", {
      type: "adr",
      id: "ADR-boxes",
      dryRun: true,
      properties: {
        title: "Boxes",
        status: "accepted",
        semantic_text: text,
        semantic_inventory: [
          {
            claim_key: claim,
            claim_text: "Boxes must close",
            role: "normative",
            status: "missing",
          },
        ],
      },
      document: { body: "Why boxes close." },
    });
    expect(answer.text).not.toContain("required property 'span'");
    expect(answer.data.derivedFields).toContainEqual({
      field: "semantic_inventory[0].span",
      action: "filled",
    });
  }, 600_000);
});

describe("a statement version at another length", () => {
  const review = (statementVersion: string) => ({
    dryRun: true,
    reviews: [
      {
        requirementId: "REQ-key-expiry",
        sourceFile: "src/keys.ts",
        symbol: "expireKey",
        verdict: "keeps",
        note: "the change keeps it",
        statementVersion,
      },
    ],
  });
  const hash = firmEditStatementHash(STATEMENT).slice("sha256:".length);

  test("is accepted as the full hash or a longer prefix of it", async () => {
    for (const version of [
      hash,
      hash.slice(0, 12),
      `sha256:${hash}`,
      hash.slice(0, 8).toUpperCase(),
    ]) {
      const answer = await mcp("kb_review_firm_edit", review(version));
      expect(answer.failed, `${version}: ${answer.text}`).toBe(false);
    }
  }, 600_000);

  test("is refused when shorter, or not of the current statement", async () => {
    for (const version of [
      hash.slice(0, 7),
      `${hash.slice(0, 12)}0000`.replace(/.$/, "z"),
      `${hash}0`,
      "sha256:",
    ]) {
      const answer = await mcp("kb_review_firm_edit", review(version));
      expect(answer.failed, version).toBe(true);
      expect(answer.text).toContain("not the current statement's");
    }
  }, 600_000);

  test("its refusal offers one retry", async () => {
    const answer = await mcp("kb_review_firm_edit", review("00000000"));
    expect(answer.envelope.nextActions).toHaveLength(1);
  }, 600_000);
});

describe("a typed value changed to another type", () => {
  const fact = {
    type: "fact",
    id: "FACT-key-rotation",
    properties: {
      title: "Keys rotate",
      status: "active",
      fact_kind: "property_value",
      subject_key: "api.keys",
      property_key: "rotation",
      operator: "eq",
      value_type: "bool",
      value_bool: true,
    },
  };
  const change = (properties: Json) =>
    mcp("kb_upsert", { type: "fact", id: fact.id, properties });

  test("replaces the stored value and its type", async () => {
    expect((await mcp("kb_upsert", fact)).failed).toBe(false);
    const counted = await change({ value_int: 0 });
    expect(counted.failed, counted.text).toBe(false);
    let file = read(".kb/facts/FACT-key-rotation.md");
    expect(file).toContain("value_int: 0");
    expect(file).toContain("value_type: int");
    expect(file).not.toContain("value_bool");
    const listed = await change({ value_type: "set", value_set: ["a"] });
    expect(listed.failed, listed.text).toBe(false);
    file = read(".kb/facts/FACT-key-rotation.md");
    expect(file).not.toContain("value_int");
    const stored = await mcp("kb_query", { id: fact.id });
    expect(JSON.stringify(stored.data)).not.toContain("value_int");
  }, 600_000);

  test("still refuses two typed values in one write", async () => {
    const answer = await change({ value_int: 1, value_bool: false });
    expect(answer.failed).toBe(true);
    expect(answer.text).toContain("exactly one typed value field");
  }, 600_000);
});

describe("a new type of value on a fact a firm requirement rests on", () => {
  const ROTATE = "API sessions must expire ninety days after they are created.";
  const value = {
    type: "fact",
    id: "FACT-session-lifetime",
    properties: {
      title: "Session lifetime",
      status: "active",
      fact_kind: "property_value",
      subject_key: "api.sessions",
      property_key: "lifetime",
      operator: "eq",
      value_type: "int",
      value_int: 90,
    } as Json,
  };

  beforeAll(async () => {
    const analyzed = JSON.stringify(
      (await mcp("kb_model", { mode: "analyze", text: ROTATE })).data,
    );
    value.properties.claim_key = analyzed.match(/CLAIM-[0-9A-F]{16}/)?.[0];
    value.properties.claim_text = ROTATE.slice(0, -1);
    for (const input of [
      {
        type: "fact",
        id: "FACT-sessions",
        properties: {
          title: "Sessions",
          status: "active",
          fact_kind: "subject",
          subject_key: "api.sessions",
        },
        document: { body: "The sessions of the API; not browser cookies." },
      },
      value,
      {
        type: "req",
        id: "REQ-session-expiry",
        properties: {
          title: "Sessions expire",
          status: "open",
          firmness: "firm",
          origin: { kind: "human", ref: "sessions expire after ninety days" },
          semantic_text: ROTATE,
        },
        why: "security",
        relationships: ["constrains", "requires_property"].map((type) => ({
          type,
          from: "REQ-session-expiry",
          to: type === "constrains" ? "FACT-sessions" : "FACT-session-lifetime",
        })),
      },
    ]) {
      const answer = await mcp("kb_upsert", input);
      expect(answer.failed, answer.text).toBe(false);
    }
  }, 600_000);

  /** What the answer asks to be done, with the new value written `<new>`. */
  async function asked(properties: Json, dryRun: boolean, shown: string) {
    const answer = await mcp("kb_upsert", {
      type: "fact",
      id: value.id,
      properties,
      dryRun,
    });
    expect(answer.failed, answer.text).toBe(false);
    if (!dryRun)
      await mcp("kb_upsert", {
        type: "fact",
        id: value.id,
        properties: { value_type: "int", value_int: 90 },
      });
    return JSON.stringify(answer.data.nextActions).replaceAll(
      `to ${shown}.`,
      "to <new>.",
    );
  }

  test("asks the person, as a new value of the same type does", async () => {
    for (const dryRun of [true, false]) {
      const same = await asked({ value_int: 91 }, dryRun, "91");
      expect(same).toContain("ask the person whether this change covers it");
      expect(same).toContain("REQ-session-expiry");
      expect(await asked({ value_string: "ninety" }, dryRun, "ninety")).toBe(
        same,
      );
    }
  }, 600_000);
});

describe("a value_type that does not fit the typed value sent", () => {
  const values: Record<string, unknown> = {
    string: "x",
    int: 3,
    number: 1.5,
    bool: true,
    set: ["a"],
  };
  const fact = (id: string, properties: Json) => ({
    type: "fact",
    id,
    properties: {
      title: id,
      status: "active",
      fact_kind: "property_value",
      subject_key: "api.keys",
      property_key: id.toLowerCase(),
      operator: "eq",
      ...properties,
    },
  });
  const CLEAR = "requires exactly one typed value field";

  test("is refused saying so, on a new, a stored and a planned fact", async () => {
    const stored = fact("FACT-typed", { value_type: "int", value_int: 3 });
    expect((await mcp("kb_upsert", stored)).failed).toBe(false);
    for (const type of Object.keys(values))
      for (const [field, value] of Object.entries(values)) {
        const sent = { value_type: type, [`value_${field}`]: value };
        const writes = {
          new: { ...fact("FACT-fresh", sent), dryRun: true },
          stored: { ...fact("FACT-typed", sent), dryRun: true },
          planned: {
            type: "fact",
            id: "FACT-carrier",
            dryRun: true,
            properties: {
              title: "Carrier",
              status: "active",
              fact_kind: "observation",
            },
            plannedFacts: [fact("FACT-planned", sent)],
          },
        };
        for (const [where, input] of Object.entries(writes)) {
          const answer = await mcp("kb_upsert", input);
          const what = `${where} ${type}/${field}: ${answer.text}`;
          expect(answer.text, what).not.toContain("Query failed");
          if (type === field) expect(answer.failed, what).toBe(false);
          else expect(answer.text, what).toContain(CLEAR);
        }
      }
  }, 600_000);
});

describe("Kibi's own output sent back", () => {
  test("derived row fields are left out and listed", async () => {
    const answer = await mcp("kb_upsert", {
      type: "symbol",
      id: "SYM-expire-key",
      properties: {
        title: "expireKey",
        status: "active",
        sourceFile: "src/keys.ts",
      },
      relationships: [
        {
          type: "implements",
          from: "SYM-expire-key",
          to: "REQ-key-expiry",
          id: "r1",
          created_at: "2001-01-01T00:00:00Z",
          created_by: "someone",
          source: "elsewhere",
        },
      ],
    });
    expect(answer.failed, answer.text).toBe(false);
    for (const name of [
      "relationships[0].created_at",
      "relationships[0].id",
      "relationships[0].source",
    ])
      expect(answer.text).toContain(`${name} ignored: Kibi derives it`);
  }, 600_000);

  test("a row's source never stands in for its from", async () => {
    const answer = await mcp("kb_upsert", {
      type: "symbol",
      id: "SYM-expire-key",
      properties: {},
      relationships: [
        { type: "implements", source: "SYM-other", to: "REQ-key-expiry" },
      ],
    });
    expect(answer.failed).toBe(true);
  }, 600_000);
});

describe("staged inside each review", () => {
  const entry = (staged: boolean) => ({
    requirementId: "REQ-key-expiry",
    sourceFile: "src/keys.ts",
    symbol: "expireKey",
    verdict: "keeps",
    note: "the change keeps it",
    statementVersion: firmEditStatementVersion(STATEMENT),
    staged,
  });

  test("is the call's staged when the reviews agree", async () => {
    const answer = await mcp("kb_review_firm_edit", {
      dryRun: true,
      reviews: [entry(true)],
    });
    expect(answer.failed, answer.text).toBe(false);
    expect(answer.data.aliasesApplied).toEqual([
      "reviews[0].staged read as staged",
    ]);
  }, 600_000);

  test("is refused when the call or another review says otherwise", async () => {
    for (const input of [
      { dryRun: true, staged: false, reviews: [entry(true)] },
      { dryRun: true, reviews: [entry(true), entry(false)] },
    ]) {
      const answer = await mcp("kb_review_firm_edit", input);
      expect(answer.failed).toBe(true);
      expect(answer.text).toContain(
        "name the same field with different values",
      );
    }
  }, 600_000);
});

describe("a refused call's retry over MCP", () => {
  test("is not ready to send when it leaves a value out, and the text says which", async () => {
    const input = {
      type: "fact",
      id: "FACT-resent-note",
      properties: {
        title: "A note sent again",
        status: "active",
        fact_kind: "observation",
      },
      reason_code: "x",
    };
    const answer = await mcp("kb_upsert", input);
    expect(answer.failed).toBe(true);
    expect(answer.text).toContain('reason_code = "x"');
    expect(answer.text).not.toContain("retry");
    const [next] = answer.envelope.nextActions as Json[];
    expect(next?.reason).toStartWith("Not ready to send");
  }, 600_000);
});

describe("messages of a refusal", () => {
  test("holds without a contradiction gives the call that records one", async () => {
    const holds = {
      requirementId: "REQ-key-expiry",
      sourceFile: "src/keys.ts",
      symbol: "expireKey",
      verdict: "holds",
      note: "they say it holds",
    };
    const answer = await mcp("kb_review_firm_edit", { reviews: [holds] });
    expect(answer.failed).toBe(true);
    expect(answer.text).toContain("No open contradiction of REQ-key-expiry");
    expect(answer.text).toContain(STATEMENT);
    const call = /kb_review_firm_edit (\{"reviews".*?\}\]\})/.exec(answer.text);
    const first = JSON.parse(call?.[1] ?? "{}") as { reviews: Json[] };
    const contradicted = await mcp("kb_review_firm_edit", {
      reviews: [{ ...first.reviews[0], note: "it allows 91 days" }],
    });
    expect(contradicted.failed, contradicted.text).toBe(false);
    const confirmed = await mcp("kb_review_firm_edit", {
      reviews: [
        {
          ...holds,
          // The code is older than the record, so their answer is asked for.
          conflictQuestion: `Commit ${head()} set 90 days. Should the rule win?`,
          requestQuote: "yes, ninety days holds",
        },
      ],
    });
    expect(confirmed.failed, confirmed.text).toBe(false);
  }, 600_000);

  test("the call a holds refusal suggests stays a preview of the same tree", async () => {
    const answer = await mcp("kb_review_firm_edit", {
      dryRun: true,
      staged: true,
      reviews: [
        {
          requirementId: "REQ-key-expiry",
          sourceFile: "src/keys.ts",
          symbol: "expireKey",
          verdict: "holds",
          note: "they say it holds",
        },
      ],
    });
    const call = /kb_review_firm_edit (\{.*?\}\]\})/.exec(answer.text);
    expect(JSON.parse(call?.[1] ?? "{}")).toMatchObject({
      dryRun: true,
      staged: true,
    });
  }, 600_000);

  test("a build list is not taken for a documentation page", async () => {
    write("CMakeLists.txt", "add_executable(app main.c)\n");
    write("requirements.txt", "requests==2.0\n");
    for (const file of ["CMakeLists.txt", "requirements.txt"]) {
      const answer = await mcp("kb_record", {
        statement: "The build must produce one program.",
        why: "Release scripts expect it.",
        saidBy: "agent",
        dryRun: true,
        code: [{ file, symbol: "add_executable" }],
      });
      expect(answer.text).not.toContain("is a documentation page");
      expect(answer.text).toContain("plugin");
    }
  }, 600_000);

  test("a firm rule changed in place asks for new words, not the recorded ones", () => {
    const change = {
      type: "req",
      id: "REQ-key-expiry",
      properties: {
        semantic_text: "API keys must expire ten days after they are created.",
        origin: { kind: "human", ref: "keys expire after ninety days" },
      },
    };
    const answer = cli("upsert", change);
    expect(errorOf(answer)).toContain(
      "quote the person's new words agreeing to this change, not the words already recorded",
    );
  }, 600_000);

  test("kb_record with a page as code says how a rule about a page is recorded", async () => {
    const rule = {
      statement: "The retention page must state how long logs are kept.",
      why: "Auditors read it.",
      saidBy: "agent",
    };
    for (const code of [
      [{ file: "docs/policy.md", symbol: "Retention" }],
      [{ file: "docs/policy.md" }],
    ]) {
      const answer = await mcp("kb_record", { ...rule, code });
      expect(answer.failed).toBe(true);
      expect(answer.text).toContain("docs/policy.md is a documentation page");
      expect(answer.text).toContain('kb_upsert {"type":"req"');
    }
    // The call the message names is one Kibi takes.
    const recorded = await mcp("kb_upsert", {
      type: "req",
      id: "REQ-retention-page",
      properties: {
        title: rule.statement,
        status: "open",
        semantic_text: rule.statement,
      },
      why: rule.why,
    });
    expect(recorded.failed, recorded.text).toBe(false);
  }, 600_000);

  test("a review of a file where nothing implements the rule says none is due", async () => {
    const answer = await mcp("kb_review_firm_edit", {
      reviews: [
        {
          requirementId: "REQ-key-expiry",
          sourceFile: "src/other.ts",
          symbol: "unrelated",
          verdict: "keeps",
          note: "unrelated",
        },
      ],
    });
    expect(answer.failed).toBe(true);
    expect(answer.text).toContain("No symbol in src/other.ts implements");
    expect(answer.text).toContain("send no firm-edit review for this file");
  }, 600_000);
});

describe("an unknown field named after a secret", () => {
  // Built from parts so that no scanner reads this file as holding a password.
  const SECRET = ["Zq7Kd11e32100d2e7e2", "e341de50e6xP"].join("");
  const sent = (extra: Json) => ({
    type: "req",
    id: "REQ-secret-case",
    why: `DB_PASSWORD=${SECRET}`,
    properties: { title: "Keys", status: "open" },
    ...extra,
  });

  test.each([
    ["kb_upsert", "upsert", "a copy", sent({ [SECRET]: 1 })],
    ["kb_upsert", "upsert", "a glued copy", sent({ [`old${SECRET}value`]: 1 })],
    [
      "kb_upsert",
      "upsert",
      "a glued copy under document",
      sent({ document: { body: "x", [`old${SECRET}value`]: "y" } }),
    ],
    [
      "kb_upsert",
      "upsert",
      "a glued copy beside a retry that repeats one",
      {
        type: "fact",
        id: "FACT-secret-case",
        why: `DB_PASSWORD=${SECRET}`,
        properties: {
          title: `old${SECRET}value`,
          status: "active",
          subjectKey: "a.b",
        },
        [`old${SECRET}value`]: SECRET,
      },
    ],
    [
      "kb_record",
      "record",
      "a glued copy",
      {
        statement: "Keys expire.",
        why: `DB_PASSWORD=${SECRET}`,
        [`old${SECRET}value`]: 1,
      },
    ],
  ])(
    "%s (%s route) redacts %s in the refusal, as over MCP",
    async (tool, route, _, input) => {
      const spawned = cliRun(route, input);
      const overCli = JSON.parse(spawned.stdout) as Json;
      const overMcp = await mcp(tool, input);
      // Everything printed: the message, the retry and the error line.
      expect(spawned.stdout + spawned.stderr).not.toContain(SECRET);
      expect(overMcp.text + JSON.stringify(overMcp.envelope)).not.toContain(
        SECRET,
      );
      expect(errorOf(overCli)).toContain("<redacted>");
      // The CLI adds only where to read the input schema.
      expect(errorOf(overCli)).toBe(
        `${errorOf(overMcp.envelope)}. Run 'kibi ${route} --schema' to print the input fields and allowed values.`,
      );
    },
    600_000,
  );
});
