import { afterAll, beforeAll, describe, expect, test } from "bun:test";

import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace";

// Built from parts so that no scanner reads this file as holding a password.
const SECRET = ["Zx9vQ2wE", "77kLm"].join("");

let ws: ConsumerWorkspace;

beforeAll(() => {
  ws = createConsumerWorkspace("kibi-engine-input-");
}, 240_000);

afterAll(() => {
  ws.cleanup();
});

/** The JSON result of a route, whether it succeeded or refused. */
function call(route: string, input: Json) {
  const run = ws.kibi([route], { input });
  return {
    status: run.status,
    out: run.stdout,
    result: JSON.parse(run.stdout) as {
      status: string;
      error?: { code: string; message: string; retryable: boolean };
      data?: { entities?: Json[] };
    },
  };
}

function fact(id: string, properties: Json, relationships?: Json[]) {
  return {
    type: "fact",
    id,
    properties: { title: "t", status: "active", ...properties },
    ...(relationships === undefined ? {} : { relationships }),
  };
}

describe("engine input and literals through the CLI", () => {
  test("text shaped like a typed literal reads back as the same text", () => {
    const text = `^^("42", 'http://www.w3.org/2001/XMLSchema#integer')`;
    expect(
      call(
        "upsert",
        fact("FACT-literal", {
          title: text,
          fact_kind: "observation",
          value_string: '"hi"@en',
        }),
      ).result.status,
    ).toBe("success");
    const [entity] = call("query", { id: "FACT-literal" }).result.data
      ?.entities as Json[];
    expect(entity?.title).toBe(text);
    expect(entity?.value_string).toBe('"hi"@en');
  }, 240_000);

  test("an upsert of flow front matter changes only what it changes", () => {
    const stamps =
      "created_at: 2026-01-02T03:04:05+01:00, updated_at: '2026-01-03T04:05:06+02:00'";
    ws.write(
      ".kb/facts/FACT-flow.md",
      `---\n{id: FACT-flow, type: fact, title: Old, status: active, fact_kind: observation, ${stamps}}\n---\n\nWhy it exists.\n`,
    );
    ws.sync();
    expect(
      call("upsert", {
        type: "fact",
        id: "FACT-flow",
        properties: { title: "New" },
      }).result.status,
    ).toBe("success");
    const written = ws.read(".kb/facts/FACT-flow.md");
    expect(written).toStartWith("---\n{id: FACT-flow, type: fact, title: New,");
    expect(written).toContain(stamps);
  }, 240_000);

  test("a key that is not shaped like a key is refused without repeating it", () => {
    const spaced = call(
      "upsert",
      fact("FACT-spaced", {
        fact_kind: "subject",
        subject_key: "billing invoice private-words",
      }),
    );
    expect(spaced.result.error?.message).toContain("'properties.subject_key'");
    expect(spaced.out).not.toContain("private-words");
    expect(spaced.result.error?.code).toBe("VALIDATION_FAILED");
    expect(spaced.status).toBe(2);
    // The schema step refuses these first and offers the call to send again.
    for (const enumField of [{ operator: "nope" }, { value_type: "bogus" }]) {
      const retried = call(
        "upsert",
        fact("FACT-enum", {
          fact_kind: "subject",
          subject_key: "name=private-words",
          property_key: "private words",
          ...enumField,
        }),
      );
      expect(retried.status).toBe(2);
      expect(retried.out).toContain("<fill in subject_key>");
      expect(retried.out).toContain("<fill in property_key>");
      expect(retried.out).not.toContain("private");
    }
    for (const field of ["subject_key", "property_key"]) {
      const secret = call(
        "upsert",
        fact("FACT-secret", {
          fact_kind: "meta",
          [field]: `app.DB_PASSWORD=${SECRET}`,
        }),
      );
      expect(secret.result.error?.code).toBe("CREDENTIAL_VALUE_IN_KNOWLEDGE");
      expect(secret.out).not.toContain(SECRET);
    }
  }, 240_000);

  test("a write the store's rules refuse is a rejection that says which", () => {
    const shapes: Array<[Json, string]> = [
      [{ fact_kind: "subject" }, "requires subject_key"],
      [
        {
          fact_kind: "property_value",
          subject_key: "a.b",
          property_key: "c",
          operator: "includes",
          value_type: "int",
          value_int: 1,
        },
        "operator 'includes' requires value_type 'set'",
      ],
      [
        { fact_kind: "predicate_schema", predicate_name: "p" },
        "Entity validation failed",
      ],
      [
        { fact_kind: "observation", claim_text: "" },
        "claim_key and claim_text go together",
      ],
    ];
    for (const [properties, said] of shapes) {
      const refused = call("upsert", fact("FACT-shape", properties));
      expect(refused.result.error?.message).toContain(said);
      expect(refused.result.error?.retryable).toBe(false);
      // Only the store's own refusal reaches the envelope as invalid input.
      if (properties.fact_kind === "observation") {
        expect(refused.result.error?.code).toBe("VALIDATION_FAILED");
        expect(refused.status).toBe(2);
      }
    }
  }, 240_000);

  test("input checks answer with VALIDATION_FAILED", () => {
    const refused: Array<[string, Json, string]> = [
      ["model", { mode: "requirement" }, "text is required"],
      ["skill", { action: "read" }, "is required when action is read"],
      [
        "apply-plan",
        { approvedPlanHash: "a".repeat(64) },
        "no compiled plan with hash",
      ],
    ];
    for (const [route, input, said] of refused) {
      const answer = call(route, input);
      expect(answer.result.error?.code).toBe("VALIDATION_FAILED");
      expect(answer.result.error?.message).toContain(said);
      expect(answer.status).toBe(2);
    }
  }, 240_000);

  test("a refused entity shape or planned fact is VALIDATION_FAILED", () => {
    const req = (plannedFacts: Json[]) => ({
      type: "req",
      id: "REQ-shape",
      properties: { title: "t", status: "open" },
      plannedFacts,
    });
    const refused: Array<[Json, string]> = [
      [fact("bad id", { fact_kind: "observation" }), "'id' must not contain"],
      [fact("FACT-bare", { fact_kind: "subject" }), "requires subject_key"],
      [req([fact("REQ-shape", {})]), "same id as the payload"],
      [req([fact("FACT-p", { fact_kind: "subject" })]), "requires subject_key"],
      [
        req([
          fact("FACT-p", {
            fact_kind: "subject",
            subject_key: "planned private words",
          }),
        ]),
        "planned fact FACT-p is invalid: 'properties.subject_key'",
      ],
    ];
    for (const [input, said] of refused) {
      const answer = call("upsert", input);
      expect(answer.result.error?.message).toContain(said);
      expect(answer.result.error?.code).toBe("VALIDATION_FAILED");
      expect(answer.result.error?.retryable).toBe(false);
      expect(answer.status).toBe(2);
      expect(answer.out).not.toContain("private");
    }
  }, 240_000);

  test("kb_model screens the keys a claim is given", () => {
    const claim = {
      mode: "requirement",
      text: "Invoices must be kept for 7 days.",
      subjectKey: "billing.invoice",
      propertyKey: "retention_days",
      operator: "eq",
      value: 7,
    };
    for (const field of ["subjectKey", "propertyKey"]) {
      const lines = call("model", { ...claim, [field]: "keep\nprivate words" });
      expect(lines.result.error?.message).toContain(
        `'${field}' must name a key`,
      );
      expect(lines.result.error?.code).toBe("VALIDATION_FAILED");
      expect(lines.status).toBe(2);
      expect(lines.out).not.toContain("private");
      const secret = call("model", {
        ...claim,
        [field]: `app.DB_PASSWORD=${SECRET}`,
      });
      expect(secret.result.error?.code).toBe("CREDENTIAL_VALUE_IN_KNOWLEDGE");
      expect(secret.out).not.toContain(SECRET);
    }
  }, 240_000);

  test("a refused write hides a copy of the secret glued to other text", () => {
    const glued = `old${SECRET}value`;
    const refused = call("upsert", {
      type: "fact",
      id: "FACT-glued",
      properties: {
        title: `DB_PASSWORD=${SECRET}`,
        status: "active",
        [glued]: glued,
      },
      relationships: [{ type: "relates_to", from: "FACT-glued", to: glued }],
    });
    expect(refused.status).not.toBe(0);
    expect(refused.out).toContain("<redacted>");
    expect(refused.out).not.toContain(SECRET);
  }, 240_000);

  test("a warning names a stored malformed key instead of repeating it", () => {
    ws.write(
      ".kb/facts/FACT-old-key.md",
      "---\nid: FACT-old-key\ntype: fact\ntitle: Old\nstatus: active\nfact_kind: subject\nsubject_key: stored private words\ncreated_at: 2026-01-02T03:04:05Z\nupdated_at: 2026-01-02T03:04:05Z\n---\n\nBody.\n",
    );
    ws.sync();
    const updated = call("upsert", {
      type: "fact",
      id: "FACT-old-key",
      properties: { title: "New" },
    });
    expect(updated.result.status).toBe("success");
    expect(updated.out).toContain("the stored subject_key of FACT-old-key");
    expect(updated.out).not.toContain("private words");
  }, 240_000);
});
