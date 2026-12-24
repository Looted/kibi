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
});
