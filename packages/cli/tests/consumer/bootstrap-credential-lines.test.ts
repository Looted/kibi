// executable_for TEST-bootstrap-credential-lines
import { afterEach, describe, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

let ws: ConsumerWorkspace | undefined;
afterEach(() => {
  ws?.cleanup();
  ws = undefined;
});

/** The `plan-bootstrap` answer for a repository that holds one document. */
function planFor(lines: readonly string[]): Json {
  ws = createConsumerWorkspace("kibi-bootstrap-credential-");
  ws.write("docs/operations.md", lines.join("\n"));
  ws.git("add", ".");
  ws.git("commit", "-m", "Add the operations notes");
  ws.sync();
  const result = ws.json(["plan-bootstrap"], {});
  expect(result.status).toBe("success");
  return result.data as Json;
}

const writes = (data: Json): string =>
  JSON.stringify((data.plan as Json).actions ?? data.candidates);

describe("kibi plan-bootstrap and documentation that holds credentials", () => {
  test("plans no fact from a line that writes out a credential", () => {
    const data = planFor([
      "# Operations",
      "",
      "The admin console password must be Zx9vQ2wE77.",
      "The staging login must be login = probeadmin.",
      "",
      "## Notes about password Qq12345678x",
      "",
      "## ADR decision: admin password = Hh7788zzKK",
      "",
    ]);

    const answer = JSON.stringify(data);
    for (const secret of [
      "Zx9vQ2wE77",
      "probeadmin",
      "Qq12345678x",
      "Hh7788zzKK",
    ])
      expect(answer).not.toContain(secret);
    expect(data.suppressedCandidates).toEqual(
      [3, 4, 6, 8].map((line) => ({
        candidateId: "",
        sourcePath: `docs/operations.md#L${line}`,
        entityType: "",
        reason: "credential_like",
      })),
    );
  });

  test("still plans facts from a line that writes no credential", () => {
    const data = planFor([
      "# Operations",
      "",
      "Audit invoices must be retained for 365 days.",
      "",
    ]);

    expect(writes(data)).toContain("Audit invoices must be retained");
    expect(data.suppressedCandidates).toEqual([]);
  });

  test("withholds a credential written as a requirement", () => {
    const written = [
      ["The password must be tiger for the demo.", "tiger"],
      ['The shared password must be "letmein".', "letmein"],
      ["The SSH passphrase must be opensesame.", "opensesame"],
      [
        "The password for the staging DB must be `blue-elephant-42`.",
        "blue-elephant-42",
      ],
      [
        "The admin account must use the password correcthorsebattery.",
        "correcthorsebattery",
      ],
      [
        "The password, which must stay private, is OrangeJuice99.",
        "OrangeJuice99",
      ],
      ["The default credentials should be admin/admin123.", "admin123"],
      ["Users should log in with admin / hunter2.", "hunter2"],
      [
        "The webhook signing secret should be whsec_a8f7c6d5e4b3.",
        "whsec_a8f7c6d5e4b3",
      ],
      ["The PIN must be 4821.", "4821"],
      ["The API token must be abcdefghij for the sandbox.", "abcdefghij"],
      [
        "The service must authenticate with Bearer 9f8e7d6c5b4a3210ffee.",
        "9f8e7d6c5b4a3210ffee",
      ],
      [
        "The aws secret access key should be wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY.",
        "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
      ],
      ["## Admin login admin pa55word", "pa55word"],
    ] as const;
    const data = planFor([
      "# Operations",
      "",
      ...written.map(([line]) => line),
    ]);

    const answer = JSON.stringify(data);
    for (const [, secret] of written) expect(answer).not.toContain(secret);
    expect(
      (data.suppressedCandidates as Json[]).map((entry) => entry.sourcePath),
    ).toEqual(written.map((_, index) => `docs/operations.md#L${index + 3}`));
  });

  test("plans security rules that name an algorithm or an ordinary key", () => {
    const rules = [
      "The signing key must be Ed25519.",
      "The cache key must be sha256 of the URL.",
      "The token must be base64url encoded.",
      "The key must be RSA4096 or larger.",
      "The encryption key must be AES256.",
      "Session tokens should be argon2id hashed.",
      "The token must be Base64Url.",
      "The secret key must be ed25519 keys.",
      "The partition key must be tenant42.",
    ];
    const data = planFor(["# Crypto", "", ...rules]);

    // A rule with no strict reading is named in a diagnostic for authoring.
    const answer = JSON.stringify(data);
    for (const rule of rules) expect(answer).toContain(rule.slice(0, -1));
    expect(data.suppressedCandidates).toEqual([]);
  });
});
