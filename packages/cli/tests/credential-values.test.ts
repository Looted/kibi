// executable_for TEST-knowledge-write-credential-values
import { describe, expect, spyOn, test } from "bun:test";
import { KbRejection, publicRejectionCode } from "../src/cli-errors.js";
import {
  CREDENTIAL_VALUE_CODE,
  assertNoCredentialValue,
  credentialValueFields,
  credentialValueRefusal,
  holdsCredentialValue,
  isPlainValue,
  isStrongSecret,
  redactCredentialValues,
  shannonEntropy,
  stagedCredentialViolations,
} from "../src/credential-values.js";
import { looksLikeCredentialText } from "../src/operations/bootstrap/credential-screen.js";
import {
  RETRY_MAX_CHARS,
  RETRY_REASON,
  assertCallHoldsNoSecret,
  retryAction,
} from "../src/public/operations/input-recovery.js";

// Every value is built from parts so that no scanner reads this file as
// holding a key.
const j = (...parts: string[]) => parts.join("");
const BODY = "Ab3dE5gH7jK9mN1pQ3rS5tU7vW9xY1zA";
const KEY = j("sk_", "live_", "4eC39HqLyjWZ");
const PASSWORD = j("Zx9v", "Q2wE77");
// Forty letters and digits in both cases with digits scattered.
const RANDOM = j("q7Lm2Xc9Vt4Rb8Kp1Zs", "Hn5Jd3Wf6Gy0Ta2Ue7Qo4");

describe("values that are secret by their shape", () => {
  test.each([
    ["a live secret key", KEY],
    ["a test secret key", j("sk_", "test_", BODY.slice(0, 8))],
    ["a restricted key", j("rk_", "live_", BODY.slice(0, 8))],
    ["a webhook signing secret", j("whsec_", BODY.slice(0, 16))],
    ["a model provider key", j("sk-", "ant-", BODY.slice(0, 20))],
    ["a project key", j("sk-", "proj-", BODY.slice(0, 20))],
    ["an access key id", j("AKIA", "IOSFODNN7REALKEY")],
    ["a temporary key id", j("ASIA", "IOSFODNN7REALKEY")],
    ["a personal token", j("ghp_", BODY.slice(0, 16))],
    ["an app token", j("ghs_", BODY.slice(0, 16))],
    ["a fine-grained token", j("github_", "pat_", BODY.slice(0, 20))],
    ["a chat token", j("xoxb-", "1234567890")],
    ["a map key", j("AIza", BODY.slice(0, 30))],
    ["a forge token", j("glpat-", BODY.slice(0, 20))],
    ["a registry token", j("npm_", BODY.slice(0, 30))],
    ["a signed web token", j("eyJhbGciOiJ9", ".eyJzdWIiOiI", ".c2lnbmF0dXJl")],
    [
      "a webhook address",
      j("https://hooks.slack", ".com/services/T000/B000/XXXXYYYYZZ"),
    ],
  ])("%s", (_name, value) => {
    expect(holdsCredentialValue(`The job sends ${value} on each call.`)).toBe(
      true,
    );
  });

  test.each([
    j("postgres://ci:", PASSWORD, "@db.internal/app"),
    j("redis://:", PASSWORD, "@cache:6379"),
    j("amqp://guest:", "guest", "@broker/vhost"),
  ])("a password in a URL: %s", (value) => {
    expect(holdsCredentialValue(value)).toBe(true);
  });

  const header = j("-----BEGIN ", "PRIVATE KEY-----");
  const encoded = j("MIIEvQIBADANBgkqhkiG9w0BAQ", "EFAASCBKcwggSj");
  test.each([
    ["a block", `${header}\n${encoded}\n`],
    ["a named block", j("-----BEGIN OPENSSH ", "PRIVATE KEY-----\n", encoded)],
    [
      "a PGP block",
      j("-----BEGIN PGP ", "PRIVATE KEY BLOCK-----\n\n", encoded),
    ],
    [
      "an encrypted block",
      `${header}\nProc-Type: 4,ENCRYPTED\nDEK-Info: AES\n\n${encoded}`,
    ],
    ["an escaped block", `${header}\\n${encoded}`],
    ["a quoted block", `> ${header}\n> ${encoded}`],
  ])("a private key: %s", (_name, value) => {
    expect(holdsCredentialValue(value)).toBe(true);
  });

  test.each([
    `password=${PASSWORD}`,
    `password: ${PASSWORD}`,
    `"password": "${PASSWORD}"`,
    `**Password:** ${PASSWORD}`,
    `passwd := ${PASSWORD}.`,
    `pwd => '${PASSWORD}'`,
    `DB_PASS=${PASSWORD}`,
    `smtpPass: ${PASSWORD}`,
    `PGPASSWORD=${PASSWORD}`,
    `client_secret = ${PASSWORD}`,
    `GH_TOKEN=${PASSWORD}`,
    `api_key: ${PASSWORD}`,
    `apiKey: ${PASSWORD}`,
    `AWS_SECRET_ACCESS_KEY=${j("wJalrXUtnFEMI/K7MDENG/", "bPxRfiCY9")}`,
    `AWS_ACCESS_KEY_ID=${j("Q1w2E3", "r4T5y6")}`,
    `secret_prod=${PASSWORD}`,
    `token_v2: ${PASSWORD}`,
    `Authorization: Bearer ${PASSWORD}`,
    `_auth=${PASSWORD}`,
    `session token: ${j("9f8a7b6c", "5d4e3f2a1b0c")}`,
    `api_key: ${j("xyz123xyz456", "==")}`,
    `mode=fast token=${PASSWORD}`,
    `--password=${PASSWORD}`,
    `run it with --db-password=${PASSWORD} set`,
    `kibi login --token=${j("a9F3kLm2", "Qx7Z")}`,
    `-password=${PASSWORD}`,
    `curl -u admin:${PASSWORD} https://host/api`,
    `curl --user "admin:${PASSWORD}" https://host`,
    `curl --user=admin:${PASSWORD} https://host`,
    `curl -u  'admin:${PASSWORD}' https://host`,
    `password: ${PASSWORD} (rotate monthly)`,
    `password: ${PASSWORD} for example`,
    `token: ${PASSWORD} (exampled)`,
    `api_key: ${j("wJalrXUtnFEMI/K7MDENG/", "bPxRfiCY9EXAMPLEKEY2")}`,
  ])("a strong value given to a secret's name: %s", (value) => {
    expect(holdsCredentialValue(value)).toBe(true);
  });

  const base64 = (text: string) => Buffer.from(text).toString("base64");
  test.each([
    ["given to a secret's name", `password: ${base64("hello world, hello!")}`],
    ["of a key", `Send ${base64(j("key ", KEY, " for the job"))} along.`],
    ["that spells no text", `Send ${RANDOM}${RANDOM.slice(0, 8)} along.`],
    ["in a file name of another kind", `Read key-${RANDOM}.pem first.`],
    ["that is a whole file name", `Read ${RANDOM}.js first.`],
    ["before a longer extension", `Read key-${RANDOM}.jsx1 first.`],
  ])("a long run %s", (_name, value) => {
    expect(holdsCredentialValue(value)).toBe(true);
  });

  test.each([
    ["a flag with one dash", `run it with -password=${PASSWORD} set`],
    ["a marker further on", `password: ${PASSWORD} and later (example)`],
    [
      "a key that only contains an example's",
      j("ghp_", "abcAKIA", "IOSFODNN7EXAMPLE"),
    ],
    ["an access key id with EXAMPLE inside", j("AKIA", "IOSFODEXAMPLE123")],
  ])("%s is still a secret", (_name, value) => {
    expect(holdsCredentialValue(value)).toBe(true);
  });

  test.each(["valid", "hashing", "identity", "snapshotter"])(
    "reads %s as prose",
    (key) => {
      expect(credentialValueFields({ [key]: `token=${PASSWORD}` })).toEqual([
        { entityId: undefined, field: key },
      ]);
    },
  );

  test("a long random token", () => {
    expect(holdsCredentialValue(`The job presents ${RANDOM} each time.`)).toBe(
      true,
    );
  });
});

describe("text that holds no secret value", () => {
  test.each([
    "Passwords must be hashed with argon2id.",
    "The API token must be rotated every 30 days.",
    "password: argon2id",
    "secret: SHA-256",
    "password: must be set at first boot",
    "token: <redacted>",
    "password=[redacted-value1]",
    "password: $DB_PASSWORD1",
    "password: ${VAULT_PASSWORD_2}",
    "password: {{ vault.password2 }}",
    "password: %PASSWORD1%",
    "password: ********",
    "token: getToken2(user)",
    "token: tokens[0]a1",
    "secret: ./secrets/db1",
    "secret: ~/secrets/db1",
    "token: https://issuer.example.com/v2",
    "secret: config/v2/secrets.yaml",
    "token: process.env.TOKEN_2",
    "password: my-password-12",
    "token: SESSION_TOKEN_V2",
    "token: REQ-auth-token-v2",
    "token: CLAIM-AA7BD2F2F6FB3116",
    "secret: redacted",
    "token: xxxx-xxxx",
    "api_key: sha256:9f86d081884c7d65",
    "password: abc12",
    "password: 12345678",
    "password: onlyletters",
    "token: 2026-12-24",
    "token: v2.1.0",
    "secret: EnableAudit2",
    "token_count: abc123def",
    "password_hash: abc123def456",
    "cache_key: abc123def456",
    "bypass: abc123def456",
    "the client_secretary: abc123def456",
  ])("%s", (value) => {
    expect(holdsCredentialValue(value)).toBe(false);
  });

  test.each([
    ["a commit", "3f786850e387550fdab836ed7e6dc881de23001b"],
    [
      "a sha256 digest",
      "8ebb489575b5c050dc1a26b37677bf8b11e2f46e5e1410881cbba35d2b4e7e81",
    ],
    ["a mixed-case digest", j("3F786850e387550fdab836ed7E6dc881", "de23001b")],
    ["a uuid", "550e8400-e29b-41d4-a716-446655440000"],
    ["a version", "kibi@2026.12.3-beta.1"],
    ["a claim key", "CLAIM-AA7BD2F2F6FB3116"],
    ["a relationship id", "rel-7c3ea55460d5"],
    ["a receipt id", "PR-a6f331a0005ee217ae33d707"],
    ["a generation", "generation-20261224-142233:41"],
    [
      "a package integrity",
      "sha512-z4PhNX7vuL3xVChQ1m2AB9Yg5AULVxXcg/SpIdNs6c5H0NE8XYXysP+DGNKHfuwvY7kxvUdBeoGlODJ6+SfaPg==",
    ],
    [
      "a document address",
      `https://docs.example.com/document/d/${RANDOM}/edit`,
    ],
    ["a long name", "extractSymbolsFromTreeSitterProviderForEveryLanguageV2"],
    ["a short random run", RANDOM.slice(0, 31)],
    ["a lower-case run", RANDOM.toLowerCase()],
    ["an upper-case run", RANDOM.toUpperCase()],
    ["digits in two places", "aaBBccDDeeFFggHHiiJJkk12llMMnnOOpp34qqRRss"],
    ["a repetitive run", "Aa1Aa1Aa1Aa1Aa1Aa1Aa1Aa1Aa1Aa1Aa1Aa1"],
    ["a placeholder URL password", "postgres://user:<password>@localhost/db"],
    ["a variable URL password", "postgres://user:${PASS}@localhost/db"],
    ["an elided URL password", "https://user:…@host/path"],
    ["a word URL password", "postgres://user:password@localhost/db"],
    ["a masked URL password", "postgres://user:xxxx@localhost/db"],
    ["a user without a password", "ssh://git@github.com:22/owner/repo"],
    ["a port", "http://localhost:8080/a@b"],
    [
      "a key header alone",
      j("Files start with -----BEGIN ", "PRIVATE KEY-----"),
    ],
    ["a publishable key", j("pk_", "live_", "4eC39HqLyjWZ")],
    ["a key prefix in a word", j("task_", "live_", "4eC39HqLyjWZ")],
    ["a longer access key id", j("AKIA", "IOSFODNN7EXAMPLEXX")],
    ["the documented access key id", j("AKIA", "IOSFODNN7EXAMPLE")],
    ["a documented temporary key id", j("ASIA", "IOSFODNN7EXAMPLE")],
    [
      "the documented secret key",
      `aws_secret_access_key=${j("wJalrXUtnFEMI/K7MDENG/", "bPxRfiCYEXAMPLEKEY")}`,
    ],
    [
      "a documented key given to a name",
      `token: ${j("AKIA", "IOSFODNN7EXAMPLE")}`,
    ],
    ["a value marked as an example", "api_key: abc123 (example)"],
    ["a quoted marked value", '"api_key": "abc123" (an example value)'],
    ["a marked sample", `token: ${PASSWORD} (sample)`],
    ["a marked dummy key", `token: ${PASSWORD}(Dummy key)`],
    ["a marked account", `curl -u admin:${PASSWORD} (example)`],
    ["a marker against a quoted value", `token: "${PASSWORD}"(example)`],
    ["a marker after two spaces", `token: ${PASSWORD}  (a sample)`],
    [
      "unpadded base64 of ordinary text",
      "QnVpbGQgNDIgcmFuIE9LISBCdWlsZCA0MiByYW4gT0sh",
    ],
    ["a hashed web font", `fonts/${RANDOM}.woff`],
    ["a hashed photo", `img/${RANDOM}.jpg`],
    [
      "base64 of ordinary text",
      "SGVsbG8gV29ybGQhIFRoaXMgaXMgYSB0ZXN0IG9mIGJhc2U2NA==",
    ],
    [
      "wrapped base64 of ordinary text",
      Buffer.from(
        "A header says?\n\tAnd ~more~ text follows it, in 2 lines.",
      ).toString("base64"),
    ],
    ["a hashed asset path", "dist/app-3fA9b2C1d8E7f6G5h4I3j2K1l0M9n8O7.js"],
    ["a hashed chunk", `assets/index.${RANDOM}.min.css`],
    ["a hashed file under a folder", `assets/${RANDOM}.woff2`],
    ["a hashed map on Windows", `assets\\${RANDOM}.js.map`],
    ["a numeric account", "docker run -u 1000:1000 alpine"],
    ["a role account", "chown -u root:root file"],
    ["a variable account password", "curl -u admin:$PASSWORD https://host"],
    ["a placeholder flag", "login --password=<password> --token=$TOKEN"],
    ["a push refspec", "git push -u origin feature:release2024x"],
    ["an option inside a word", `mysql-u admin:${PASSWORD}`],
  ])("%s", (_name, value) => {
    expect(holdsCredentialValue(`Recorded as ${value} here.`)).toBe(false);
  });
});

