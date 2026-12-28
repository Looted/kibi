/**
 * A password that is one of Kibi's own words changes nothing else of an
 * answer: it is asked of every operation, in each of its texts.
 */

import { describe, expect, test } from "bun:test";

import { loadOperationSpec } from "../../src/cli-operation-loader.js";
import { OPERATION_DATA_SCHEMAS } from "../../src/public/operations/contracts.js";
import type { OperationName } from "../../src/public/operations/types.js";
import {
  type Input,
  WRITES,
  answer,
  useWorkspace,
} from "./secret-echo-calls.js";

useWorkspace();

/** Words of Kibi's own answers, each a password someone may well have. */
const WEAK = ["postgres", "status", "data", "success", "title"];
const address = (word: string) => `postgres://postgres:${word}@localhost/app`;

/** The calls that carry an address: every operation, in each of its texts. */
async function carrying(): Promise<
  (readonly [string, OperationName, (url: string) => Input])[]
> {
  const calls: (readonly [string, OperationName, (url: string) => Input])[] =
    [];
  const why = (url: string) => `why does the pool use ${url}`;
  for (const name of Object.keys(OPERATION_DATA_SCHEMAS) as OperationName[]) {
    // The one operation that reaches another machine is left out.
    if (name === "kb_sparql_remote") continue;
    const spec = await loadOperationSpec(name).catch(() => undefined);
    const fields = (spec?.businessInputSchema.properties ?? {}) as Record<
      string,
      { type?: string }
    >;
    for (const [field, { type }] of Object.entries(fields)) {
      if (type === "string" || type === "array")
        calls.push([
          `${name} with it in ${field}`,
          name,
          (url) => ({ [field]: type === "string" ? why(url) : [why(url)] }),
        ]);
    }
    const write = WRITES[name];
    if (spec && write)
      calls.push([
        `${name} refused for an unknown field`,
        name,
        (url) => ({ ...write.base, [write.declared]: why(url), extra: 1 }),
      ]);
  }
  calls.push([
    "kb_upsert of the requirement the word names",
    "kb_upsert",
    (url) => ({
      type: "req",
      id: "REQ-postgres-pool",
      why: "w",
      properties: {
        title: `Connect with ${url}`,
        source: "docs/postgres.md",
      },
      extra: 1,
    }),
  ]);
  return calls;
}

/** An answer without what differs between any two calls, or the password. */
function comparable(said: string, word: string): string {
  return (
    said
      .replaceAll(`:${word}@localhost`, ":<p>@localhost")
      .replaceAll(":<redacted>@localhost", ":<p>@localhost")
      .replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, "<time>")
      .replace(/generation-[\d-]+(:\d+)?/g, "<generation>")
      .replace(
        /((?:duration|elapsed|took|latency)[A-Za-z_]*\\*":\s*)[\d.]+/gi,
        "$1<n>",
      )
      .replace(/(request_?id\\*":\s*\\*")[^"\\]+/gi, "$1<id>")
      .replace(/\b[0-9a-f]{32,64}\b/g, "<hash>")
      // Ids made from the text of the call, and what a search finds of it.
      .replace(/(CLAIM|FACT-OBS)-[0-9A-F]{16}/g, "$1")
      .replace(/(end\\*":)\d+/g, "$1<n>")
      // A subject's name spelled from the text holds the word as the text does.
      .replaceAll(`postgres_postgres_${word}_localhost`, "<address>")
      .replace(/repair-plan-[0-9a-f]+/g, "<plan>")
      .replace(/(coverage|uncoveredTerms|weak)\\*":(\[[^\]]*\]|[\w.]+)/g, "$1")
      .replace(/((?:bytes|chars|length|size)[A-Za-z_]*\\*":\s*)\d+/gi, "$1<n>")
  );
}

const CARRYING = await carrying();

describe("an ordinary word given as a password", () => {
  const references = new Map<string, Promise<string>>();

  test.each(CARRYING)(
    "changes nothing else of the answer: %s",
    async (label, operation, input) => {
      const asked = async (word: string) =>
        comparable(
          await answer(operation, input(address(word)), { echoes: true }),
          word,
        );
      // The first call may still be settling the store.
      let reference = references.get(label);
      if (!reference) {
        await asked("quagga");
        reference = asked("quagga");
        references.set(label, reference);
      }
      const expected = await reference;
      for (const word of WEAK) expect(await asked(word)).toBe(expected);
    },
    60_000,
  );
});
