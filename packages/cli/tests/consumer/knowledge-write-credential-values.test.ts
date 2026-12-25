// executable_for TEST-knowledge-write-credential-values
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import path from "node:path";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
  doc,
} from "./workspace.js";

const CODE = "CREDENTIAL_VALUE_IN_KNOWLEDGE";
// Built from parts so that no scanner reads this file as holding a key.
const KEY = ["sk_live_", "4eC39HqLyjWZ", "pTzXq81LmA"].join("");
const PASSWORD = ["Zx9v", "Q2wE77"].join("");
const URL_WITH_PASSWORD = `postgres://ci:${PASSWORD}@db.internal/app`;
const PEM = [
  "-----BEGIN RSA PRIVATE KEY-----",
  ["MIIEowIBAAKCAQEA0Z3VS5JJcds3", "xfn/ygWyF8PbnGy0AHB7Mh"].join(""),
  "-----END RSA PRIVATE KEY-----",
].join("\n");

let ws: ConsumerWorkspace;
beforeAll(() => {
  ws = createConsumerWorkspace("kibi-knowledge-secrets-");
  ws.write("docs/notes.md", "# Notes\n");
  ws.git("add", ".");
  ws.git("commit", "-m", "Start");
  ws.sync();
}, 120_000);
afterAll(() => ws.cleanup());

/** Run one JSON route and require that the value never reaches its output. */
function refused(
  args: readonly string[],
  input: Json,
  value: string,
): { code: string; message: string; retryable: boolean } {
  const run = ws.kibi(args, { input });
  expect(run.status).not.toBe(0);
  expect(run.stdout).not.toContain(value);
  expect(run.stderr).not.toContain(value);
  const error = (JSON.parse(run.stdout) as Json).error as {
    code: string;
    message: string;
    retryable: boolean;
  };
  expect(error.code).toBe(CODE);
  expect(error.retryable).toBe(false);
  return error;
}

const requirement = (id: string, text: string): Json => ({
  type: "req",
  id,
  properties: { title: "Deploy job", status: "open", semantic_text: text },
});

const written = (id: string): boolean =>
  existsSync(path.join(ws.root, ".kb", "requirements", `${id}.md`));

describe("a knowledge write that holds a secret value", () => {
  test("kibi upsert refuses it, naming the field and not the value", () => {
    const error = refused(
      ["upsert"],
      requirement("REQ-deploy-key", `The deploy job must send ${KEY}.`),
      KEY,
    );

    expect(error.code).toBe("CREDENTIAL_VALUE_IN_KNOWLEDGE");
    expect(error.message).toContain("REQ-deploy-key: properties.semantic_text");
    expect(written("REQ-deploy-key")).toBe(false);
  });

  test("a body and a cited source are checked too", () => {
    const error = refused(
      ["upsert"],
      {
        ...requirement("REQ-deploy-url", "The job must use the database."),
        properties: {
          title: "Database",
          status: "open",
          origin: { kind: "agent", ref: URL_WITH_PASSWORD },
        },
        document: { body: PEM },
      },
      PASSWORD,
    );

    expect(error.message).toContain(
      "REQ-deploy-url: properties.origin.ref, document.body",
    );
    expect(written("REQ-deploy-url")).toBe(false);
  });

  test("a dry run says the payload is invalid and writes nothing", () => {
    const run = ws.kibi(["upsert"], {
      input: {
        ...requirement("REQ-deploy-dry", `db_password=${PASSWORD}`),
        dryRun: true,
      },
    });

    expect(run.stdout).not.toContain(PASSWORD);
    const data = (JSON.parse(run.stdout) as Json).data as Json;
    expect(data.valid).toBe(false);
    expect(data.errorCode).toBe(CODE);
  });

  test("a planned fact is refused with the whole batch", () => {
    const error = refused(
      ["upsert"],
      {
        ...requirement("REQ-deploy-batch", "The job must run."),
        plannedFacts: [
          {
            type: "fact",
            id: "FACT-deploy-token",
            properties: { title: `token: ${PASSWORD}`, status: "active" },
          },
        ],
      },
      PASSWORD,
    );

    expect(error.message).toContain("FACT-deploy-token");
    expect(written("REQ-deploy-batch")).toBe(false);
  });

  test("the diagnostic usage log keeps the refusal and not the value", () => {
    const run = ws.kibi(["upsert", "--diagnostic-mode"], {
      input: requirement("REQ-deploy-logged", `The job must send ${KEY}.`),
    });

    expect(run.status).not.toBe(0);
    const logged = ws.read(".kb/usage.log");
    expect(logged).toContain("REQ-deploy-logged");
    expect(logged).toContain(CODE);
    expect(logged).not.toContain(KEY);
  });

  test("kibi record refuses it", () => {
    const error = refused(
      ["record"],
      {
        statement: `The admin password must be changed. admin_password=${PASSWORD}`,
        why: "Reason not stated",
        saidBy: "agent",
        code: [{ file: "src/admin.ts", symbol: "changePassword" }],
      },
      PASSWORD,
    );

    expect(error.message).toContain("statement");
  });

  test("a refused call offers a retry with a placeholder for the value", () => {
    for (const [args, input] of [
      [["record"], { statement: `admin_password=${PASSWORD}` }],
      [
        ["upsert"],
        requirement("REQ-retry", `The job runs with token=${PASSWORD}`),
      ],
    ] as const) {
      const run = ws.kibi(args, { input });

      expect(run.status).not.toBe(0);
      expect(run.stdout + run.stderr).not.toContain(PASSWORD);
      const [retry] = (JSON.parse(run.stdout) as Json).nextActions as Json[];
      expect(JSON.stringify(retry)).toContain("<redacted>");
    }
  });

  test("approvals and firm-edit reviews refuse it", () => {
    ws.write(
      "approval.json",
      JSON.stringify({
        approvals: [
          {
            kind: "level",
            from: "test",
            to: "remember",
            approvedBy: "Owner",
            ref: `yes, token=${PASSWORD}`,
          },
        ],
      }),
    );
    const signed = ws.kibi(["signoff", "--approve", "approval.json"]);
    expect(signed.status).not.toBe(0);
    expect(signed.stdout + signed.stderr).toContain("approvals[0].ref");
    expect(signed.stdout + signed.stderr).not.toContain(PASSWORD);
    expect(existsSync(path.join(ws.root, ".kb", "decision-approvals"))).toBe(
      false,
    );

    const review = refused(
      ["review-firm-edit"],
      {
        reviews: [
          {
            requirementId: "REQ-deploy-key",
            sourceFile: "src/deploy.ts",
            symbol: "deploy",
            verdict: "holds",
            note: `Uses ${KEY}`,
          },
        ],
      },
      KEY,
    );
    expect(review.message).toContain("reviews[0].note");
  });

  test("words about secrets, digests and placeholders are written", () => {
    const result = ws.json(["upsert"], {
      ...requirement(
        "REQ-password-hashing",
        "Passwords must be hashed with argon2id before they are stored.",
      ),
      document: {
        body: "Passwords must be hashed with argon2id before they are stored.\n\nSet `api_token: <redacted>`; commit 3f786850e387550fdab836ed7e6dc881de23001b.\n",
      },
    });

    expect(result.status).toBe("success");
    expect(written("REQ-password-hashing")).toBe(true);
  });
});