describe("credentialValueFields", () => {
  test("names every field by entity and path, and never the value", () => {
    const fields = credentialValueFields({
      id: "REQ-a",
      properties: {
        title: KEY,
        semantic_inventory: [{ claim_text: "fine" }, { claim_text: KEY }],
      },
      document: { body: KEY },
      plannedFacts: [{ id: "FACT-b", properties: { title: KEY } }],
    });

    expect(fields).toEqual([
      { entityId: "REQ-a", field: "properties.title" },
      {
        entityId: "REQ-a",
        field: "properties.semantic_inventory[1].claim_text",
      },
      { entityId: "REQ-a", field: "document.body" },
      { entityId: "FACT-b", field: "plannedFacts[0].properties.title" },
    ]);
    expect(credentialValueRefusal(fields).message).toContain(
      "written in REQ-a: properties.title, properties.semantic_inventory[1].claim_text, document.body; FACT-b: plannedFacts[0].properties.title.",
    );
  });

  test.each([
    "id",
    "type",
    "from",
    "to",
    "path",
    "source",
    "sourceFile",
    "links",
    "logic_claims",
    "claim_key",
    "symbol",
    "testId",
    "requirementId",
    "contentHash",
    "sourceHashes",
    "fingerprint",
    "artifact_digest",
    "snapshotId",
  ])("reads %s for issued shapes only", (key) => {
    for (const value of [KEY, `https://ci:${PASSWORD}@host/x`]) {
      expect(credentialValueFields({ [key]: value })).toEqual([
        { entityId: key === "id" ? "<redacted>" : undefined, field: key },
      ]);
    }
    for (const value of [
      "8ebb489575b5c050dc1a26b37677bf8b11e2f46e5e1410881cbba35d2b4e7e81",
      RANDOM,
      `token=${PASSWORD}`,
    ]) {
      expect(credentialValueFields({ [key]: value })).toEqual([]);
    }
  });

  test("reads what hangs under an identifier the same way", () => {
    expect(
      credentialValueFields({
        relationships: [{ type: "relates_to", to: `FACT-${"x"}`, from: "a" }],
        links: [{ target: RANDOM }, `FACT ${KEY}`],
        title: `token=${PASSWORD}`,
      }),
    ).toEqual([
      { entityId: undefined, field: "links[1]" },
      { entityId: undefined, field: "title" },
    ]);
  });

  test("redacts an id or a property name that is itself a value", () => {
    expect(credentialValueFields({ id: KEY, title: KEY })).toEqual([
      { entityId: "<redacted>", field: "id" },
      { entityId: "<redacted>", field: "title" },
    ]);
    expect(credentialValueFields({ extra: { [KEY]: "x" } })).toEqual([
      { entityId: undefined, field: "extra.<redacted>" },
    ]);
  });

  test("reads a bare string and survives a structure that loops", () => {
    expect(credentialValueFields(KEY)).toEqual([
      { entityId: undefined, field: "" },
    ]);
    expect(
      credentialValueRefusal([{ entityId: undefined, field: "" }]).message,
    ).toContain("written in the call: text.");
    const loop: Record<string, unknown> = { count: 2, gone: null };
    loop.self = loop;
    expect(credentialValueFields(loop)).toEqual([]);
  });
});

describe("the refusal", () => {
  test("is a public rejection with a stable code", () => {
    const refusal = credentialValueRefusal([
      { entityId: "REQ-a", field: "properties.title" },
    ]);

    expect(refusal).toBeInstanceOf(KbRejection);
    expect(publicRejectionCode(refusal)).toBe(CREDENTIAL_VALUE_CODE);
    expect(CREDENTIAL_VALUE_CODE).toBe("CREDENTIAL_VALUE_IN_KNOWLEDGE");
    expect(refusal.issues).toEqual([{ rule: "credential_value" }]);
    expect(refusal.message).toBe(
      "Knowledge write refused (CREDENTIAL_VALUE_IN_KNOWLEDGE): a secret value is written in REQ-a: properties.title. Write <redacted> in place of the value alone, keeping the rest of the field, and keep the real value outside the knowledge base, then send the write again. Nothing was written.",
    );
  });

  test("is thrown with the id the write carries apart from its text", () => {
    expect(() => assertNoCredentialValue({ title: "fine" })).not.toThrow();
    expect(() => assertNoCredentialValue({ title: KEY }, "REQ-c")).toThrow(
      "REQ-c: title",
    );
    expect(() =>
      assertNoCredentialValue({ id: "REQ-d", title: KEY }, "REQ-c"),
    ).toThrow("REQ-d: title");
  });
});

describe("redactCredentialValues within text", () => {
  test("replaces each issued shape and leaves the rest of the text", () => {
    const pem = `${j("-----BEGIN ", "PRIVATE KEY-----")}\n${BODY}\nMIIE+/=\n`;
    expect(
      redactCredentialValues(
        `'${KEY}' and ${KEY} at https://ci:${PASSWORD}@host/x\n${pem}`,
        "<redacted>",
        "text",
      ),
    ).toBe(
      "'<redacted>' and <redacted> at https://ci:<redacted>@host/x\n<redacted>\n",
    );
    const example = `${j("AKIA", "IOSFODNN7EXAMPLE")} token=${PASSWORD}`;
    expect(redactCredentialValues(example, "<redacted>", "text")).toBe(
      `${j("AKIA", "IOSFODNN7EXAMPLE")} token=<redacted>`,
    );
  });

  test("replaces a value that a name taken from input holds", () => {
    const value = j("Zx9vQ2", "wE77kLm");
    expect(
      redactCredentialValues(
        `data must NOT have additional properties: token=${value}`,
        "<redacted>",
        "text",
      ),
    ).toBe("data must NOT have additional properties: token=<redacted>");
  });
});

test("an escaped private key block is replaced to its end", () => {
  const block = [j("-----BEGIN ", "PRIVATE KEY-----"), BODY, "QUJD+/="].join(
    "\\r\\n",
  );
  expect(redactCredentialValues(`key: '${block}'`, "<redacted>", "text")).toBe(
    "key: '<redacted>'",
  );
});

describe("redactCredentialValues", () => {
  test("replaces every string that holds a value and keeps the rest", () => {
    expect(
      redactCredentialValues({
        source: KEY,
        rows: [KEY, "fine", 3, null],
        [KEY]: true,
      }),
    ).toEqual({
      source: "[REDACTED]",
      rows: ["[REDACTED]", "fine", 3, null],
      "<redacted>": true,
    });
  });
});

describe("stagedCredentialViolations", () => {
  const staged = (path: string, content: string, status = "A") =>
    stagedCredentialViolations([{ path, status, content }]);

  test("reads a document's front matter and body", () => {
    expect(
      staged(
        ".kb/facts/a.md",
        `---\r\nid: FACT-a\r\ntitle: ${KEY}\r\n---\r\n${KEY}\r\n`,
      ),
    ).toEqual([
      {
        rule: CREDENTIAL_VALUE_CODE,
        message:
          "CREDENTIAL_VALUE_IN_KNOWLEDGE: .kb/facts/a.md: a secret value is written in FACT-a: title, body. Write <redacted> in place of the value alone, keeping the rest of the field, and keep the real value outside the knowledge base, then stage the file again.",
      },
    ]);
  });

  test.each([
    [".kb/symbols.yaml", `symbols:\n  - id: SYM-a\n    title: ${KEY}\n`],
    [".kb/relationships/a.yml", `relationships:\n  - note: ${KEY}\n`],
    [".kb/sibling-reviews/a/b.json", JSON.stringify({ reason: KEY })],
    [".kb/notes.txt", KEY],
    [".kb/facts/no-front-matter.md", KEY],
    [".kb/facts/broken.md", `---\n: [\n---\n${KEY}`],
    [".kb/symbols.yaml", `: [\n${KEY}`],
    ["packages/app/.kb/facts/a.md", KEY],
  ])("reads %s", (file, content) => {
    expect(staged(file, content)).toHaveLength(1);
  });

  test("a symbol's own id names the finding, a code path does not count", () => {
    expect(
      staged(
        ".kb/symbols.yaml",
        `symbols:\n  - id: SYM-a\n    sourceFile: ${RANDOM}\n    title: ${KEY}\n`,
      )[0]?.message,
    ).toContain("SYM-a: symbols[0].title.");
  });

  test("reads a file's path for issued shapes without repeating it", () => {
    const path = `.kb/facts/FACT-${KEY}.md`;
    const clean = [{ rule: CREDENTIAL_VALUE_CODE, message: expect.anything() }];
    expect(staged(path, "Nothing secret.")).toEqual(clean);
    const [violation] = stagedCredentialViolations([{ path, status: "A" }]);
    expect(violation?.message).toStartWith(
      `${CREDENTIAL_VALUE_CODE}: .kb/facts/FACT-<redacted>.md: a secret value is written in the call: the file's path. `,
    );
    expect(staged(path, "Nothing secret.", "D")).toEqual([]);
    expect(staged(`.kb/facts/FACT-${RANDOM}.md`, "Nothing.")).toEqual([]);
  });

  test("leaves deletions, unreadable files and code outside .kb alone", () => {
    expect(staged(".kb/facts/a.md", KEY, "D")).toEqual([]);
    expect(
      stagedCredentialViolations([{ path: ".kb/facts/a.md", status: "A" }]),
    ).toEqual([]);
    expect(staged("src/a.ts", KEY)).toEqual([]);
    expect(staged("docs/.kbx/a.md", KEY)).toEqual([]);
    expect(staged(".kb/facts/a.md", "Nothing secret.")).toEqual([]);
  });
});

