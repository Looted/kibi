import { afterEach, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  type ConsumerWorkspace,
  KIBI_CLI,
  createConsumerWorkspace,
  doc,
} from "./workspace.js";

/**
 * A receipt stays current only while everything it was proven on is
 * unchanged: the files the proved code imports or reads, ignored ones
 * included, and the steps the test declares.
 */

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

const TEST = "TEST-env-names";
const CERTIFICATES = pathToFileURL(
  join(KIBI_CLI, "../../dist/public/proof-certificates.js"),
).href;

const PROOF = `import { exhaustiveCertificate, writeCodeCertificate } from ${JSON.stringify(CERTIFICATES)};
import { ENV } from "../src/env.mjs";
export function envProof() {}
writeCodeCertificate(await exhaustiveCertificate({
  testId: ${JSON.stringify(TEST)},
  domain: { symbolId: "SYM-env", members: ENV },
  check: () => {},
}));
`;

const STEPS = `${JSON.stringify({
  test_id: TEST,
  steps: [["node", "scripts/prove-env.mjs"]],
})}\n`;

const FILES: Readonly<Record<string, string>> = {
  // env.mjs imports barrel.mjs, which only re-exports names.mjs.
  "src/env.mjs": `import { readFileSync } from "node:fs";
import { NAMES } from "./barrel.mjs";
import { LOCAL } from "./local.mjs";
const extra = JSON.parse(readFileSync(new URL("./extra.json", import.meta.url), "utf8"));
export const ENV = [...NAMES, ...LOCAL, ...extra];
`,
  "src/barrel.mjs": `export * from "./names.mjs";\n`,
  "src/names.mjs": `export const NAMES = ["a", "b", "c"];\n`,
  "src/local.mjs": "export const LOCAL = [];\n",
  "src/extra.json": "[]\n",
};

function seed(ws: ConsumerWorkspace): void {
  for (const [file, content] of Object.entries(FILES)) ws.write(file, content);
  ws.write(".gitignore", "src/local.mjs\n");
  ws.write("scripts/prove-env.mjs", PROOF);
  ws.write(`proof/steps/${TEST}.json`, STEPS);
  ws.write(
    ".kb/symbols.yaml",
    [
      "symbols:",
      "  - id: SYM-env",
      "    title: ENV",
      "    sourceFile: src/env.mjs",
      "    symbol_role: behavioral",
      "    relationships:",
      "      - type: covered_by",
      `        target: ${TEST}`,
      "  - id: SYM-env-test",
      "    title: envProof",
      "    sourceFile: scripts/prove-env.mjs",
      "    symbol_role: behavioral",
      "    relationships:",
      "      - type: executable_for",
      `        target: ${TEST}`,
      "",
    ].join("\n"),
  );
  ws.write(
    `.kb/tests/${TEST}.md`,
    doc(
      `
id: ${TEST}
title: Every environment name is checked
type: test
status: passing
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: env-proof
  kind: exhaustive
  domain_source:
    symbol_id: SYM-env
  required_proofs:
    - symbol_id: SYM-env-test
      target: default
  success_policy: all_required_first_attempt
`,
      "Checks every environment name.",
    ),
  );
  ws.write(
    ".kb/proof/integrations.json",
    `${JSON.stringify({
      version: "kibi.proof-integration.v1",
      integrations: [
        {
          id: "env-proof",
          producer: "command",
          command: ["node", KIBI_CLI, "proof", "run-steps"],
          targets: ["default"],
        },
      ],
    })}\n`,
  );
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", "env");
  ws.sync();
}

function stale(ws: ConsumerWorkspace): boolean {
  const run = ws.kibi(["prove", "--all", "--stale", "--list"]);
  expect({ status: run.status, stderr: run.stderr }).toMatchObject({
    status: 0,
  });
  return run.stdout.includes(TEST);
}

function proven(): ConsumerWorkspace {
  const ws = createConsumerWorkspace("kibi-proof-staleness-");
  workspace = ws;
  seed(ws);
  const run = ws.kibi(["prove", "--all"]);
  expect({ status: run.status, stderr: run.stderr }).toMatchObject({
    status: 0,
  });
  expect(stale(ws)).toBe(false);
  return ws;
}

describe("a receipt goes stale when what it was proven on changes", () => {
  test("a file the proved code imports or reads changes, ignored ones included", () => {
    const ws = proven();
    const edits: Readonly<Record<string, string>> = {
      "src/names.mjs": `export const NAMES = ["a", "b", "c", "d"];\n`,
      "src/barrel.mjs": `export * from "./names.mjs";\n// moved\n`,
      "src/local.mjs": `export const LOCAL = ["d"];\n`,
      "src/extra.json": `["d"]\n`,
    };
    for (const [file, content] of Object.entries(edits)) {
      ws.write(file, content);
      expect({ file, stale: stale(ws) }).toEqual({ file, stale: true });
      ws.write(file, FILES[file] as string);
      expect({ file, stale: stale(ws) }).toEqual({ file, stale: false });
    }
  }, 120_000);

  test("the test's proof steps change", () => {
    const ws = proven();
    ws.write(
      `proof/steps/${TEST}.json`,
      `${JSON.stringify({ test_id: TEST, steps: [["node", "--version"]] })}\n`,
    );
    expect(stale(ws)).toBe(true);
    // Only the steps count, not how the file is written.
    ws.write(
      `proof/steps/${TEST}.json`,
      `${JSON.stringify(JSON.parse(STEPS), null, 2)}\n`,
    );
    expect(stale(ws)).toBe(false);
  }, 60_000);
});
