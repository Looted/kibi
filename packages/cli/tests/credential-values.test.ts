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
    "secret: redacted123",
    "token: xxxx1234",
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
    "subject_key",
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
      "Knowledge write refused (CREDENTIAL_VALUE_IN_KNOWLEDGE): a secret value is written in REQ-a: properties.title. Write <redacted> in its place and keep the real value outside the knowledge base, then send the write again. Nothing was written.",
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
      "'<redacted>' and <redacted> at https://<redacted>@host/x\n<redacted>",
    );
    const example = `${j("AKIA", "IOSFODNN7EXAMPLE")} token=${PASSWORD}`;
    expect(redactCredentialValues(example, "<redacted>", "text")).toBe(example);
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
          "CREDENTIAL_VALUE_IN_KNOWLEDGE: .kb/facts/a.md: a secret value is written in FACT-a: title, body. Write <redacted> in its place and keep the real value outside the knowledge base, then stage the file again.",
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
  test("replaces a value that only its field's name marks as secret", () => {
    // By itself the value reads as nothing in particular.
    expect(holdsCredentialValue(PASSWORD)).toBe(false);
    expect(
      redactCredentialValues(
        {
          password: PASSWORD,
          db: { token: { value: PASSWORD } },
          api_key: [PASSWORD, "REQ-key-expiry", 7],
          title: PASSWORD,
        },
        "gone",
      ),
    ).toEqual({
      password: "gone",
      db: { token: { value: "gone" } },
      api_key: ["gone", "REQ-key-expiry", 7],
      title: PASSWORD,
    });
  });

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
    const long = `token=${PASSWORD} ${"x".repeat(RETRY_MAX_CHARS)}`;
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

test("replaces a string that holds a value whole, unless it is read as text", () => {
  expect(redactCredentialValues(`see ${KEY} here`, "gone")).toBe("gone");
});