describe("the helpers the bootstrap screen shares", () => {
  test("tell a strong secret from a plain value", () => {
    expect(isStrongSecret(PASSWORD)).toBe(true);
    expect(isStrongSecret("ab1cd")).toBe(false);
    expect(isStrongSecret("abcdefg")).toBe(false);
    expect(isStrongSecret("1234567")).toBe(false);
    expect(isStrongSecret("eu-west-1")).toBe(false);
    expect(isPlainValue("python3")).toBe(true);
    expect(isPlainValue("500ms")).toBe(true);
    expect(isPlainValue(PASSWORD)).toBe(false);
    expect(shannonEntropy("aaaa")).toBe(0);
    expect(shannonEntropy("abab")).toBe(1);
  });

  test("a line holding a value the writes refuse never enters a plan", () => {
    expect(
      looksLikeCredentialText(`The mirror uses ${j("glpat-", BODY)}.`),
    ).toBe(true);
  });
});

describe("the retry of a call that holds a secret value", () => {
  test("carries a named placeholder where the value was", () => {
    expect(
      retryAction("kb_record", { statement: KEY, tags: ["a", KEY] }, "why"),
    ).toEqual({
      operation: "kb_record",
      input: { statement: "<redacted>", tags: ["a", "<redacted>"] },
      reason: "why",
    });
    expect(redactCredentialValues([KEY], "gone")).toEqual(["gone"]);
  });

  test("is measured after the value is out of it", () => {
    const long = `token=${PASSWORD}${"y".repeat(RETRY_MAX_CHARS)}`;
    expect(retryAction("kb_record", { statement: long }, "why")).toBeDefined();
  });

  test("goes with the refusal of the call, and a clean call passes", () => {
    expect(() =>
      assertCallHoldsNoSecret("kb_record", { statement: "Rotate the key." }),
    ).not.toThrow();

    let thrown: unknown;
    try {
      assertCallHoldsNoSecret(
        "kb_review_firm_edit",
        { dryRun: true, reviews: [{ note: KEY }] },
        { reviews: [{ note: KEY }] },
      );
    } catch (error) {
      thrown = error;
    }
    expect((thrown as KbRejection).retry).toEqual({
      operation: "kb_review_firm_edit",
      input: { dryRun: true, reviews: [{ note: "<redacted>" }] },
      reason: RETRY_REASON,
    });

    // Only the part named is judged.
    expect(() =>
      assertCallHoldsNoSecret("kb_record", { statement: KEY }, {}),
    ).not.toThrow();
  });
});

// Each pair below holds a pattern to its edges: what it takes, and the nearest
// text it must leave alone.
const found = (text: string) => holdsCredentialValue(text);

describe("the edges of the issued key formats", () => {
  // Letters, digits and, where the format allows them, "-" and "_".
  const plain = (length: number) => "Ab3dE5gH7j".repeat(10).slice(0, length);
  const mixed = (length: number) => "a-_3Z".repeat(20).slice(0, length);
  test.each([
    [j("sk_", "live_"), 8, plain],
    [j("whsec", "_"), 16, plain],
    [j("sk-", "ant-"), 20, mixed],
    [j("gh", "p_"), 16, plain],
    [j("github_", "pat_"), 20, (n: number) => "a_3Z".repeat(9).slice(0, n)],
    [j("xox", "b-"), 10, (n: number) => "1-aZ".repeat(9).slice(0, n)],
    [j("AI", "za"), 30, mixed],
    [j("gl", "pat-"), 20, mixed],
    [j("np", "m_"), 30, plain],
    [
      j("https://hooks.slack", ".com/services/"),
      20,
      (n: number) => "T00/B_0/".repeat(5).slice(0, n),
    ],
  ] as const)(
    "%s takes its length and nothing shorter",
    (prefix, least, body) => {
      expect(found(`${prefix}${body(least)}`)).toBe(true);
      expect(found(`${prefix}${body(least - 1)}`)).toBe(false);
    },
  );

  test("an access key id is exactly sixteen characters after its prefix", () => {
    const id = j("AKIA", "IOSFODNN7REALKEY");
    expect(found(`${id} is in use`)).toBe(true);
    expect(found(id.slice(0, -1))).toBe(false);
    expect(found(`${id}Q`)).toBe(false);
  });

  test("a signed web token needs all three parts at length", () => {
    const token = (a: number, b: number, c: number) =>
      j("ey", "J", mixed(a), ".ey", "J", mixed(b), ".", mixed(c));
    expect(found(token(8, 8, 8))).toBe(true);
    expect(found(token(7, 8, 8))).toBe(false);
    expect(found(token(8, 7, 8))).toBe(false);
    expect(found(token(8, 8, 7))).toBe(false);
  });

  test("a prefix inside a longer word is not a key", () => {
    expect(found(`task_${KEY}`)).toBe(false);
    expect(found(`x${KEY}`)).toBe(false);
  });
});

describe("the edges of an assignment to a secret's name", () => {
  const V = PASSWORD;
  test.each([
    `password:${V}`,
    `password\t=\t${V}`,
    `password => ${V}`,
    `password:="${V}"`,
    `password\` : \`${V}`,
    `password**: **${V}`,
    `authorization: Basic\t${V}`,
    `authorization: Bearer  ${V}`,
    `my.db-password=${V}`,
    `_token=${V}`,
    `passwords: ${V}`,
    `passphrase=${V}`,
    `passcode=${V}`,
    `apikey=${V}`,
    `api.key=${V}`,
    `api-key=${V}`,
    `private_key=${V}`,
    `private.keyid=${V}`,
    `private-key-id=${V}`,
    `access_key=${V}`,
    `client_key=${V}`,
    `auth_key=${V}`,
    `signing_key=${V}`,
    `master_key=${V}`,
    `deploy_key=${V}`,
    `encryption_key=${V}`,
    `secretkey=${V}`,
    `credentials=${V}`,
    `pass=${V}`,
    `db_pass=${V}`,
    `secrets=${V}`,
    `secret.7=${V}`,
    `secret-v12=${V}`,
    `secretdev=${V}`,
    `secret_staging=${V}`,
    `secret_test=${V}`,
    `secret_live=${V}`,
    `secret_old=${V}`,
    `secret_new=${V}`,
    `secret_value=${V}`,
    // A mark inside a value does not make it a placeholder or a path.
    `password=Zx9v$${V}`,
    `password=Zx9v<${V}`,
    `password=9x[${V}`,
    `password=Zx9v./${V}`,
    "password=Zx9!v.env",
    `password=abc.pem#${V}`,
    "password=Zx9!ab.cd",
    `password=a1.b#${V}`,
    "password=Q9ab-cd",
    `password=ab-cd-${V}`,
    "password=Zx9vAB_CD",
    `password=AB_CD#${V}`,
    "password=Zx9vREQ-1a",
    "password=Zx9vbcrypt12",
    `password=bcrypt12#${V}`,
    "password=Zx9vsha1-abc",
    "password=sha512Zq9xvbn",
    // A long hex run given to a secret's name is one, whatever it starts with.
    "token: abcdef0123456789abcd",
    "token: 0123456789abcdef",
  ])("is a secret: %s", (text) => {
    expect(found(text)).toBe(true);
  });

  test.each([
    `user.password_hint=${V}`,
    `token_count=${V}`,
    `password_hash=${V}`,
    `compass=${V}`,
    `smtpPassenger=${V}`,
    "password: cfg2.apiKey..",
    "password: cfg2?.apiKey,",
    "token: https://Ab3xyz9",
    "token: a+b.c-d://Ab3xyz9",
    "token: ./Ab3xyz9",
    "token: ../Ab3xyz9",
    "token: /Ab3xyz9",
    "token: ~/Ab3xyz9",
    "token: certs2.pem",
    "token: keys[idx2]x",
    "token: my-secret-v2",
    "token: MY_KEY_2",
    "token: argon2",
    "token: argon2i",
    "token: argon2d",
    "token: bcrypt12",
    "token: scrypt16",
    "token: pbkdf2",
    "token: sha256",
    "token: sha-256",
    "token: aes256",
    "token: aes-256-gcm",
    "token: aes256-gcm",
    "token: rsa2048",
    "token: rsa-2048",
    "token: ed25519",
    "token: sha512-Ab3xyz9",
    "token: sha1:Ab3xyz9",
    "token: ref=0123456789abcdef",
    "token: 0123456789abcdef:v1",
    "token: 1234567890123456",
  ])("is not a secret: %s", (text) => {
    expect(found(text)).toBe(false);
  });
});

describe("the edges of a long random token", () => {
  // Sixteen characters twice over: exactly four bits of entropy.
  const FOUR_BITS = "aBcDeFgH1i2j3KlM".repeat(2);

  test("thirty-two characters at four bits are one", () => {
    expect(shannonEntropy(FOUR_BITS)).toBe(4);
    expect(found(FOUR_BITS)).toBe(true);
    expect(found(FOUR_BITS.slice(0, 31))).toBe(false);
  });

  test("digits standing together count as one place", () => {
    expect(found("abcdefgh1ijklmnop22QRSTUVWXyzAB3CD")).toBe(true);
    expect(found("abcdefgh1ijklmnop22QRSTUVWXyzABCDE")).toBe(false);
  });

  test("an address is not read for one", () => {
    for (const text of [
      `https://host.example/${RANDOM}`,
      `x://host/${RANDOM}`,
      `${RANDOM}://host`,
    ])
      expect(found(text)).toBe(false);
  });

  test("what is taken out does not join its neighbours", () => {
    const [left, right] = [RANDOM.slice(0, 20), RANDOM.slice(20)];
    const digest = `sha512-${"Ab3dE5gH7j".repeat(3)}`;
    expect(found(`${left}${digest} ${right}`)).toBe(false);
    expect(found(`${left} ${digest}=${right}`)).toBe(false);
    expect(found(`${left}https://a.example ${right}`)).toBe(false);
  });
});

