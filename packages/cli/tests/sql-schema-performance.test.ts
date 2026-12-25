import { describe, expect, test } from "bun:test";

import { replayMigrations } from "../src/public/sql-schema.js";

describe("reading time", () => {
  // Linear reading takes a few seconds at most; reading that rescans the text
  // or the columns for each row would take many minutes.
  test("is linear in the size of the input", () => {
    const rows = Array.from(
      { length: 60_000 },
      (_, at) => `insert into t values (${at}, 'some text, # and \\\\ here');`,
    ).join("\n");
    const columns = Array.from(
      { length: 8_000 },
      (_, at) => `c${at} int not null`,
    ).join(",\n");
    const started = performance.now();
    const read = replayMigrations([
      ["1.sql", `create table t(${columns});\n${rows}`],
      ["2.sql", `insert into t values ${"(1,'x'),".repeat(400_000)}(2,'y');`],
    ]);
    expect(performance.now() - started).toBeLessThan(60_000);
    expect(Array.isArray(read) && read[0]?.columns.size).toBe(8_000);
  }, 120_000);
});
