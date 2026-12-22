import { afterAll, describe, expect, test } from "bun:test";
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  statSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseCorpusFile, restoreScenario } from "../helpers/upgrade-corpus.js";
import {
  Harness,
  catalog,
  packageNames,
  printedPackages,
} from "./self-consistency-harness.js";
import { INTAKE, defineWriteScenarios } from "./self-consistency-scenarios.js";
import {
  type ConsumerWorkspace,
  consumerWorkspaceAt,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * Self-consistency: what Kibi writes and what it says is run against Kibi.
 *
 * Every operation of the catalog is driven through its public CLI route from
 * a seed workspace, and two properties are checked without any per-operation
 * code (the harness is `self-consistency-harness.ts`):
 *
 * - P1: after a successful write, `kibi check` and the staged gate report no
 *   finding the write itself caused.
 * - P2: every `nextActions[].input`, "Corrected input" and printed command a
 *   result carries is executed in the state that produced it, is not refused
 *   with the error it answers, and names only commands and packages that
 *   exist.
 *
 * The operations come from the catalog. A write operation without a scenario
 * fails the suite, so a new one cannot ship unchecked. This file runs the
 * scenarios at the conventional workspace; `self-consistency-variations.test.ts`
 * runs them where the workspace is not conventional.
 */

const run = defineWriteScenarios({
  seed: "ledger",
  prefix: "kibi-self-consistency-",
});

describe("refusals of every operation", () => {
  test("empty input to each write operation, and what the refusal offers", () => {
    // Refusals of the operations that write: the ones whose retry matters.
    for (const spec of catalog.filter((entry) => entry.writes))
      run.harness().call(`${spec.name} refusal`, spec.name, {});
    run.expectClean();
  }, 300_000);
});

/** Text and JSON every read route of a workspace prints, run through P2. */
function readRoutes(harness: Harness, label: string): void {
  for (const args of [
    ["status"],
    ["check"],
    ["sync"],
    ["doctor"],
    ["migrate", "--yes"],
  ]) {
    const run = harness.ws.kibi(args);
    harness.inspectText(
      `${label} kibi ${args.join(" ")}`,
      `${run.stdout}\n${run.stderr}`,
    );
  }
  for (const [operation, input] of [
    ["kb_status", {}],
    ["kb_search", { query: "which rule governs intake of mail" }],
  ] as const)
    harness.call(`${label} ${operation}`, operation, input);
}

describe("fixes printed for an upgraded and a quarantined workspace", () => {
  const roots: ConsumerWorkspace[] = [];
  afterAll(() => {
    for (const workspace of roots) workspace.cleanup();
  });

  for (const [file, scenarioName] of [
    ["0.19.0.json", "legacy-committed"],
    ["2.47.1.json", "untracked-authored"],
  ] as const) {
    test(`a knowledge base written by ${file}, scenario ${scenarioName}`, () => {
      const corpus = parseCorpusFile(
        readFileSync(
          path.resolve(import.meta.dir, "../fixtures/upgrade-corpus", file),
          "utf8",
        ),
      );
      const root = realpathSync(
        mkdtempSync(path.join(os.tmpdir(), "kibi-self-consistency-upgrade-")),
      );
      restoreScenario(corpus, scenarioName, root);
      const upgraded = consumerWorkspaceAt(root);
      roots.push(upgraded);
      readRoutes(
        new Harness(upgraded, { catalog }, `upgrade ${file}`).adopt(
          run.harness(),
        ),
        `${file}/${scenarioName}`,
      );
      run.expectClean();
    }, 300_000);
  }

  test("a source with invalid front matter is quarantined", () => {
    const quarantined = createConsumerWorkspace(
      "kibi-self-consistency-quarantine-",
    );
    roots.push(quarantined);
    quarantined.write("src/intake.ts", INTAKE);
    quarantined.write(
      ".kb/requirements/REQ-intake-broken.md",
      "---\nid: REQ-intake-broken\ntitle: [unclosed\nstatus: open\n---\nIntake mail is accepted only from allowed senders.\n",
    );
    quarantined.git("add", "-A");
    readRoutes(
      new Harness(quarantined, { catalog }, "quarantine").adopt(run.harness()),
      "quarantine",
    );
    run.expectClean();
  }, 300_000);
});

describe("the detectors detect", () => {
  test("a command, a package and an operation that do not exist are reported", () => {
    const probe = new Harness(run.workspace(), { catalog }, "detectors");
    probe.inspectText(
      "text",
      "Run `kibi frobnicate --now`, or `npm i -g kibi-mcp`, or `kibi supersede --nope-not-a-subcommand`.",
    );
    probe.inspect("result", {
      operation: "kb_check",
      input: {},
      result: {
        status: "success",
        nextActions: [
          { operation: "kb_does_not_exist", input: { a: 1 }, required: true },
        ],
      },
    });
    const text = probe.failures.join("\n");
    expect(text).toContain("names the kibi command frobnicate");
    expect(text).toContain("kibi-mcp, which is not a package");
    expect(text).toContain("kb_does_not_exist, which is not an operation");
  });
});

describe("printed text names things that exist", () => {
  test("install and run instructions in the product's own source", () => {
    const known = packageNames();
    const problems: string[] = [];
    const walk = (directory: string): void => {
      for (const name of readdirSync(directory)) {
        if (["node_modules", "dist", "tests", "build"].includes(name)) continue;
        const file = path.join(directory, name);
        if (statSync(file).isDirectory()) walk(file);
        else if (/\.(?:ts|md)$/.test(name) && !/\.test\./.test(name)) {
          for (const pkg of printedPackages(readFileSync(file, "utf8")))
            if (
              !known.has(pkg) &&
              !/^(kibi|npm|bun|node|tsx|typescript|and|cache|install|add)$/.test(
                pkg,
              )
            )
              problems.push(`${path.relative(process.cwd(), file)}: ${pkg}`);
        }
      }
    };
    walk(path.resolve(import.meta.dir, "../../src"));
    expect(problems.join("\n") || "none").toBe("none");
  });
});

describe("the harness closes its own loop", () => {
  test("every write operation had a scenario and ran", () => {
    const writes = catalog
      .filter((spec) => spec.writes)
      .map((spec) => spec.name);
    const uncovered = writes.filter(
      (name) =>
        !run.operations.has(name) || !run.harness().operationsCalled.has(name),
    );
    expect(
      uncovered,
      `write operations without a scenario: ${uncovered.join(", ")}`,
    ).toEqual([]);
  });

  test("the run reports what it covered", () => {
    for (const line of run.harness().tolerated)
      console.log(`tolerated: ${line}`);
    console.log(
      `self-consistency: ${run.harness().operationsCalled.size} operations called, ${run.harness().counts.actions} offered actions, ${run.harness().counts.commands} printed commands and ${run.harness().counts.packages} printed package names checked, ${run.harness().replayCount} replays,; ms in routes ${run.harness().spent.routes}, P1 ${run.harness().spent.p1}, replays ${run.harness().spent.replays}`,
    );
  });
});