describe("how a staged knowledge file is read", () => {
  const read = (path: string, content: string) =>
    stagedCredentialViolations([{ path, status: "M", content }]).map(
      (violation) =>
        violation.message.split("written in ")[1]?.split(". Write")[0],
    );

  test.each([
    ["LF", `---\nid: REQ-a\ntitle: ${KEY}\n---\n`],
    ["CRLF", `---\r\nid: REQ-a\r\ntitle: ${KEY}\r\n---\r\n`],
    ["no line after the front matter", `---\nid: REQ-a\ntitle: ${KEY}\n---`],
  ])("front matter with %s", (_name, content) => {
    expect(read(".kb/requirements/REQ-a.md", content)).toEqual([
      "REQ-a: title",
    ]);
  });

  test("a rule of dashes further down is not front matter", () => {
    expect(read(".kb/a.md", `${KEY}\n---\nx: 1\n---\n`)).toEqual([
      "the call: body",
    ]);
  });

  test("by the end of its name", () => {
    const markdown = `---\nid: REQ-a\n---\n${KEY}`;
    expect(read(".kb/a.json.md", markdown)).toEqual(["REQ-a: body"]);
    expect(read(".kb/a.yml", `note: ${KEY}`)).toEqual(["the call: note"]);
    expect(read(".kb/a.json", `{"note":"${KEY}"}`)).toEqual(["the call: note"]);
    expect(read(".kb/a.txt", `note: ${KEY}`)).toEqual(["the call: text"]);
  });

  test("a YAML warning is not printed, so no text is quoted", () => {
    const warn = spyOn(process, "emitWarning");
    try {
      read(".kb/a.yaml", "note: !unknown value");
      read(".kb/a.md", "---\nnote: !unknown value\n---\n");
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  test("a name that only starts or ends like an identifier is prose", () => {
    expect(
      credentialValueFields({ paid: KEY, idea: KEY, hashNotes: KEY }).map(
        (f) => f.field,
      ),
    ).toEqual(["paid", "idea", "hashNotes"]);
    expect(credentialValueFields({ a: null, b: 1, c: true })).toEqual([]);
  });
});

const HEX32 = "0123456789abcdef".repeat(2);
const B64 = "Ab3dE5gH7jK9mN1pQ3rS5tU7vW9xY1zA".repeat(3);
const redacted = (value: unknown) =>
  redactCredentialValues(value, "<redacted>", "values");

describe("a retry keeps everything but the secret value", () => {
  test.each([
    [
      `The job sends ${KEY}, then stops.`,
      "The job sends <redacted>, then stops.",
    ],
    [
      `Use https://ci:${PASSWORD}@db.internal/app for reads.`,
      "Use https://ci:<redacted>@db.internal/app for reads.",
    ],
    [
      `Set password=${PASSWORD}. Then restart.`,
      "Set password=<redacted> Then restart.",
    ],
    [`password: "${PASSWORD}" is used`, 'password: "<redacted>" is used'],
    [`**Password:** ${PASSWORD} (rotate)`, "**Password:** <redacted> (rotate)"],
    [`password=${PASSWORD}*tail'end now`, "password=<redacted> now"],
    [
      `curl -u admin:${PASSWORD} https://host`,
      "curl -u admin:<redacted> https://host",
    ],
    [
      `The job presents ${RANDOM} each time.`,
      "The job presents <redacted> each time.",
    ],
    [`Send ab+cd/${RANDOM}_x== along.`, "Send <redacted> along."],
    [
      `Call https://host/a?access_token=${PASSWORD}&page=2 daily.`,
      "Call <redacted> daily.",
    ],
    [
      `Key:\n${j("-----BEGIN ", "PRIVATE KEY-----")}\n${B64}\nQUJD+/=\n${j("-----END ", "PRIVATE KEY-----")}\nKeep it.`,
      "Key:\n<redacted>\nKeep it.",
    ],
    [`<password>${PASSWORD}</password>`, "<password><redacted></password>"],
    [`| password | ${PASSWORD} |`, "| password | <redacted> |"],
    [
      'DB_PASSWORD="correct horse battery staple" # local',
      'DB_PASSWORD="<redacted>" # local',
    ],
    [
      `machine api.host login ci password ${PASSWORD}`,
      "machine api.host login ci password <redacted>",
    ],
  ])("%s", (text, expected) => {
    expect(redacted(text)).toBe(expected);
    expect(holdsCredentialValue(expected)).toBe(false);
  });

  test("leaves every field the refusal does not name", () => {
    const input = {
      id: "REQ-a",
      sourceFile: `gen/${RANDOM}.ts`,
      symbol: RANDOM,
      contentHash: RANDOM,
      links: [`token=${RANDOM.slice(0, 8)}`],
      relationships: [{ to: RANDOM, from: "a", type: "implements" }],
      note: `token=${PASSWORD}`,
      count: 2,
      flag: null,
    };

    expect(credentialValueFields(input).map((f) => f.field)).toEqual(["note"]);
    expect(redacted(input)).toEqual({ ...input, note: "token=<redacted>" });
  });

  test("replaces an issued value wherever it stands, and a key that is one", () => {
    expect(redacted({ source: `see ${KEY}`, [KEY]: [KEY] })).toEqual({
      source: "see <redacted>",
      "<redacted>": ["<redacted>"],
    });
  });

  test("overlapping shapes are replaced once", () => {
    expect(redacted(`token=${KEY} and more`)).toBe("token=<redacted> and more");
  });
});

describe("published and placeholder shapes are written", () => {
  const line = "A".repeat(20) + B64.slice(0, 44);
  const armor = (kind: string) =>
    `-----BEGIN ${kind}-----\n${line}\n${B64.slice(0, 40)}\n-----END ${kind}-----`;
  test.each([
    ["a GCP secret", "token: projects/123456/secrets/api-Key2/versions/1"],
    [
      "a GCP secret without a version",
      "secret: projects/my-app1/secrets/Db_Pass9",
    ],
    [
      "a Secrets Manager ARN",
      "secret: arn:aws:secretsmanager:eu-west-1:123456789012:secret:prod/db-a1B2c3",
    ],
    [
      "a parameter ARN",
      "password: arn:aws:ssm:eu-west-1:123456789012:parameter/Db/Pw9x",
    ],
    ["a Vault address", "secret: vault:secret/data/Prod9/db#password"],
    ["a Vault data path", "secret: secret/data/Prod9App/db"],
    ["a Vault path", "secret: secret/Prod9App/db"],
    ["a key-value data path", "token: kv/data/Team7/Ci9"],
    ["a public key block", armor("PUBLIC KEY")],
    ["an RSA public key block", armor("RSA PUBLIC KEY")],
    ["a certificate", armor("CERTIFICATE")],
    ["a certificate request", armor("CERTIFICATE REQUEST")],
    ["a PGP public key", armor("PGP PUBLIC KEY BLOCK")],
    ["an ed25519 key", `ssh-ed25519 AAAAC3NzaC1lZDI1NTE5${RANDOM} ci@build`],
    ["an RSA key", `ssh-rsa AAAAB3NzaC1yc2EAAAADAQAB${RANDOM}== ci@build`],
    ["an ECDSA key", `ecdsa-sha2-nistp256 AAAAE2Vj${RANDOM} ci@build`],
    ["a security key", `sk-ssh-ed25519@openssh.com AAAAGnNr${RANDOM}`],
    ["a minisign key", `RWQ${RANDOM}${RANDOM.slice(0, 13)}`],
    [
      "an age recipient",
      `age1${"qpzry9x8gf2tvdw0s3jn54khce6mua7l".repeat(2).slice(0, 58)}`,
    ],
    ["a fingerprint", `SHA256:${RANDOM}abc`],
    ["a fingerprint under a key name", `ssh_token: SHA256:${RANDOM}abc`],
    [
      "an inline image",
      `![logo](data:image/png;base64,iVBORw0KGgo${RANDOM}${RANDOM}==)`,
    ],
    [
      "a typed data address",
      `data:text/css;charset=utf-8;base64,${Buffer.from("body { color: red; margin: 0 auto; }").toString("base64")}`,
    ],
    ["a placeholder access key", j("AKIA", "XXXXXXXXXXXXXXXX")],
    ["a placeholder temporary key", j("ASIA", "0000000000000000")],
    ["a placeholder live key", j("sk_", "live_", "xxxxxxxxxxxxxxxx")],
    ["a placeholder chat token", j("xoxb-", "XXXXXXXX-XXXX")],
    ["a placeholder token", j("ghp_", "0".repeat(36))],
    [
      "a long identifier",
      "createOAuth2TokenForUser3WithSha256DigestAndBase64Encoding",
    ],
    [
      "a long identifier under a name",
      "token: createOAuth2TokenForUser3WithSha256DigestAndBase64Encoding",
    ],
  ])("%s", (_name, value) => {
    expect(holdsCredentialValue(value)).toBe(false);
  });

  test.each([
    ["a private key block", armor("RSA PRIVATE KEY")],
    ["a key after a public one", `${armor("PUBLIC KEY")}\n${KEY}`],
    [
      "an assignment after a public key",
      `${armor("PUBLIC KEY")}\npassword=${PASSWORD}`,
    ],
    [
      "a password after a fingerprint",
      `SHA256:${RANDOM}abc password=${PASSWORD}`,
    ],
    [
      "an age identity",
      `AGE-SECRET-KEY-1${"QPZRY9X8GF".repeat(6).slice(0, 58)}`,
    ],
    [
      "a data address that spells a secret",
      `data:text/plain;base64,${Buffer.from(`password=${PASSWORD} in here`).toString("base64")}`,
    ],
    ["a key that is only partly a placeholder", j("AKIA", "XXXXXXXXXXXXXXX7")],
    ["a random run with few vowels", RANDOM],
  ])("%s is still refused", (_name, value) => {
    expect(holdsCredentialValue(value)).toBe(true);
  });
});

describe("the added shapes", () => {
  test.each([
    `<add key="Password" value="${PASSWORD}"/>`,
    `<property name="client secret" value="${PASSWORD}" />`,
    `<password>${PASSWORD}</password>`,
    `<db:Password type="x">${PASSWORD}</db:Password>`,
    `| password | ${PASSWORD} |`,
    `| **API key** | \`${PASSWORD}\` | ci |`,
    `| user | token: | "${PASSWORD}" |`,
    `machine api.host login ci password ${PASSWORD}`,
    j("NzkyNzE1NDU0MTk2MDg4ODQy", ".X-hvzA", ".Ovy4MCQywSkoMRRclStW4xAYK7I"),
    `machine api.host\n  login ci\n  account main\n  password ${PASSWORD}`,
    `default login ci password ${PASSWORD}`,
    `docker login -p ${PASSWORD} registry.host`,
    `docker login -u ci -p "${PASSWORD}"`,
    `gh auth --password ${PASSWORD}`,
    `mysql -u root -p${PASSWORD} db`,
    `mariadb -p'${PASSWORD}'`,
    `mysqldump -h db -p${PASSWORD}`,
    "SECRET=ab12cd34ef",
    "api_token: 9f86d081",
    "SECRET_KEY_BASE=ab12cd34ef56ab12",
    'password = "correct horse battery staple"',
    "password: 'my s3cretly phrase'",
    `"token": "Bearer of ${PASSWORD}"`,
    j("hf_", BODY),
    j("shpat_", HEX32),
    j("shpss_", HEX32),
    j("dop_v1_", HEX32, HEX32),
    j("key-", HEX32),
    j("MTk4NjIyNDgzNDcxOTI1MjQ4", ".Cl2FMQ", ".ZnCjm1XVW7vRze4b7Cq4se7kKWs"),
    j("SG.", "a".repeat(22), ".", "b".repeat(43)),
    j("GOCSPX-", "a".repeat(28)),
    j("xapp-", "1-A0B1C2-1234567890-", HEX32),
    j("pypi-", "AgEIcHlwaS5vcmc", "a".repeat(50)),
    j("glsa_", BODY, "_1a2b3c4d"),
    j("lin_api_", "a".repeat(40)),
    `https://host/a?page=1&api_key=${PASSWORD}`,
    `https://host/a#id_token=${PASSWORD}`,
    "https://blob/x?sv=2&sig=abcDEF123%2Bxyz%3D",
    `https://s3/x?X-Amz-Signature=${HEX32}`,
  ])("is a secret: %s", (text) => {
    expect(holdsCredentialValue(text)).toBe(true);
  });

  test.each([
    `<add key="Password" value=""/>`,
    `<add key="PageSize" value="${PASSWORD}"/>`,
    "<password>secret</password>",
    "<password>Enter your password</password>",
    `<name>${PASSWORD}</name>`,
    "| password | value |",
    "| password | required |",
    "| token | SHA256 |",
    `| build | ${PASSWORD} |`,
    "| password |\n| Zx9vQ2 |",
    "machine api.host login ci password <token>",
    "docker login --password-stdin",
    "docker login -u ci registry.host",
    "Pass --password to the command.",
    "mysql -u root -p db",
    "mysql -P3306 -h db",
    "mysql-client -pager2less",
    "commit: ab12cd34ef",
    "revision=9f86d081",
    "token: deadbeef",
    'password: "must be set at first boot"',
    'password = "<your password here>"',
    'password = "${DB_PASSWORD_1} value"',
    'title = "correct horse battery staple"',
    'password = "correct horse battery staple" (example)',
    "https://host/a?page=2&sort=abc123def",
    "https://host/a?token=<token>",
    "https://host/a?token=abc",
    "https://host/a?design=Zx9vQ2wE77",
  ])("is not a secret: %s", (text) => {
    expect(holdsCredentialValue(text)).toBe(false);
  });

  test("an address under source or links is read for a secret parameter", () => {
    const url = `https://host/doc?access_token=${PASSWORD}`;
    expect(
      credentialValueFields({ source: url, links: [url] }).map((f) => f.field),
    ).toEqual(["source", "links[0]"]);
  });

  test("a staged source line with a secret parameter is refused", () => {
    expect(
      stagedCredentialViolations([
        {
          path: ".kb/facts/a.md",
          status: "A",
          content: `---\nid: FACT-a\nsource: https://host/doc?token=${PASSWORD}\n---\nRead.\n`,
        },
      ])[0]?.message,
    ).toContain("FACT-a: source.");
  });
});

// Each pair holds an added pattern to its edges.
const chars = (alphabet: string, length: number) =>
  alphabet.repeat(Math.ceil(length / alphabet.length)).slice(0, length);
const hexed = (length: number) => chars("0a1b2c3d4e5f", length);
const plain = (length: number) => chars("Ab3dE5gH7j", length);

describe("the edges of the added token formats", () => {
  // Built short enough that no other rule reads them as random.
  test.each([
    ["a model hub token", j("hf", "_"), 30, plain, ""],
    ["a shop token", j("shp", "at_"), 32, hexed, ""],
    ["a host token", j("dop", "_v1_"), 64, hexed, ""],
    ["a mail key", j("key", "-"), 32, hexed, ""],
    ["a mail service key", j("SG.", "a".repeat(22), "."), 43, plain, ""],
    ["an OAuth client secret", j("GOC", "SPX-"), 28, plain, ""],
    ["an app token", j("xapp", "-1-A1-12-"), 32, hexed, ""],
    ["a package token", j("pypi-", "AgEIcHlwaS5vcmc"), 50, plain, ""],
    ["a dashboard token", j("gls", "a_"), 32, plain, "_0a1b2c3d"],
    ["a tracker key", j("lin", "_api_"), 40, plain, ""],
    [
      "an age identity",
      j("AGE-SECRET", "-KEY-1"),
      58,
      (n: number) => chars("QPZ9X8", n),
      "",
    ],
  ] as const)("%s", (_name, prefix, least, body, tail) => {
    expect(holdsCredentialValue(`${prefix}${body(least)}${tail} set`)).toBe(
      true,
    );
    expect(holdsCredentialValue(`${prefix}${body(least - 1)}${tail} set`)).toBe(
      false,
    );
  });

  test("the parts of a token are what their formats say", () => {
    const dashboard = (end: string) => j("gls", "a_", plain(32), "_", end);
    expect(holdsCredentialValue(dashboard("0a1b2c3d"))).toBe(true);
    expect(holdsCredentialValue(dashboard("0a1b2c3"))).toBe(false);
    expect(holdsCredentialValue(dashboard("zzzzzzzz"))).toBe(false);
    expect(holdsCredentialValue(j("key", "-", hexed(32), "-old"))).toBe(true);
    expect(holdsCredentialValue(j("key", "-", hexed(32), "z"))).toBe(false);
    expect(holdsCredentialValue(j("cache-key", "-", hexed(32)))).toBe(false);
  });

  test("a bot token opens with a number in base64", () => {
    const bot = (head: string, last: number) =>
      j(head, chars("Ab3x", 22), ".GaBcDe.", chars("a_-9", last));
    for (const head of ["MT", "Mj", "Mz", "ND", "NT", "Nj", "Nz", "OD", "OT"])
      expect(holdsCredentialValue(bot(head, 27))).toBe(true);
    expect(holdsCredentialValue(bot("MT", 26))).toBe(false);
    expect(holdsCredentialValue(bot("OM", 27))).toBe(false);
  });
});

describe("the edges of a secret query parameter", () => {
  test.each([
    "access_token",
    "accesstoken",
    "refresh-token",
    "id_token",
    "authtoken",
    "api_key",
    "apikey",
    "client_secret",
    "clientsecret",
    "client-secret",
  ])("%s", (name) => {
    expect(redacted(`https://h/p?${name}=${PASSWORD}&x=1`)).toBe("<redacted>");
  });

  test.each(["https://h/p?token=onlyletters", "https://h/p?token=<token>"])(
    "a parameter that holds no secret: %s",
    (url) => {
      expect(holdsCredentialValue(url)).toBe(false);
    },
  );

  test("a value is read to the end of its parameter or of the text", () => {
    expect(redacted(`https://h/p?sig=${PASSWORD}`)).toBe("<redacted>");
    expect(redacted(`see ?v=1 password=${PASSWORD}&co now`)).toBe(
      "see ?v=1 password=<redacted> now",
    );
    expect(redacted(`a=${PASSWORD} token=${PASSWORD}&co`)).toBe(
      `a=${PASSWORD} token=<redacted>`,
    );
  });
});

describe("the edges of what is published", () => {
  const long = RANDOM;
  // A long name a secret manager gives, which alone would read as random.
  const named = j("Prod9App-", "Log7Cache-", "Ci4Deploy-", "Web2Hook");
  test.each([
    `token: age1${chars("qpzry9x8", 58)}`,
    `see projects/my-app.1/secrets/${named}`,
    `see projects/p_2/secrets/db.${named}`,
    `see arn:aws-cn:secretsmanager:cn-north-1:1:secret:${named}`,
    `see vault:team.a-1/kv/${named}`,
    `see vault://team.a-1/${named}#f.1`,
    `see secret/data/${named}`,
    `see kv/team.a-1/${named}`,
    `ssh-ed25519   AAAA${long}`,
  ])("is written: %s", (value) => {
    expect(holdsCredentialValue(value)).toBe(false);
  });

  test.each([
    "token: age1qpzry9x8",
    `see minivault:team/${long}`,
    `see topsecret/data/${long}`,
    `see xRWQ${long}${long.slice(0, 13)}`,
    `see RWQ${long}${long.slice(0, 14)}`,
  ])("is still refused: %s", (value) => {
    expect(holdsCredentialValue(value)).toBe(true);
  });

  test("a quoted key block is replaced up to its quote", () => {
    const header = j("-----BEGIN ", "PRIVATE KEY-----");
    expect(redacted(`k = \`${header}\n${plain(24)}\nQUJD\` end`)).toBe(
      "k = `<redacted>` end",
    );
  });
});

describe("the edges of a value and its name", () => {
  const V = PASSWORD;
  test.each([
    [`gh auth --password  ${V} now`, "gh auth --password  <redacted> now"],
    [`gh auth --password '${V}' now`, "gh auth --password '<redacted>' now"],
    [`docker  login  -p  ${V} host`, "docker  login  -p  <redacted> host"],
    [`docker login -p "${V} x" host`, 'docker login -p "<redacted>" host'],
    [
      `machine  h  login  ci  account  a  password  ${V}`,
      "machine  h  login  ci  account  a  password  <redacted>",
    ],
    [
      `default  login  ci  password  ${V}`,
      "default  login  ci  password  <redacted>",
    ],
    [
      `<add  key = "Password"  value = "${V}"/>`,
      '<add  key = "Password"  value = "<redacted>"/>',
    ],
    [
      `<add name="token" value="${V}">`,
      '<add name="token" value="<redacted>">',
    ],
    [`| db pass | ${V} |`, "| db pass | <redacted> |"],
    [`<password>my ${V}</password>`, "<password><redacted></password>"],
    [`password=${V}).`, "password=<redacted>"],
    [`password="${V} x y" end`, 'password="<redacted>" end'],
    [`password='${V}*z' end`, "password='<redacted>' end"],
    [`secretkeybase=${V}`, "secretkeybase=<redacted>"],
    [`secret.key.base=${V}`, "secret.key.base=<redacted>"],
    [`x ${KEY} y password=${V}`, "x <redacted> y password=<redacted>"],
    [
      `password=${V} then ${KEY} end`,
      "password=<redacted> then <redacted> end",
    ],
  ])("%s", (text, expected) => {
    expect(redacted(text)).toBe(expected);
  });

  test.each([
    "token: ab12cd34",
    "token: 0123456789abcdef",
    "token: abcdefabcdefabcd",
    "token: 1234abcd",
  ])("a hex run is a secret: %s", (text) => {
    expect(holdsCredentialValue(text)).toBe(true);
  });

  test.each([
    "token: abcdefabcdefabc",
    "token: ab12cd3",
    "token: 12345678",
    "token: zz12cd34zz..",
    'password="onlyletters"',
    'password=" onlyletters "',
  ])("is not one: %s", (text) => {
    expect(holdsCredentialValue(text)).toBe(text.includes("zz12"));
  });

  test("three quarters of the letters in words make an identifier", () => {
    // Five words of 24 letters and 8 letters outside a word: just enough.
    const name = "JumpQuickBrownWithGizmos1XKQZ2VRTW3";
    expect(holdsCredentialValue(name)).toBe(false);
    expect(holdsCredentialValue(`${name}M`)).toBe(true);
    // Without a vowel, or in two letters, a part is no word.
    expect(holdsCredentialValue(name.replace("Gizmos", "Gzzmzs"))).toBe(true);
    expect(holdsCredentialValue("JumpQuickBrownVexed1XKQZAb2VRTWCdEf3Gh")).toBe(
      true,
    );
  });

  test("a wordy value is an identifier from thirty-two characters", () => {
    const name = "createUserTokenForAdminPanel2Now";
    expect(name).toHaveLength(32);
    expect(holdsCredentialValue(`token: ${name}`)).toBe(false);
    expect(holdsCredentialValue(`token: ${name.slice(1)}`)).toBe(true);
  });

  test("a logged record loses the whole of a string with a secret", () => {
    expect(redactCredentialValues(`run token=${V}`)).toBe("[REDACTED]");
  });
});

describe("where each rule alone reads a value", () => {
  const V = PASSWORD;
  test.each([
    "access_token",
    "accesstoken",
    "api_key",
    "apikey",
    "client_secret",
    "clientsecret",
    "client-secret",
  ])("a %s parameter in a source address", (name) => {
    expect(
      credentialValueFields({ source: `https://h/p?${name}=${V}` }),
    ).toEqual([{ entityId: undefined, field: "source" }]);
  });

  test.each([
    [`|password|${V}|`, "|password|<redacted>"],
    [`say "hi" password=${V} next`, 'say "hi" password=<redacted> next'],
    [`go ?db_password=${V}&page=2 now`, "go <redacted> now"],
    [
      `SHA256:${RANDOM}abc password=${V} end`,
      `SHA256:${RANDOM}abc password=<redacted> end`,
    ],
  ])("%s", (text, expected) => {
    expect(redacted(text)).toBe(expected);
  });

  test("every published shape in a text is passed over", () => {
    const fingerprint = `SHA256:${RANDOM}abc`;
    expect(holdsCredentialValue(`${fingerprint} and ${fingerprint}`)).toBe(
      false,
    );
    const block = j(
      "-----BEGIN ",
      "PUBLIC KEY-----\n",
      RANDOM,
      "\n-----END PUBLIC KEY-----",
    );
    expect(holdsCredentialValue(`${block}\n${block}`)).toBe(false);
  });

  test("single vowels do not make a run of words", () => {
    expect(holdsCredentialValue("ae1io2Bua3ei4Cou5ae6Dio7ua8Fei9ou0GH")).toBe(
      true,
    );
  });
});

// A seeded generator, so that the same values are read on every run.
function seeded(seed: number): (alphabet: string) => string {
  let state = seed;
  return (alphabet) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return alphabet[Math.floor((state / 2 ** 32) * alphabet.length)] as string;
  };
}
const LOWER = "abcdefghijklmnopqrstuvwxyz";
const DIGITS = "0123456789";

describe("random values are refused however they are spelled", () => {
  const pick = seeded(20261225);
  const of = (alphabet: string, length: number) => () =>
    Array.from({ length }, () => pick(alphabet)).join("");
  // As pwgen writes them: vowels and consonants in turn, a capital now and
  // then, digits between syllables, at least one of each.
  const vowels = "a e i o u ae ah ai ee ei ie oh oo".split(" ");
  const consonants =
    "b c d f g h j k l m n p r s t v w x y z ch ph qu sh th".split(" ");
  const one = (list: readonly string[]) =>
    list[Number(of(DIGITS, 6)()) % list.length] as string;
  const chance = (tenths: number) => Number(pick(DIGITS)) < tenths;
  const pronounceable = (length: number) => () => {
    let value = "";
    let vowel = chance(5);
    while (value.length < length) {
      const syllable = one(vowel ? vowels : consonants);
      value +=
        !vowel && chance(2)
          ? `${syllable.slice(0, 1).toUpperCase()}${syllable.slice(1)}`
          : syllable;
      vowel = !vowel;
      if (chance(3)) value += pick(DIGITS);
    }
    value = value.slice(0, length);
    return /\d/.test(value) && /[A-Z]/.test(value)
      ? value
      : `${value.slice(0, length - 2)}K7`;
  };
  const secure = (length: number) => () =>
    `${of(LOWER + LOWER.toUpperCase() + DIGITS, length - 1)()}${pick(DIGITS)}`;

  test.each([
    ["32 lower-case letters and digits", of(LOWER + DIGITS, 32)],
    ["40 lower-case letters and digits", of(LOWER + DIGITS, 40)],
    ["64 lower-case letters and digits", of(LOWER + DIGITS, 64)],
    ["a 52-character base32 token", of(`${LOWER}234567`, 52)],
    ["pwgen-style values of 32", pronounceable(32)],
    ["pwgen-style values of 48", pronounceable(48)],
    ["pwgen secure values", secure(32)],
  ])("%s", (_name, make) => {
    const accepted = Array.from({ length: 500 }, make).filter(
      (value) => !holdsCredentialValue(`SECRET_KEY=${value}`),
    );
    expect(accepted).toEqual([]);
  });

  test.each([
    "createOAuth2TokenForUser3WithSha256DigestAndBase64Encoding",
    "extractSymbolsFromTreeSitterProviderForEveryLanguageV2",
    "InternalServerErrorResponseBodyParser2ForVersion10",
    "get_the_Current_User_Session_Token_From_Cache2",
  ])("an identifier that marks its words is written: %s", (name) => {
    expect(holdsCredentialValue(`token: ${name}`)).toBe(false);
  });
});

describe("a retry drops every copy of a value", () => {
  const V = PASSWORD;
  test.each([
    `PGPASSWORD=${V}; the staging password ${V} rotates`,
    `password: ${V} and again (${V}), "${V}".`,
    `https://ci:${V}@host/x, later ${V}`,
    `machine h login ci password ${V} (${V})`,
    `| password | ${V} | was ${V} |`,
  ])("%s", (text) => {
    const out = redacted(text) as string;
    expect(out).not.toContain(V);
    expect(holdsCredentialValue(out)).toBe(false);
  });

  test("in every field, also a path and a list", () => {
    expect(
      redacted({
        note: `password=${V}`,
        sourceFile: `gen/${V}.ts`,
        list: [`also ${V}`, 1, null],
      }),
    ).toEqual({
      note: "password=<redacted>",
      sourceFile: "gen/<redacted>.ts",
      list: ["also <redacted>", 1, null],
    });
  });

  test("overlapping copies of two values are replaced once", () => {
    expect(redacted([`token=${V}`, `token=x1${V}`, `x1${V}`])).toEqual([
      "token=<redacted>",
      "token=<redacted>",
      "<redacted>",
    ]);
  });

  test("two names that are values stay two", () => {
    const input = { [KEY]: 1, [`${KEY}x`]: 2, [j("gh", "p_", BODY)]: 3 };

    expect(redacted(input)).toEqual({
      "<redacted>": 1,
      "<redacted> 2": 2,
      "<redacted> 3": 3,
    });
    expect(Object.values(redactCredentialValues(input) as object)).toEqual([
      1, 2, 3,
    ]);
  });
});

describe("the edges of the exemptions", () => {
  const strong = j("Hunter2FIXf8N8", "aM");
  test.each([
    `password=kv/${strong}/x`,
    `ADMIN_TOKEN=projects/x/secrets/${strong}`,
    `ADMIN_TOKEN=projects/x/secrets/a/${strong}`,
    `see arn:aws:ssm:${RANDOM}`,
    `secret: vault:team/${strong}`,
    `token=data:application/octet-stream;base64,${RANDOM}`,
    `see data:text/plain;base64,${Buffer.from(`pass=${PASSWORD}`).toString("base64")}`,
    "password=Hk9xxxxQz81mP",
    "password=Hk9redactedQz81mP",
    'password="Zx9vQ2 to be kept"',
    'SECRET="correct horse battery staple"',
  ])("is refused: %s", (text) => {
    expect(holdsCredentialValue(text)).toBe(true);
  });

  test.each([
    'TOKEN = "to be provided"',
    'password = "not set"',
    'password = "xxxx xxxx"',
    'password = "redacted"',
    "use ?signature=hmac-sha256 here",
    "?signature=rsa-sha512",
    "secret: projects/my-app/secrets/stripeWebhookSecretV2",
    "password: arn:aws:secretsmanager:eu-west-1:1:secret:prod/db-a1B2c3",
    "![x](data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD)",
    "font: url(data:font/woff2;base64,d09GMgABAAAAAAaBcDeF1234567890abcdef)",
  ])("is written: %s", (text) => {
    expect(holdsCredentialValue(text)).toBe(false);
  });
});

describe("the edges of a reference and an inline file", () => {
  const value = j("Zx9v", "Q2wE");
  const tail = `${RANDOM}${RANDOM.slice(0, 4)}`;
  const inline = (type: string, text: string) =>
    `data:${type};base64,${Buffer.from(text).toString("base64")}`;

  test.each([
    `token: secret/data/${value}`,
    `token: kv/app/${value}`,
    `token: vault:team/${value}`,
    `token: projects/x/secrets/${value}`,
    `token: arn:aws:ssm:${value}`,
    `token: ${inline("application/x", `\u0000\u0001%PDF ${PASSWORD}`)}`,
  ])("a short value is refused: %s", (text) => {
    expect(holdsCredentialValue(text)).toBe(true);
  });

  test.each([
    `data:image/png;charset=utf-8;x-a=b.c-d;base64,iVBORw0KGgo${tail}`,
    `data:font/woff;base64,d09GRgAB${tail}`,
    `data:font/woff2;base64,d09GMgAB${tail}`,
    `token: ${inline("text/plain", "hello world 123, hello")}`,
  ])("an inline file is written: %s", (text) => {
    expect(holdsCredentialValue(text)).toBe(false);
  });

  test("a secret an inline text spells takes its whole word", () => {
    const uri = inline("text/plain", `password=${PASSWORD}`);

    expect(redacted(`see ${uri} now`)).toBe("see <redacted> now");
  });

  test("a value a name quotes is gone from every field", () => {
    expect(
      redacted({ [`password=${PASSWORD}`]: 1, note: `was ${PASSWORD}` }),
    ).toEqual({ "password=<redacted>": 1, note: "was <redacted>" });
  });
});

describe("the edges of a quoted phrase", () => {
  test.each([
    'SECRET="correct horse redacted"',
    'SECRET="redacted correct horse"',
    'password="correct horsethe"',
    'password="Tea-at noon"',
    'password="x x x"',
  ])("is refused: %s", (text) => {
    expect(holdsCredentialValue(text)).toBe(true);
  });

  test.each([
    'password = " redacted redacted"',
    'password="horse not"',
    'password: "correct horse battery staple"',
    'password="such a horse"',
  ])("is written: %s", (text) => {
    expect(holdsCredentialValue(text)).toBe(false);
  });
});

describe("the edges of the words an identifier marks", () => {
  // Each is longer than thirty-two characters and given to a secret's name.
  test.each([
    // Exactly three words, one of them a common one, and a few letters over.
    "getSubscriptionNotificationIdV20024",
    // An acronym is parted from the word behind it.
    "getXMLSubscriptionNotificationId2",
    // A number of several digits ends its word.
    "getSha256Sha256Sha256Sha256Sha256Sha256",
  ])("an identifier: %s", (name) => {
    expect(holdsCredentialValue(`token: ${name}`)).toBe(false);
  });

  test.each([
    // A digit inside one part.
    "createUser2tokenForTheAdminPanelNow",
    // No common word, though parts hold one at an end or inside.
    "Jump1QuickTheoryResetBrownGizmosComfort2",
    // Words too long to be one.
    "get1ElectroencephalographInternationalisation2",
    "getElectroencephalographInternationalisation2V2",
  ])("no identifier: %s", (name) => {
    expect(holdsCredentialValue(`token: ${name}`)).toBe(true);
  });
});

describe("a password placeholder in an address, in any case", () => {
  test.each([
    "postgres://USER:PASSWORD@HOST:5432/db",
    "https://x-access-token:TOKEN@github.com/acme/app",
    "https://oauth2:TOKEN@gitlab.com/acme/app",
    "redis://:PASS@cache:6379",
    "https://user:XXXX@host/x",
    "https://user:Password@host/x",
    "https://user:ReDaCtEd@host/x",
  ])("is written: %s", (url) => {
    expect(holdsCredentialValue(url)).toBe(false);
  });

  test("but not a password that only starts like one", () => {
    expect(holdsCredentialValue(`https://ci:pass@${PASSWORD}@host/x`)).toBe(
      true,
    );
  });
});

describe("a retry keeps no part of a value", () => {
  const at = j("P@ssw0rd", "Zq81");
  const V = PASSWORD;

  test.each([
    [
      `https://ci:${at}@db.internal/app`,
      "https://ci:<redacted>@db.internal/app",
    ],
    [
      `see postgres://:${at}@db/app now`,
      "see postgres://:<redacted>@db/app now",
    ],
    [`https://${KEY}@host/x`, "https://<redacted>@host/x"],
    [`https://${KEY}:x@host/x`, "https://<redacted>@host/x"],
    [`https://ci:ab:${KEY}@host/x`, "https://ci:<redacted>@host/x"],
    [`password=${V};;. Then`, "password=<redacted> Then"],
    [`password="${V}'tail\` end" x`, 'password="<redacted>" x'],
    [`password='${V}"x' y`, "password='<redacted>' y"],
    [`password=\`${V}"'x\` y`, "password=`<redacted>` y"],
    [`{"a":1,"password":"${V} b"}`, `{"a":1,"password":"<redacted>"}`],
    [`run \`${KEY}\`, then`, "run `<redacted>`, then"],
    [`password=*${V}* end`, "password=<redacted> end"],
    [`{"password": "*${V}"}`, '{"password": "<redacted>"}'],
    [`see (${KEY}) then`, "see <redacted> then"],
    [`"password":"${V}","b":1`, '"password":"<redacted>","b":1'],
    [`postgres://app:S3)N@${V}/x@db/x end`, "<redacted> end"],
    [`<b>${V}</b> password=${V}`, "<b><redacted></b> password=<redacted>"],
  ])("%s", (text, expected) => {
    expect(redacted(text)).toBe(expected);
    expect(holdsCredentialValue(expected)).toBe(false);
  });

  test.each([`password="${V}"tail" end`, `password="${V} never closed`])(
    "blanks a field whose value has no clear end: %s",
    (text) => {
      expect(redacted(text)).toBe("<redacted>");
    },
  );

  test("no character of a password with an @ in it is left", () => {
    const out = redacted({ source: `https://ci:${at}@h/x` });
    expect(out).toEqual({ source: "https://ci:<redacted>@h/x" });
    expect(JSON.stringify(out)).not.toContain("Zq81");
    expect(JSON.stringify(out)).not.toContain("ssw0rd");
  });

  test("a short value changes no other word and no name", () => {
    expect(
      redacted({
        statement: "a cache at redis://:a@cache:6379 has a name",
        a: ["a", "data"],
      }),
    ).toEqual({
      statement: "a cache at redis://:<redacted>@cache:6379 has a name",
      a: ["a", "data"],
    });
  });

  test("a copy of a value is replaced whatever stands beside it", () => {
    expect(
      redacted([`password=${V}`, `x${V} ${V}y ${V}-z ${V}.tar.gz ${V}.a_b`]),
    ).toEqual([
      "password=<redacted>",
      "x<redacted> <redacted>y <redacted>-z <redacted>.tar.gz <redacted>.a_b",
    ]);
    expect(redacted([`password=${V}`, `old${V}value, ${V}${V}`])).toEqual([
      "password=<redacted>",
      "old<redacted>value, <redacted><redacted>",
    ]);
  });

  test("text that is not a whole copy of the value is left as it is", () => {
    const near = `REQ-key-expiry ${V.slice(0, -1)} ${V.slice(1)} ${V.toLowerCase()} ${V.slice(0, 5)}-${V.slice(5)}`;
    expect(redacted([`password=${V}`, near])).toEqual([
      "password=<redacted>",
      near,
    ]);
  });

  test("a name is rewritten only for a value it holds itself", () => {
    expect(redacted({ [`token=${V}`]: V, [`at ${V}`]: "x" })).toEqual({
      "token=<redacted>": "<redacted>",
      [`at ${V}`]: "x",
    });
  });

  // A random value in random prose: nothing of four characters or more of it
  // is left, unless the prose itself writes the same.
  test.each([
    ["password=", ""],
    ['password="', '"'],
    ["password='", "'"],
    ["password: `", "`"],
    ["https://ci:", "@db.internal/app"],
    ["curl -u admin:", " https://host"],
    ["<password>", "</password>"],
    ["| password | ", " |"],
    ["?access_token=", "&page=2"],
    ["the token is password=", ";;."],
    ['{"password": "', '"}'],
    ["postgres://app:", "@db:5432/x"],
    ["set password=**", "** now"],
  ])("for any value after %s", (before, after) => {
    let seed = 0x2545f491 + before.length * 977 + after.length;
    const next = (limit: number) => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return (seed >>> 0) % limit;
    };
    const alphabet =
      "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*_-+=.:;,?~|()[]{}<>/";
    const words = [
      "the",
      "job",
      "rotates",
      "it",
      "daily.",
      "(see",
      "ops)",
      ",",
    ];
    const prose = () =>
      Array.from({ length: next(6) }, () => words[next(words.length)]).join(
        " ",
      );
    const leaks: string[] = [];
    let found = 0;
    for (let round = 0; round < 1500; round += 1) {
      const value = Array.from(
        { length: 8 + next(20) },
        () => alphabet[next(alphabet.length)],
      ).join("");
      const [head, tail] = [prose(), prose()];
      const text = `${head} ${before}${value}${after} ${tail}`;
      if (!holdsCredentialValue(text)) continue;
      found += 1;
      const out = redacted(text) as string;
      expect(holdsCredentialValue(out)).toBe(false);
      const rest = `${head} ${before}${after} ${tail} <redacted>`;
      for (let i = 0; i + 4 <= value.length; i += 1) {
        const part = value.slice(i, i + 4);
        if (out.includes(part) && !rest.includes(part)) {
          leaks.push(`${text}  ->  ${out}`);
          break;
        }
      }
    }
    expect(found).toBeGreaterThan(100);
    expect(leaks.slice(0, 5)).toEqual([]);
  });
});

describe("a phrase that names what it stands for", () => {
  test.each([
    'password = "my password"',
    'api_key = "API KEY"',
    'token = "Personal Access Token"',
    'secret = "shared secret"',
    'secret = "my secret phrase"',
    'password = "Database Credentials"',
  ])("is written: %s", (text) => {
    expect(holdsCredentialValue(text)).toBe(false);
  });

  test("but a phrase of other words is a value", () => {
    expect(holdsCredentialValue('password = "correct horse battery"')).toBe(
      true,
    );
  });
});

describe("a secret written in short parts", () => {
  test.each([
    `password=kv/data/ci/${j("Ab3d-E5gH", "_7jK9.mN1p")}`,
    `secret=${j("handleWriteTheLoadBuild", "X9Y8Z7W6V5U4")}`,
  ])("is refused: %s", (text) => {
    expect(holdsCredentialValue(text)).toBe(true);
  });

  test.each([
    "password=kv/data/ci/Deploy2-Token3_Store4",
    "password=kv/data/ci/ab3d-e5gh_7jk9.mn1p",
    "password=kv/data/ci/AB3D-E5GH_7JK9.MN1P",
    "password=secret/data/Web2-Deploy3-Cache4-Build5",
    "token: createOAuth2TokenForUser3WithSha256Digest",
  ])("a name is written: %s", (text) => {
    expect(holdsCredentialValue(text)).toBe(false);
  });
});

describe("where a value found in a text ends", () => {
  const V = PASSWORD;
  const spelled = (text: string) =>
    redactCredentialValues(text, "<redacted>", "text");

  test.each([
    [`https://h/p?token=${V}&x=1`, "https://h/p?token=<redacted>&x=1"],
    [`?v=1 password=${V}&co x`, "?v=1 password=<redacted> x"],
    [`say password="${V} x y" now`, 'say password="<redacted>" now'],
    [`password=${V}).`, "password=<redacted>"],
    ["password=Zx9v!Q2wE77 now", "password=<redacted> now"],
  ])("%s", (text, expected) => {
    expect(spelled(text)).toBe(expected);
  });
});

describe("the words a retry takes around a value", () => {
  const V = PASSWORD;

  test.each([
    [`mysql -uroot -p${V} db`, "mysql -uroot -p<redacted> db"],
    [`mysql -p'${V}' db`, "mysql -p'<redacted>' db"],
    // What may follow a closing quote.
    [`password="${V}"`, 'password="<redacted>"'],
    [`password="${V}"' x`, `password="<redacted>"' x`],
    [`password="${V}"</bb>`, 'password="<redacted>"</bb>'],
    [`{"password":"${V}","bb":1}`, '{"password":"<redacted>","bb":1}'],
    [`{"a":1,"password":"${V} b"}`, '{"a":1,"password":"<redacted>"}'],
    [`password="${V}"t end`, "<redacted>"],
    [`password="${V}"'t end`, "<redacted>"],
    [`x{"a":"q"ab"${KEY} end`, "<redacted> end"],
    [`see ab"${KEY} end`, "see <redacted> end"],
    // An address.
    [
      `https://h now password=${V}@x end`,
      "https://h now password=<redacted> end",
    ],
    [`see password=${V}@db end`, "see password=<redacted> end"],
    [
      `https://ci:${V}@h/x and me@x.org`,
      "https://ci:<redacted>@h/x and me@x.org",
    ],
    [`https://ci:${KEY} then me@x.org`, "<redacted> then me@x.org"],
    [`see ((${KEY}) end`, "see <redacted> end"],
    // An element.
    [`<a>password=${V}</a>`, "<redacted>"],
    [`<password>${V};x</password>`, "<password><redacted></password>"],
    [`<b>${KEY} y</b>`, "<b><redacted> y</b>"],
  ])("%s", (text, expected) => {
    expect(redacted(text)).toBe(expected);
  });

  test.each([
    [`password=${V};; x`, `${V} y`],
    ["password=Zx9v!Q2wE77; x", "Zx9v!Q2wE77 y"],
    ["password=s3cr3t x", "s3cr3t y"],
    [`password=${V} x`, `${V}. y`],
    [`password=${V} x`, `${V}.. y`],
    [`password=${V} x`, `y ${V}.`],
  ])("replaces the copy of %s in %s", (first, second) => {
    const [, copy] = redacted([first, second]) as string[];
    expect(copy).toContain("<redacted>");
    expect(copy).not.toMatch(/Zx9v|s3cr3t/);
  });
});

describe("an identifier and a secret in short parts, at their edges", () => {
  test.each([
    "secret=handleWriteTheLoadBuildVersionX9Y8",
    "token: handleLoadHtml5Utf8Sha256ParserVersionTokens",
    "token: handleTheVersion10Handler22Builder33Tokens",
    "password=kv/data/ci/Deploy2-Token3_store",
    "password=kv/data/ci/Ab-1234_5678.9012",
  ])("is written: %s", (text) => {
    expect(holdsCredentialValue(text)).toBe(false);
  });

  test.each([
    "secret=handleWriteTheLoadBuildVersionX9Y8Z7",
    `password=kv/data/ci/${j("Ab3d-E5gH", ".7jK9")}`,
  ])("is refused: %s", (text) => {
    expect(holdsCredentialValue(text)).toBe(true);
  });
});

describe("the last edges of a value's word", () => {
  const V = PASSWORD;
  const spelled = (text: string) =>
    redactCredentialValues(text, "<redacted>", "text");

  test.each([
    [
      `go ?db_password=${V}&page=2 now`,
      "go ?db_password=<redacted>&page=2 now",
    ],
    [
      `say password="${V} and then a much longer run of words follows here`,
      'say password="<redacted>',
    ],
    ["password=Zx9v;Q2wE77 now", "password=<redacted> now"],
  ])("spelled: %s", (text, expected) => {
    expect(spelled(text)).toBe(expected);
  });

  test.each([
    [`password="${V}"'`, `password="<redacted>"'`],
    [`password="${V}"</abc>`, 'password="<redacted>"</abc>'],
    [
      `https://h now password=${KEY}@x end`,
      "https://h now password=<redacted> end",
    ],
    [`<a>x=${KEY}</a>`, "<redacted>"],
    [`<b>${KEY};x</b>`, "<b><redacted></b>"],
  ])("retried: %s", (text, expected) => {
    expect(redacted(text)).toBe(expected);
  });

  test("a copy of a value's whole word is replaced without its end", () => {
    expect(
      redacted([`password=${V}'ta.il;; now`, `and ${V}'ta.il too`]),
    ).toEqual(["password=<redacted> now", "and <redacted> too"]);
  });

  test.each([
    "password=kv/data/ci/Xkcd-Qrst_Vwxz.Bcdf7",
    "password=kv/data/ci/A1-b2_C3.d4-E5",
  ])("a reference of short parts that mix nothing is written: %s", (text) => {
    expect(holdsCredentialValue(text)).toBe(false);
  });
});

describe("an address whose query holds a second @", () => {
  const V = PASSWORD;
  const retried = (text: string) =>
    redactCredentialValues(text, "<redacted>", "values");
  const printed = (text: string) =>
    redactCredentialValues(text, "<redacted>", "text");

  test.each([
    "https://user:pass@host?redirect=mailto:a@b.com",
    "https://user:TOKEN@gitlab.com?x=me@corp.com",
    "postgres://user:secret@db?sslmode=require&user=me@x",
    "https://user:password@host:8080#to=me@x.org",
    "https://user:pass@[::1]?to=me@x.org",
    "https://user:pass@host/?to=me@x.org",
  ])("is written behind a placeholder: %s", (text) => {
    expect(holdsCredentialValue(text)).toBe(false);
  });

  test.each([
    "https://user:pass@P@ssw0rd@host",
    "https://user:password@host@evil.com",
  ])("but not where no query comes first: %s", (text) => {
    expect(holdsCredentialValue(text)).toBe(true);
  });

  // Only a placeholder's "@" may end the userinfo early: a password can hold
  // what reads as a host and its query.
  test.each([
    [j("s3cr3t@h#f=", "Q9zLm2Kp"), "db.internal:5432/app"],
    [j("Kd8@local?q=", "9xQ"), "db:5432/app"],
    [j("@db?x=", "Zx9vQ2wE77k"), "db.internal:5432/app"],
    [j("Zx9v", "Q2wE77"), "db?to=me@x.org"],
  ])("a password is replaced to the last @: %s", (password, host) => {
    const text = `postgres://app:${password}@${host}`;
    // The last "@" of the address ends what is replaced.
    const expected = `postgres://app:<redacted>@${text.split("@").at(-1)}`;

    expect(holdsCredentialValue(text)).toBe(true);
    expect(retried(text)).toBe(expected);
    expect(printed(text)).toBe(expected);
    expect(holdsCredentialValue(expected)).toBe(false);
  });

  test.each([
    "https://user:pass@P@ssw0rd@host",
    "https://user:pass@host:x?to=me@x.org",
    "https://user:pass@host?me@x.org",
  ])("a placeholder needs a named query to be one: %s", (text) => {
    expect(holdsCredentialValue(text)).toBe(true);
  });
});

describe("a message loses the whole word that holds a value", () => {
  const printed = (text: string) =>
    redactCredentialValues(text, "<redacted>", "text");

  test.each([
    [j("token=!Yak3X1aG|{=L", "'g+g+X7w"), "token=<redacted>"],
    [j("secret=Ab3dE5`gH7j", "K9mN1p"), "secret=<redacted>"],
  ])("%s", (text, expected) => {
    expect(printed(`has: ${text} set`)).toBe(`has: ${expected} set`);
  });

  test("up to the end of its line where a quote does not close", () => {
    expect(printed(`a password="${PASSWORD} b\nnext line`)).toBe(
      'a password="<redacted>\nnext line',
    );
    expect(printed(`a password="${PASSWORD} b`)).toBe('a password="<redacted>');
  });

  test("a parameter of a query ends where the next one starts", () => {
    expect(printed(`go ?db_password=${PASSWORD}'x&page=2 now`)).toBe(
      "go ?db_password=<redacted>&page=2 now",
    );
  });

  test("an issued key in a path keeps the rest of the name", () => {
    // A long key is also a random run, whose word goes as any other does.
    expect(printed(`.kb/facts/FACT-${KEY}.md`)).toBe(
      ".kb/facts/FACT-<redacted>.md",
    );
    const long = j("ghp_", RANDOM);
    expect(printed(`see FACT-${long}.md`)).toBe("see <redacted>.md");
    expect(printed(`token=${KEY}'tail now`)).toBe("token=<redacted> now");
  });

  test("a report loses it in every string and name", () => {
    expect(
      redactCredentialValues(
        { [`token=${PASSWORD}`]: [`password=${PASSWORD}`, 1, null] },
        "<redacted>",
        "text",
      ),
    ).toEqual({ "<redacted>": ["password=<redacted>", 1, null] });
  });
});

describe("a copy of a value that text was glued to", () => {
  const copyOf = (first: string, second: string) =>
    (
      redactCredentialValues(
        [first, second],
        "<redacted>",
        "values",
      ) as string[]
    )[1];

  test.each([
    `password=${PASSWORD}…`,
    `token=${PASSWORD}，然后`,
    `apiKey=${PASSWORD}&next=1`,
    `api_key=«${PASSWORD}»`,
  ])("is replaced: %s", (first) => {
    expect(copyOf(first, `Rotate ${PASSWORD} monthly.`)).toBe(
      "Rotate <redacted> monthly.",
    );
  });

  test("a word in front of the glued text is left", () => {
    expect(copyOf("password=correct…horse42", "a correct answer")).toBe(
      "a correct answer",
    );
    expect(copyOf("password=123456…abc789", "row 123456 of it")).toBe(
      "row 123456 of it",
    );
  });
});

describe("the mark that ends a value", () => {
  const V = PASSWORD;
  const retried = (text: string) =>
    redactCredentialValues(text, "<redacted>", "values");

  test.each([
    [`PGPASSWORD=${V}; the`, "PGPASSWORD=<redacted>; the"],
    [`token=${V}, then`, "token=<redacted>, then"],
    [`(PGPASSWORD=${V}) then`, "(PGPASSWORD=<redacted>) then"],
    [`(PGPASSWORD=${V}); then`, "(PGPASSWORD=<redacted>); then"],
    [`foo('${KEY}', 1)`, "foo('<redacted>', 1)"],
    [`x = ['${KEY}']`, "x = ['<redacted>']"],
    [`run(token=${V}) now`, "<redacted> now"],
    [`see ((${KEY}) end`, "see <redacted> end"],
    [`password=${V}) end`, "password=<redacted> end"],
    [`password=${V};;. end`, "password=<redacted> end"],
  ])("%s", (text, expected) => {
    expect(retried(text)).toBe(expected);
  });
});

describe("the edges of where a value and its copy end", () => {
  const V = PASSWORD;
  const retried = (text: string) =>
    redactCredentialValues(text, "<redacted>", "values");
  const copyOf = (first: string, second: string) =>
    (
      redactCredentialValues(
        [first, second],
        "<redacted>",
        "values",
      ) as string[]
    )[1];

  // Where the quote's end cannot be told, the whole of what it opened is
  // still what a copy is looked for by.
  test.each([`${V} tail`, "Zx9v.Q2;wE77 tail", `${V}*tail`])(
    "a quoted value is copied as written: %s",
    (value) => {
      expect(copyOf(`password="${value}"x`, `use ${value} here`)).toBe(
        "use <redacted> here",
      );
    },
  );

  test("an @ behind the path is not read for a query further on", () => {
    expect(retried(`https://ci:${V}@h/me@x.org and @db?x=1`)).toBe(
      "<redacted> and @db?x=1",
    );
  });

  test.each([
    [`(PGPASSWORD=${V}) (a`, "(PGPASSWORD=<redacted>) (a"],
    [`password=${V}) (a`, "password=<redacted> (a"],
  ])("a bracket is judged by what stands before it: %s", (text, expected) => {
    expect(retried(text)).toBe(expected);
  });

  test.each([`password=««${V}»»`, `password=${V}…abc`])(
    "the marks around a copy's value are no part of it: %s",
    (first) => {
      expect(copyOf(first, `Rotate ${V} monthly.`)).toBe(
        "Rotate <redacted> monthly.",
      );
    },
  );
});

describe("the edges of a message's words", () => {
  const V = PASSWORD;
  const printed = (text: string) =>
    redactCredentialValues(text, "<redacted>", "text");

  test("a value whose end cannot be told goes to the end of a last line", () => {
    expect(printed(`a password="${V}"tail and more`)).toBe(
      'a password="<redacted>',
    );
  });

  test("a long run after an issued key is found where it stands", () => {
    expect(printed(`sent ${KEY} and then ${RANDOM}!tail end`)).toBe(
      "sent <redacted> and then <redacted> end",
    );
  });

  test("only a quote that opens an argument is read as one", () => {
    expect(printed(`see f("a",x'${RANDOM}') end`)).toBe("see <redacted> end");
  });

  test('a ")" is judged also where a mark follows it', () => {
    expect(printed(`password=${V}); end`)).toBe("password=<redacted> end");
  });
});

describe("the copies of a value in a retry", () => {
  const retried = (value: string) =>
    redactCredentialValues(
      {
        link: `postgres://admin:${value}@db.local/app`,
        surplus: `use ${value} now`,
      },
      "<redacted>",
      "values",
    ) as { link: string; surplus: string };

  test.each(["postgres", "Database"])(
    "stay when the value is one ordinary word: %s",
    (value) => {
      const sent = retried(value);
      expect(sent.link).toBe("postgres://admin:<redacted>@db.local/app");
      expect(sent.surplus).toBe(`use ${value} now`);
    },
  );

  // Made of two halves, so the file itself holds no secret.
  test.each([
    ["1abc", "defgh"],
    ["pa55", "word"],
    ["Post", "Gres9"],
  ])("are replaced for %s%s", (head, tail) => {
    expect(retried(head + tail).surplus).toBe("use <redacted> now");
  });
});

describe("a value with text glued to it", () => {
  // Made of halves, so the file itself holds no secret.
  const retried = (value: string) =>
    redactCredentialValues(
      {
        link: `https://admin:${value}…@h.local/`,
        surplus: `use ${value} now`,
      },
      "<redacted>",
      "values",
    ) as { surplus: string };

  test("is looked for without it when what is left has letters and digits", () => {
    expect(retried(["Deploy", "Key42x"].join("")).surplus).toBe(
      "use <redacted> now",
    );
  });

  test("leaves the word in front of it when that has no digit", () => {
    const word = ["Deploy", "Keyword"].join("");
    expect(retried(word).surplus).toBe(`use ${word} now`);
  });
});

describe("redacting copies of values read elsewhere", () => {
  const value = ["Zq7", "Kd11e"].join("");
  const values = new Set([value]);
  const quote = (text: string, quoted: number) =>
    redactCredentialValues(text, "<r>", { values, quoted });

  test("quotes no more than the length asked for", () => {
    expect(quote("plain words here", 5)).toBe("plain");
  });

  test("replaces a copy that the cut runs through up to the cut", () => {
    expect(quote(`ab ${value} tail`, 6)).toBe("ab <r>");
  });

  test("replaces a whole copy before the cut and keeps what follows it", () => {
    expect(quote(`a ${value} b and more`, 14)).toBe("a <r> b a");
    expect(quote(`x${value}y`, 100)).toBe("x<r>y");
  });

  test("ignores a copy that starts at or after the cut", () => {
    expect(quote(`abc${value}`, 3)).toBe("abc");
    expect(quote(`abcdef ${value}`, 3)).toBe("abc");
  });

  test("replaces copies in names and values, and keeps two names two", () => {
    expect(
      redactCredentialValues(
        { [`a${value}`]: [`b${value}`, 7], "a<r>": "kept" },
        "<r>",
        { values },
      ),
    ).toEqual({ "a<r>": ["b<r>", 7], "a<r> 2": "kept" });
  });
});
