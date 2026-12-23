import { afterEach, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  createConsumerWorkspace,
  doc,
} from "./workspace.js";

/** A number the store cannot hold is refused before anything is written. */

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

// Written out, since JSON.stringify turns an infinity into null.
const payload = (field: string, type: string, literal: string): string =>
  `{"type":"fact","id":"FACT-n","properties":{"title":"n","status":"active","fact_kind":"property_value","subject_key":"a.b","property_key":"c","operator":"eq","value_type":"${type}","${field}":${literal}}}`;

for (const [field, type, literal] of [
  ["value_number", "number", "1e999"],
  ["value_int", "int", "1e999"],
  ["value_int", "int", "1e21"],
  ["value_int", "int", "-9007199254740993"],
] as const) {
  test(`upsert refuses ${field} (${type}) ${literal} as not retryable`, () => {
    const ws = createConsumerWorkspace("kibi-unstorable-upsert-");
    workspace = ws;
    ws.write("payload.json", payload(field, type, literal));

    const run = ws.kibi(["upsert", "--input", "payload.json"]);

    expect(run.status).not.toBe(0);
    const { error } = JSON.parse(run.stdout);
    expect(error).toMatchObject({ retryable: false });
    expect(error.message).toContain(`${field} must be a`);
  });
}

test("sync quarantines a source holding an unsafe integer and compiles the rest", () => {
  const ws = createConsumerWorkspace("kibi-unstorable-sync-");
  workspace = ws;
  for (const [id, value] of [
    ["FACT-huge", "1e21"],
    ["FACT-safe", "9007199254740991"],
  ]) {
    ws.write(
      `.kb/facts/${id}.md`,
      doc(
        `id: ${id}\ntitle: ${id}\nstatus: active\nfact_kind: property_value\nsubject_key: a.b\nproperty_key: ${id}\noperator: eq\nvalue_type: int\nvalue_int: ${value}`,
      ),
    );
  }
  ws.stage();

  const sync = ws.kibi(["sync"]);

  expect(sync.status).toBe(0);
  expect(sync.stdout + sync.stderr).toContain(
    "value_int must be a safe integer",
  );
  const found = ws.json(["query", "fact", "--format", "json"]);
  expect(JSON.stringify(found)).toContain("FACT-safe");
  expect(JSON.stringify(found)).not.toContain("FACT-huge");
});
