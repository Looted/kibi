/*
 * A predicate fact's canonical_key, through the real CLI.
 */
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

describe("predicate fact keys through the real CLI", () => {
  test("kb_upsert refuses a predicate key that its name and arguments do not give", () => {
    const workspace = createConsumerWorkspace("kibi-predicate-keys-");
    ws = workspace;
    const fact = {
      type: "fact",
      id: "FACT-AUTHENTICATED",
      properties: {
        title: "Ann is authenticated",
        status: "active",
        fact_kind: "predicate",
        predicate_name: "authenticated",
        predicate_args: ["ann"],
        polarity: "deny",
        canonical_key: "authenticated(ann)#deny",
      },
    };

    const refused = workspace.json(["upsert"], fact);
    expect(refused.status).toBe("error");
    expect(
      String((refused as { error?: { message?: string } }).error?.message),
    ).toContain("canonical_key must equal authenticated(ann)");
    const [retry] = refused.nextActions as Json[];
    expect(retry).toMatchObject({
      operation: "kb_upsert",
      input: { properties: { canonical_key: "authenticated(ann)" } },
    });

    const { canonical_key: _sent, ...keyless } = fact.properties;
    const written = workspace.json(["upsert"], {
      ...fact,
      properties: keyless,
    });
    expect(written.status, JSON.stringify(written)).toBe("success");
  }, 180_000);
});
