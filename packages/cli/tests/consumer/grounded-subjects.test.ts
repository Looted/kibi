import { afterEach, describe, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  checkViolations,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * Consumer view of the knowledge hygiene findings: a claim grounded on a
 * subject nobody defines is warned about when it is written and reported by
 * kibi check from KB schema 24; a subject area written under two forms and a
 * property key that restates a claim are advice and never fail the check.
 */

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

const DEFINITION =
  "One thing the shop keeps for a signed-in customer; it is not any other record of the shop.";

const LONG_KEY = "saved_lines_dropped_when_the_customer_signs_out";

function upsert(ws: ConsumerWorkspace, input: Json): string[] {
  const result = ws.json(["upsert"], input);
  const data = (result.data ?? result) as Json;
  return (data.warnings ?? []) as string[];
}

function subject(
  ws: ConsumerWorkspace,
  id: string,
  key: string,
  title: string,
  status = "active",
): string[] {
  return upsert(ws, {
    type: "fact",
    id,
    properties: {
      title,
      status,
      fact_kind: "subject",
      subject_key: key,
    },
    document: { body: DEFINITION },
  });
}

function claim(ws: ConsumerWorkspace, id: string, key: string): string[] {
  return upsert(ws, {
    type: "fact",
    id,
    properties: {
      title: "Saved lines are dropped on sign-out",
      status: "active",
      fact_kind: "property_value",
      subject_key: key,
      property_key: LONG_KEY,
      operator: "eq",
      value_type: "int",
      value_int: 0,
    },
  });
}

function diagnostics(ws: ConsumerWorkspace, rules: string): [number, string[]] {
  const run = ws.kibi(["check", "--rules", rules, "--format", "json"]);
  const structured = (JSON.parse(run.stdout) as Json).structuredContent as Json;
  return [
    run.status ?? -1,
    (structured.qualityDiagnostics as Json[])
      .filter((found) => String(found.id).startsWith("rule."))
      .map((found) => `${String(found.id)} ${String(found.entityId)}`),
  ];
}

const starting = (warnings: readonly string[], prefix: string) =>
  warnings.filter((warning) => warning.startsWith(prefix));

describe("knowledge hygiene through the kibi CLI", () => {
  test("a claim grounded on an undefined subject is warned on write and reported from schema 24", () => {
    const ws = createConsumerWorkspace("kibi-grounded-subjects-");
    workspace = ws;
    subject(ws, "FACT-SUBJ-CART", "shop.cart", "Shopping cart");

    const warned = claim(ws, "FACT-CART-LINES", "shop.basket");
    expect(starting(warned, "claim-subject-undefined:")).toHaveLength(1);
    expect(starting(warned, "claim-subject-undefined:")[0]).toContain(
      "the nearest are shop.cart",
    );
    // Nothing grounds on the fact yet, so its long key is not reported.
    expect(starting(warned, "property-key-restates-claim:")).toHaveLength(0);

    const linked = upsert(ws, {
      type: "req",
      id: "REQ-CART-LINES",
      properties: { title: "Saved lines survive sign-out", status: "open" },
      relationships: [
        {
          type: "requires_property",
          from: "REQ-CART-LINES",
          to: "FACT-CART-LINES",
        },
      ],
    });
    expect(starting(linked, "claim-subject-undefined:")).toHaveLength(1);
    expect(starting(linked, "property-key-restates-claim:")).toHaveLength(1);

    const found = () =>
      checkViolations(ws, "claim-subject-undefined").map(
        (violation) => violation.entityId,
      );
    expect(found()).toEqual(["REQ-CART-LINES"]);
    expect(diagnostics(ws, "property-key-restates-claim")[1]).toEqual([
      "rule.property-key-restates-claim FACT-CART-LINES",
    ]);

    // A knowledge base that has not taken the upgrade stays as it was.
    const manifestPath = ".kb/manifest.json";
    const manifest = JSON.parse(ws.read(manifestPath)) as Json;
    ws.write(
      manifestPath,
      `${JSON.stringify({ ...manifest, schemaVersion: 23 }, null, 2)}\n`,
    );
    expect(found()).toEqual([]);
    ws.kibi(["migrate", "--yes"]);
    expect(found()).toEqual(["REQ-CART-LINES"]);

    // Defining the subject clears it; retiring the subject names the claim
    // that is left behind and brings the finding back.
    subject(ws, "FACT-SUBJ-BASKET", "shop.basket", "Saved basket");
    expect(found()).toEqual([]);
    const retired = subject(
      ws,
      "FACT-SUBJ-BASKET",
      "shop.basket",
      "Saved basket",
      "archived",
    );
    expect(starting(retired, "claim-subject-undefined:")[0]).toContain(
      "retiring FACT-SUBJ-BASKET leaves FACT-CART-LINES",
    );
    expect(found()).toEqual(["REQ-CART-LINES"]);
  });

  test("the commit gate and a range check judge at the manifest's schema", () => {
    const ws = createConsumerWorkspace("kibi-grounded-gate-");
    workspace = ws;
    const manifestPath = ".kb/manifest.json";
    const setSchema = (schemaVersion: number) => {
      const manifest = JSON.parse(ws.read(manifestPath)) as Json;
      ws.write(
        manifestPath,
        `${JSON.stringify({ ...manifest, schemaVersion }, null, 2)}\n`,
      );
      ws.git("add", "-A");
    };
    subject(ws, "FACT-SUBJ-CART", "shop.cart", "Shopping cart");
    setSchema(23);
    ws.git("commit", "-qm", "base");

    claim(ws, "FACT-CART-LINES", "shop.wishlist");
    upsert(ws, {
      type: "req",
      id: "REQ-CART-LINES",
      properties: { title: "Saved lines survive sign-out", status: "open" },
      document: {
        body: "## Context\n\nAsked by the shop owner during a planning talk about saved baskets; the reason was not stated.\n",
      },
      relationships: [
        {
          type: "requires_property",
          from: "REQ-CART-LINES",
          to: "FACT-CART-LINES",
        },
      ],
    });
    ws.git("add", "-A");
    const gate = (...args: string[]) => {
      const run = ws.kibi(["check", ...args]);
      return [
        run.status,
        `${run.stdout}${run.stderr}`.includes("claim-subject-undefined"),
      ];
    };
    expect(gate("--staged")).toEqual([0, false]);

    // The same change on a knowledge base that took the upgrade is refused.
    setSchema(24);
    expect(gate("--staged")).toEqual([1, true]);

    setSchema(23);
    ws.git("commit", "-qm", "claim");
    expect(gate("--changed", "--base", "HEAD~1")).toEqual([0, false]);
    setSchema(24);
    ws.git("commit", "-qm", "upgrade");
    expect(gate("--changed", "--base", "HEAD~2")).toEqual([1, true]);
  }, 300_000);

  test("a grounded property key of seven words is advice", () => {
    const ws = createConsumerWorkspace("kibi-restating-key-");
    workspace = ws;
    subject(ws, "FACT-SUBJ-CART", "shop.cart", "Shopping cart");
    const warned = claim(ws, "FACT-CART-LINES", "shop.cart");
    expect(starting(warned, "property-key-restates-claim:")).toHaveLength(0);
    expect(diagnostics(ws, "property-key-restates-claim")).toEqual([0, []]);
    const linked = upsert(ws, {
      type: "req",
      id: "REQ-CART-LINES",
      properties: { title: "Saved lines survive sign-out", status: "open" },
      relationships: [
        {
          type: "requires_property",
          from: "REQ-CART-LINES",
          to: "FACT-CART-LINES",
        },
      ],
    });
    expect(starting(linked, "property-key-restates-claim:")).toHaveLength(1);
    // Grounded now, so writing the fact again says it too.
    expect(
      starting(
        claim(ws, "FACT-CART-LINES", "shop.cart"),
        "property-key-restates-claim:",
      ),
    ).toHaveLength(1);
    expect(diagnostics(ws, "property-key-restates-claim")).toEqual([
      0,
      ["rule.property-key-restates-claim FACT-CART-LINES"],
    ]);
  });

  test("an area written with and without the common prefix is advice", () => {
    const ws = createConsumerWorkspace("kibi-split-namespace-");
    workspace = ws;
    subject(ws, "FACT-SUBJ-GC", "acme.cli.gc", "Cleanup command");
    subject(ws, "FACT-SUBJ-LEDGER", "acme.ledger", "Money ledger");
    subject(ws, "FACT-SUBJ-BANNER", "acme.banner", "Notice banner");

    const warned = subject(ws, "FACT-SUBJ-INIT", "cli.init", "Project setup");
    expect(starting(warned, "subject-namespace-split:")).toHaveLength(1);

    expect(diagnostics(ws, "subject-namespace-split")).toEqual([
      0,
      ["rule.subject-namespace-split FACT-SUBJ-INIT"],
    ]);
  });
});
