import { afterEach, describe, expect, test } from "bun:test";
import { logicSemanticKey, validateLogicIr } from "../../src/logic/ir.js";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
  doc,
} from "./workspace.js";

/**
 * The outcomes a requirement's test plan expects, derived by the built CLI
 * from a KB where a second claim or rule decides what the first one leaves
 * open.
 */

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

type Obligation = {
  predicted: string;
  assumptions?: Json[];
};

// The stable keys Kibi derives from each fact's claim text.
const claimKey: Readonly<Record<string, string>> = {
  "FACT-ceiling": "CLAIM-C88BA829D36EAE0F",
  "FACT-floor": "CLAIM-1A722FDFC1350C13",
  "FACT-permit": "CLAIM-29825CCF2A85D7EA",
  "FACT-forbid": "CLAIM-B73E39C4C71C76EB",
};

function requirement(id: string, links: string): string {
  return doc(`
id: ${id}
title: ${id}
type: req
status: open
priority: must
links:
${links}`);
}

function bound(id: string, operator: string, value: number): string {
  return doc(`
id: ${id}
title: ${id}
type: fact
status: active
fact_kind: property_value
subject_key: upload.batch
property_key: files
operator: ${operator}
value_type: int
value_int: ${value}
claim_key: ${claimKey[id]}
claim_text: ${id}`);
}

const atom = (name: string) => ({
  kind: "atom",
  name,
  args: [{ kind: "var", name: "X", type: "user" }],
});

function rule(
  id: string,
  modality: string,
  body: string,
  exceptions: readonly unknown[] = [],
): string {
  const validated = validateLogicIr({
    version: "kibi.logic.v1",
    kind: "rule",
    modality,
    head: atom("publish"),
    body: atom(body),
    exceptions,
    variables: [{ name: "X", type: "user" }],
  });
  if (!validated.valid || validated.normalized === undefined)
    throw new Error(JSON.stringify(validated.errors));
  return doc(`
id: ${id}
title: ${id}
type: fact
status: active
fact_kind: rule
rule_name: ${id}
rule_schema_id: kibi.logic.v1
rule_hash: ${validated.ruleHash}
semantic_key: ${logicSemanticKey(validated.normalized)}
rule_ir: ${JSON.stringify(validated.normalized)}
claim_key: ${claimKey[id]}
claim_text: ${id}`);
}

function plan(ws: ConsumerWorkspace, id: string): Obligation[] {
  const run = ws.kibi(["testgen", id, "--json", "--limit", "200"]);
  if (run.status !== 0) throw new Error(run.stderr);
  return (JSON.parse(run.stdout) as { obligations: Obligation[] }).obligations;
}

function author(files: Readonly<Record<string, string>>): ConsumerWorkspace {
  const ws = createConsumerWorkspace("kibi-test-plan-outcomes-");
  workspace = ws;
  for (const [file, content] of Object.entries(files)) ws.write(file, content);
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", "base");
  ws.sync();
  const quarantined = (
    ws.json(["check", "--format", "json"]).structuredContent as {
      violations: { rule: string; description: string }[];
    }
  ).violations.filter((v) => v.rule === "source-quarantined");
  expect(quarantined.map((v) => v.description)).toEqual([]);
  return ws;
}

describe("the outcomes a derived test plan expects", () => {
  test("are no success for a value another current requirement refuses", () => {
    const ws = author({
      ".kb/facts/FACT-batch.md": doc(`
id: FACT-batch
title: Upload batch
type: fact
status: active
fact_kind: subject
subject_key: upload.batch`),
      ".kb/facts/FACT-ceiling.md": bound("FACT-ceiling", "lte", 5),
      ".kb/facts/FACT-floor.md": bound("FACT-floor", "gte", 5),
      ".kb/requirements/REQ-ceiling.md": requirement(
        "REQ-ceiling",
        "  - type: constrains\n    target: FACT-batch\n  - type: requires_property\n    target: FACT-ceiling",
      ),
      ".kb/requirements/REQ-floor.md": requirement(
        "REQ-floor",
        "  - type: constrains\n    target: FACT-batch\n  - type: requires_property\n    target: FACT-floor",
      ),
    });

    const below = plan(ws, "REQ-ceiling").filter((obligation) =>
      obligation.assumptions?.some(
        (assumed) => assumed.operator === "eq" && assumed.value === 1,
      ),
    );

    expect(below.length).toBeGreaterThan(0);
    expect(below.map((obligation) => obligation.predicted)).not.toContain(
      "success",
    );
  }, 120_000);

  test("are never both success and refusal under the same facts", () => {
    // The forbidding rule's unless-clause is a negated condition.
    const ws = author({
      ".kb/facts/FACT-permit.md": rule("FACT-permit", "permit", "author"),
      ".kb/facts/FACT-forbid.md": rule("FACT-forbid", "forbid", "author", [
        { kind: "not", item: { ...atom("verified"), closedWorld: true } },
      ]),
      ".kb/requirements/REQ-publish.md": requirement(
        "REQ-publish",
        "  - type: requires_rule\n    target: FACT-permit\n  - type: requires_rule\n    target: FACT-forbid",
      ),
    });

    const outcomes = new Map<string, Set<string>>();
    for (const { assumptions, predicted } of plan(ws, "REQ-publish")) {
      if (assumptions === undefined || predicted === "unspecified") continue;
      const key = JSON.stringify(
        assumptions.map((a) => JSON.stringify(a)).sort(),
      );
      outcomes.set(key, (outcomes.get(key) ?? new Set()).add(predicted));
    }

    expect(outcomes.size).toBeGreaterThan(0);
    for (const predicted of outcomes.values()) expect(predicted.size).toBe(1);
  }, 120_000);
});
