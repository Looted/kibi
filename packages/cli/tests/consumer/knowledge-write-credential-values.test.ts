// executable_for TEST-knowledge-write-credential-values
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { bootstrapPlanHash } from "../../src/operations/bootstrap/types.js";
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

  test("a public key line is written", () => {
    const line = [
      "ssh-ed25519 ",
      "AAAAC3NzaC1lZDI1NTE5AAAAIGb4Kx9",
      "Qm2Vt7Rc1Zp8Ls3Nd6Hw0Ye5Uj4Fa9Bo2",
      " ci@build",
    ].join("");
    const result = ws.json(["upsert"], {
      ...requirement("REQ-deploy-public", "The host must trust the job."),
      document: { body: `The job signs in with this key:\n\n${line}\n` },
    });

    expect(result.status).toBe("success");
    expect(written("REQ-deploy-public")).toBe(true);
  });

  test("a netrc line is refused", () => {
    const error = refused(
      ["upsert"],
      {
        ...requirement("REQ-deploy-netrc", "The job must read the registry."),
        document: {
          body: `machine registry.internal login ci password ${PASSWORD}\n`,
        },
      },
      PASSWORD,
    );

    expect(error.message).toContain("REQ-deploy-netrc: document.body");
    expect(written("REQ-deploy-netrc")).toBe(false);
  });

  test("the retry keeps the rest of the statement", () => {
    const run = ws.kibi(["record"], {
      input: {
        statement: `The job must call db_password=${PASSWORD} once a day.`,
        why: "Reason not stated",
        saidBy: "agent",
        code: [{ file: "src/admin.ts", symbol: "changePassword" }],
      },
    });

    expect(run.status).not.toBe(0);
    expect(run.stdout + run.stderr).not.toContain(PASSWORD);
    const output = JSON.parse(run.stdout) as Json;
    expect((output.error as Json).code).toBe("CREDENTIAL_VALUE_IN_KNOWLEDGE");
    const [retry] = output.nextActions as Json[];
    expect((retry?.input as Json).statement).toBe(
      "The job must call db_password=<redacted> once a day.",
    );
    expect((output.error as Json).message).toContain(
      "Write <redacted> in place of the value alone",
    );
  });

  test("the retry replaces every copy of the value", () => {
    const value = ["Xy7kQ2", "mWp9Lz"].join("");
    const run = ws.kibi(["record"], {
      input: {
        statement: `The job must set PGPASSWORD=${value}; the staging password ${value} rotates monthly.`,
        why: `The password ${value} is shared`,
        saidBy: "agent",
        code: [{ file: "src/admin.ts", symbol: "changePassword" }],
      },
    });

    expect(run.status).not.toBe(0);
    expect(run.stdout).not.toContain(value);
    expect(run.stderr).not.toContain(value);
    const output = JSON.parse(run.stdout) as Json;
    expect((output.error as Json).code).toBe("CREDENTIAL_VALUE_IN_KNOWLEDGE");
    const [retry] = output.nextActions as Json[];
    expect((retry?.input as Json).statement).toBe(
      "The job must set PGPASSWORD=<redacted>; the staging password <redacted> rotates monthly.",
    );

    const again = ws.kibi(["record"], { input: retry?.input as Json });

    expect(again.stdout + again.stderr).not.toContain(
      "CREDENTIAL_VALUE_IN_KNOWLEDGE",
    );
  });

  test("the retry replaces a copy of the value inside a longer word", () => {
    const value = ["Xy7kQ2", "mWp9Lz"].join("");
    const run = ws.kibi(["record"], {
      input: {
        statement: `The job must set PGPASSWORD=${value} on host old${value}value.`,
        why: "The job reads it at start",
        saidBy: "agent",
        code: [{ file: "src/admin.ts", symbol: "changePassword" }],
      },
    });

    expect(run.status).not.toBe(0);
    expect(run.stdout + run.stderr).not.toContain(value);
    const [retry] = (JSON.parse(run.stdout) as Json).nextActions as Json[];
    expect((retry?.input as Json).statement).toBe(
      "The job must set PGPASSWORD=<redacted> on host old<redacted>value.",
    );
  });

  test("the retry leaves no part of a password with an @ in it", () => {
    const value = ["P", "@ssw0rd", "Zq81"].join("");
    const run = ws.kibi(["record"], {
      input: {
        statement: `The job must connect to postgres://app:${value}@db.internal/app.`,
        why: "Reason not stated",
        saidBy: "agent",
        code: [{ file: "src/admin.ts", symbol: "changePassword" }],
      },
    });

    expect(run.status).not.toBe(0);
    expect(run.stdout + run.stderr).not.toContain("ssw0rd");
    const output = JSON.parse(run.stdout) as Json;
    expect((output.error as Json).code).toBe("CREDENTIAL_VALUE_IN_KNOWLEDGE");
    const [retry] = output.nextActions as Json[];
    expect((retry?.input as Json).statement).toBe(
      "The job must connect to postgres://app:<redacted>@db.internal/app.",
    );
  });

  test("a placeholder address and a named phrase are written", () => {
    const result = ws.json(["upsert"], {
      ...requirement("REQ-deploy-example", "The job must read its address."),
      document: {
        body: 'Set postgres://USER:PASSWORD@HOST:5432/DB and token = "Personal Access Token".\n',
      },
    });

    expect(result.status).toBe("success");
    expect(written("REQ-deploy-example")).toBe(true);
  });

  test("an address with a second @ behind a placeholder is written", () => {
    const result = ws.json(["upsert"], {
      ...requirement("REQ-deploy-mail", "The guide must show the login link."),
      document: {
        body: [
          "https://user:pass@host?redirect=mailto:a@b.com",
          "https://user:TOKEN@gitlab.com?x=me@corp.com",
          "postgres://user:secret@db?sslmode=require&user=me@x",
          "",
        ].join("\n"),
      },
    });

    expect(result.status).toBe("success");
    expect(written("REQ-deploy-mail")).toBe(true);
  }, 120_000);

  const retried = (statement: string, note: string): Json => {
    const run = ws.kibi(["record"], {
      input: {
        statement,
        why: note,
        saidBy: "agent",
        code: [{ file: "src/admin.ts", symbol: "changePassword" }],
      },
    });
    expect(run.status).not.toBe(0);
    const output = JSON.parse(run.stdout) as Json;
    expect((output.error as Json).code).toBe(CODE);
    return (output.nextActions as Json[])[0]?.input as Json;
  };

  test("the retry leaves no part of a password that reads as a host and query", () => {
    for (const [password, host] of [
      [["s3cr3t@h#f=", "Q9zLm2Kp"].join(""), "db.internal:5432/app"],
      [["Kd8@local?q=", "9xQ"].join(""), "db:5432/app"],
      [["@db?x=", "Zx9vQ2wE77k"].join(""), "db.internal:5432/app"],
    ] as const) {
      const input = retried(
        `The job must connect to postgres://app:${password}@${host}.`,
        "Reason not stated",
      );

      expect(input.statement).toBe(
        `The job must connect to postgres://app:<redacted>@${host}.`,
      );
    }
  }, 120_000);

  test("the retry keeps the mark that ends the value", () => {
    const input = retried(
      `The job must set PGPASSWORD=${PASSWORD}; then call login('${KEY}', 1).`,
      "Reason not stated",
    );

    expect(input.statement).toBe(
      "The job must set PGPASSWORD=<redacted>; then call login('<redacted>', 1).",
    );
  }, 120_000);

  test("the retry replaces a copy of a value that text was glued to", () => {
    for (const tail of ["…", "，然后", "&next=1"]) {
      const input = retried(
        `The job must use password=${PASSWORD}${tail}`,
        `Rotate ${PASSWORD} monthly.`,
      );

      expect(input.why).toBe("Rotate <redacted> monthly.");
    }
    expect(
      retried(
        `The job must use api_key=«${PASSWORD}»`,
        `Rotate ${PASSWORD} monthly.`,
      ).why,
    ).toBe("Rotate <redacted> monthly.");
  }, 120_000);

  test("a field name loses the whole of the word that holds a value", () => {
    for (const [name, value] of [
      [["token=!Yak3X1aG|{=L", "'g+g+X7w"].join(""), "g+g+X7w"],
      [["secret=Ab3dE5`gH7j", "K9mN1p"].join(""), "gH7jK9mN1p"],
    ] as const) {
      const run = ws.kibi(["upsert"], {
        input: {
          ...requirement("REQ-deploy-word", "The job must run."),
          [name]: true,
        },
      });

      expect(run.status).not.toBe(0);
      expect(run.stdout + run.stderr).not.toContain(value);
      expect((JSON.parse(run.stdout) as Json).error).toMatchObject({
        message: expect.stringContaining("=<redacted>"),
      });
    }
  }, 120_000);

  test("a table row is refused", () => {
    const error = refused(
      ["upsert"],
      {
        ...requirement("REQ-deploy-row", "The job must read the registry."),
        document: { body: `| password | ${PASSWORD} |\n` },
      },
      PASSWORD,
    );

    expect(error.message).toContain("REQ-deploy-row: document.body");
    expect(written("REQ-deploy-row")).toBe(false);
  });

  test("a field name that holds a value is not repeated", () => {
    const run = ws.kibi(["upsert"], {
      input: {
        ...requirement("REQ-deploy-name", "The job must run."),
        [`token=${PASSWORD}`]: true,
      },
    });

    expect(run.status).not.toBe(0);
    expect(run.stdout + run.stderr).not.toContain(PASSWORD);
    expect((JSON.parse(run.stdout) as Json).error).toMatchObject({
      message: expect.stringContaining("token=<redacted>"),
    });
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

  test("documented examples are written", () => {
    const result = ws.json(["upsert"], {
      ...requirement("REQ-deploy-docs", "The job must log each request."),
      document: {
        body: [
          "The job must log each request.",
          "",
          "A header reads SGVsbG8gV29ybGQhIFRoaXMgaXMgYSB0ZXN0IG9mIGJhc2U2NA== here.",
          "The page loads app-3fA9b2C1d8E7f6G5h4I3j2K1l0M9n8O7.js first.",
          `AWS documents ${["AKIA", "IOSFODNN7EXAMPLE"].join("")} as a sample.`,
          "Write api_key: abc123 (example) in the form.",
          "",
        ].join("\n"),
      },
    });

    expect(result.status).toBe("success");
    expect(written("REQ-deploy-docs")).toBe(true);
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

const bootstrapInput = (excerpt: string): Json => ({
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
        excerpt,
      },
    ],
  },
});

describe("planning from text that quotes a secret", () => {
  test("plan-bootstrap refuses the claim that quotes it", () => {
    const error = refused(
      ["plan-bootstrap"],
      bootstrapInput(`Logs are kept 7 days; the collector uses ${KEY}.`),
      KEY,
    );

    expect(error.message).toContain("bootstrapContext.intentClaims[0].excerpt");
  }, 120_000);

  test("compile-intent refuses it and stores no plan", () => {
    const plans = path.join(ws.root, ".kb", "recovery", "compile-plans");
    const before = existsSync(plans) ? readdirSync(plans) : [];

    const error = refused(
      ["compile-intent"],
      {
        mode: "create",
        intent: "The collector must keep logs for 7 days.",
        sourceExcerpt: `The collector uses ${KEY}.`,
        context: "Reason not stated",
      },
      KEY,
    );

    expect(error.message).toContain("sourceExcerpt");
    expect(existsSync(plans) ? readdirSync(plans) : []).toEqual(before);
  }, 120_000);

  test("supersede offers a retry with a placeholder", () => {
    const run = ws.kibi(["supersede"], {
      input: {
        from: "REQ-a",
        to: "REQ-b",
        statement: `The job runs with token=${PASSWORD}`,
        why: "Reason not stated",
        origin: { kind: "agent", ref: "a test" },
      },
    });

    expect(run.status).not.toBe(0);
    expect(run.stdout + run.stderr).not.toContain(PASSWORD);
    const [retry] = (JSON.parse(run.stdout) as Json).nextActions as Json[];
    expect(retry?.operation).toBe("kb_supersede");
    expect(JSON.stringify(retry)).toContain("<redacted>");
  }, 120_000);
});

describe("an issued key where an identifier goes", () => {
  test("an issued key in an id is refused without being repeated", () => {
    for (const id of [`FACT-${KEY}`, `REQ a ${KEY}`]) {
      const error = refused(
        ["upsert"],
        {
          type: "fact",
          id,
          properties: { title: "Collector", status: "active" },
        },
        KEY,
      );
      expect(error.message).toContain("<redacted>: id");
    }
  }, 120_000);

  test("an issued key as a relationship target is refused", () => {
    const error = refused(
      ["upsert"],
      {
        ...requirement("REQ-deploy-target", "The job must run."),
        relationships: [
          {
            type: "constrains",
            from: "REQ-deploy-target",
            to: `FACT-${KEY}`,
          },
        ],
      },
      KEY,
    );

    expect(error.message).toContain("relationships[0].to");
    expect(written("REQ-deploy-target")).toBe(false);
  }, 120_000);

  test("a failure that quotes a key does not repeat it", () => {
    const run = ws.kibi(["upsert"], {
      input: {
        ...requirement("REQ-deploy-extra", "The job must run."),
        [KEY]: true,
      },
    });

    expect(run.status).not.toBe(0);
    expect(run.stdout + run.stderr).not.toContain(KEY);
    expect((JSON.parse(run.stdout) as Json).error).toMatchObject({
      message: expect.stringContaining("<redacted>"),
    });
  }, 120_000);
});

describe("kibi apply-plan and a bootstrap claim that quotes a secret", () => {
  test("refuses the plan before its first write and its journal", () => {
    // A plan an earlier Kibi made, when planning still took such a claim.
    const made = (
      ws.json(["plan-bootstrap"], bootstrapInput("Logs are kept 7 days."))
        .data as Json
    ).plan as Json;
    expect(made.status).toBe("ready");
    const { planHash: _hash, ...body } = JSON.parse(
      JSON.stringify(made).replaceAll(
        "Logs are kept 7 days.",
        `Logs are kept 7 days; the collector uses ${KEY}.`,
      ),
    ) as Json;
    const plan: Json = { ...body, planHash: bootstrapPlanHash(body) };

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

  test("a token in a source address blocks the commit", () => {
    const token = ["ghp_", "ABCdef123456GHIjkl789012MNOpqr345678"].join("");
    ws.write(
      ".kb/facts/FACT-src.md",
      doc(
        `id: FACT-src\ntitle: Source\ntype: fact\nstatus: active\nfact_kind: observation\nsource: https://ci:${token}@github.com/o/r/blob/main/README.md`,
        "Read from the repository.\n",
      ),
    );
    ws.git("add", ".kb/facts/FACT-src.md");

    const run = stagedCheck();

    expect(run.status).toBe(1);
    expect(run.stdout + run.stderr).toContain("FACT-src: source");
    expect(run.stdout + run.stderr).not.toContain(token);
    ws.git("rm", "--cached", "-q", ".kb/facts/FACT-src.md");
  }, 120_000);

  test("a secret parameter in a source line blocks the commit", () => {
    ws.write(
      ".kb/facts/FACT-query.md",
      doc(
        `id: FACT-query\ntitle: Source\ntype: fact\nstatus: active\nfact_kind: observation\nsource: https://docs.internal/page?access_token=${PASSWORD}`,
        "Read from the wiki.\n",
      ),
    );
    ws.git("add", ".kb/facts/FACT-query.md");

    const run = stagedCheck();

    expect(run.status).toBe(1);
    expect(run.stdout + run.stderr).toContain("CREDENTIAL_VALUE_IN_KNOWLEDGE");
    expect(run.stdout + run.stderr).toContain("FACT-query: source");
    expect(run.stdout + run.stderr).not.toContain(PASSWORD);
    ws.git("rm", "--cached", "-q", ".kb/facts/FACT-query.md");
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

  test("a placeholder address with a second @ does not block", () => {
    ws.write(
      ".kb/facts/FACT-login-link.md",
      doc(
        "id: FACT-login-link\ntitle: Login link\ntype: fact\nstatus: active\nfact_kind: observation",
        "The link is https://user:pass@host?redirect=mailto:a@b.com in the guide.\n",
      ),
    );
    ws.git("add", ".kb/facts/FACT-login-link.md");

    const run = stagedCheck();

    expect(run.stdout + run.stderr).not.toContain(CODE);
    ws.git("rm", "--cached", "-q", ".kb/facts/FACT-login-link.md");
  }, 120_000);
});
