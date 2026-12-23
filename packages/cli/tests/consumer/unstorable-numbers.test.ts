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

test.each([
  ["value_number", "number", "1e999"],
  ["value_int", "int", "1e999"],
  ["value_int", "int", "1e21"],
  ["value_int", "int", "-9007199254740993"],
])("upsert refuses %s (%s) %s as not retryable", (field, type, literal) => {
  const ws = createConsumerWorkspace("kibi-unstorable-upsert-");
  workspace = ws;
  ws.write("payload.json", payload(field, type, literal));

  const run = ws.kibi(["upsert", "--input", "payload.json"]);

  expect(run.status).not.toBe(0);
  expect(JSON.parse(run.stdout).error).toMatchObject({ retryable: false });
});