describe("kibi apply-plan and a bootstrap claim that quotes a secret", () => {
  test("refuses the plan before its first write and its journal", () => {
    const plan = (
      ws.json(["plan-bootstrap"], {
        bootstrapContext: {
          projectSummary: "Report exports with explicit product constraints.",
          verificationAnchors: ["bun test"],
          knowledgeSources: [
            {
              id: "spec",
              title: "Product spec",
              kind: "specification",
              locator: "https://example.com/spec",
              authority: "authoritative",
              component: "editor",
            },
          ],
          intentClaims: [
            {
              statement: "Logs must be retained for 7 days.",
              sourceId: "spec",
              reference: "claim:1",
              excerpt: `Logs are kept 7 days; the collector uses ${KEY}.`,
            },
          ],
        },
      }).data as Json
    ).plan as Json;
    expect(plan.status).toBe("ready");

    const error = refused(
      ["apply-plan"],
      { plan, approvedPlanHash: plan.planHash },
      KEY,
    );

    expect(error.message).toContain("declaredContext.intentClaims[0].excerpt");
    const journal = `bootstrap-${String(plan.planHash).slice(0, 16)}.json`;
    expect(existsSync(path.join(ws.root, ".kb", "recovery", journal))).toBe(
      false,
    );
    expect(
      (ws.json(["query"], { type: "req" }).data as Json).entities,
    ).not.toContainEqual(expect.objectContaining({ text_ref: "spec:claim:1" }));
  }, 120_000);
});

describe("kibi check --staged and a knowledge file edited by hand", () => {
  const stagedCheck = () => ws.kibi(["check", "--staged"]);

  test("blocks the commit, naming the file, record and field", () => {
    ws.write(
      ".kb/facts/FACT-hand-edit.md",
      doc(
        `id: FACT-hand-edit\ntitle: Collector ${KEY}\ntype: fact\nstatus: active\nfact_kind: observation`,
        `The collector's key:\n\n${PEM}\n`,
      ),
    );
    ws.git("add", ".kb/facts/FACT-hand-edit.md");

    const run = stagedCheck();

    expect(run.status).toBe(1);
    const output = run.stdout + run.stderr;
    expect(output).toContain("CREDENTIAL_VALUE_IN_KNOWLEDGE");
    expect(output).toContain(".kb/facts/FACT-hand-edit.md");
    expect(output).toContain("FACT-hand-edit: title, body");
    expect(output).not.toContain(KEY);
    expect(output).not.toContain("MIIEowIBAAKCAQEA0Z3VS5JJcds3");
  }, 120_000);

  test("passes once the value is taken out", () => {
    ws.write(
      ".kb/facts/FACT-hand-edit.md",
      doc(
        "id: FACT-hand-edit\ntitle: Collector key is <redacted>\ntype: fact\nstatus: active\nfact_kind: observation",
        "The collector's key is kept in the secret store, not in the knowledge base.\n",
      ),
    );
    ws.git("add", ".kb/facts/FACT-hand-edit.md");

    const run = stagedCheck();

    expect(run.stdout + run.stderr).not.toContain(CODE);
  }, 120_000);
});
