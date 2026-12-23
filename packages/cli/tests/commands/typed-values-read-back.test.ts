import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { isolatedCliSandboxEnv } from "../helpers/isolated-env.js";
import {
  type ParityWorkspace,
  createParityWorkspace,
} from "../parity/helpers.js";

const kibiBin = fileURLToPath(new URL("../../bin/kibi", import.meta.url));

let workspace: ParityWorkspace;

function kibi(args: readonly string[], input?: Record<string, unknown>) {
  const result = spawnSync("bun", ["run", kibiBin, ...args], {
    cwd: workspace.root,
    env: isolatedCliSandboxEnv({ KIBI_WORKSPACE: workspace.root }),
    encoding: "utf8",
    input: input === undefined ? "" : JSON.stringify(input),
  });
  return {
    exitCode: result.status,
    output: `${result.stdout}\n${result.stderr}`,
    stdout: result.stdout,
  };
}

function upsertFact(id: string, properties: Record<string, unknown>): void {
  const written = kibi(["upsert", "--input", "-"], {
    type: "fact",
    id,
    properties: {
      status: "active",
      fact_kind: "property_value",
      subject_key: "cart.limit",
      operator: "eq",
      ...properties,
    },
  });
  expect(written.exitCode, written.output).toBe(0);
}

function queried(id: string): Record<string, unknown> | undefined {
  const { stdout } = kibi(["query", "--input", "-"], { id });
  const data = JSON.parse(stdout).data as {
    entities: Array<Record<string, unknown>>;
  };
  return data.entities.find((entity) => entity.id === id);
}

describe("typed values written through the CLI", () => {
  beforeAll(async () => {
    workspace = await createParityWorkspace();
  }, 60_000);

  afterAll(async () => {
    await workspace.cleanup();
  });

  test("negative numbers and bracketed scalar text read back unchanged", () => {
    upsertFact("FACT-negative-int", {
      title: "[a, b]",
      property_key: "cart.limit.min",
      value_type: "int",
      value_int: -1,
    });
    upsertFact("FACT-negative-number", {
      title: "Lowest balance",
      property_key: "cart.balance.min",
      value_type: "number",
      value_number: -2.5,
    });
    upsertFact("FACT-bracketed-string", {
      title: "Label",
      property_key: "cart.label.value",
      value_type: "string",
      value_string: "[draft, final]",
    });

    expect(queried("FACT-negative-int")).toMatchObject({
      title: "[a, b]",
      value_int: -1,
    });
    expect(queried("FACT-negative-number")?.value_number).toBe(-2.5);
    expect(queried("FACT-bracketed-string")?.value_string).toBe(
      "[draft, final]",
    );
  }, 120_000);

  test("sync quarantines a source holding NaN or an infinity and compiles the rest", () => {
    // Its own source, so that the test also passes when it runs alone.
    upsertFact("FACT-finite-number", {
      title: "Highest balance",
      property_key: "cart.balance.max",
      value_type: "number",
      value_number: -3.5,
    });
    const template = readFileSync(
      path.join(workspace.root, ".kb/facts/FACT-finite-number.md"),
      "utf8",
    );
    for (const [id, literal] of [
      ["FACT-not-a-number", ".nan"],
      ["FACT-infinite", "-.inf"],
    ] as const) {
      writeFileSync(
        path.join(workspace.root, `.kb/facts/${id}.md`),
        template
          .replace("id: FACT-finite-number", `id: ${id}`)
          .replace("value_number: -3.5", `value_number: ${literal}`),
      );
    }
    const added = spawnSync("git", ["add", ".kb"], { cwd: workspace.root });
    expect(added.status).toBe(0);

    const synced = kibi(["sync"]);

    expect(synced.output).toContain(
      "value_number must be a finite number, not NaN",
    );
    expect(synced.output).toContain(
      "value_number must be a finite number, not -Infinity",
    );
    expect(queried("FACT-not-a-number")).toBeUndefined();
    expect(queried("FACT-infinite")).toBeUndefined();
    expect(queried("FACT-finite-number")?.value_number).toBe(-3.5);
  }, 120_000);
});
