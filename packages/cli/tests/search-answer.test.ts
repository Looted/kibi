import { afterAll, describe, expect, spyOn, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import fsPromises from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  CLOSED_REQUIREMENT_FACTOR,
  type IntentSearchMatch,
} from "../src/intent-search.js";
import type { PrologQueryResult } from "../src/public/operations/runtime-types.js";
import {
  SEARCH_ANSWER_LIMITS,
  SUCCESSOR_PULL_RATIO,
  SUMMARY_WHY_NOTE,
  type SearchAnswer,
  adrExcerpt,
  buildSearchAnswer,
  compactSearchAnswer,
  fitSearchAnswer,
  governingLabel,
  projectVerdict,
  reasonCutNote,
  reasonSource,
  requirementReason,
  requirementStatementCut,
  requirementStatementOf,
  trimEvidenceStep,
  trimGoverningStep,
  withoutChangeNotes,
} from "../src/search-answer.js";

type Row = Record<string, string | readonly string[]>;

type FakeKbOptions = Readonly<{
  /** Raw verdict rows by requirement id; others get an empty verdict. */
  verdicts?: Record<string, Record<string, unknown>>;
  scope?: Record<string, unknown>;
  /** Fail the verdict lookup with this engine error. */
  verdictError?: string;
  /**
   * Declared argument names and key arguments of the schema behind a
   * predicate fact, by fact id; a fact without an entry has no schema.
   */
  schemas?: Record<string, { names: string[]; keys: string[] }>;
}>;

function idsIn(goal: string, pattern: RegExp): string[] | undefined {
  const list = pattern.exec(goal)?.[1];
  if (list === undefined) return undefined;
  return [...list.matchAll(/'((?:[^'\\]|\\.)*)'/g)].map(
    (match) => match[1] as string,
  );
}

/**
 * An engine port over a fixture graph that answers the batched goals the
 * answer layer sends: an edge lookup, projected entity rows and the verdicts
 * of the governing requirements, alone or conjoined in one query.
 */
function fakeKb(
  entities: Record<string, Row>,
  edges: ReadonlyArray<readonly [string, string, string]>,
  options: FakeKbOptions = {},
) {
  const goals: string[] = [];
  return {
    goals,
    query: async (goal: string): Promise<PrologQueryResult> => {
      goals.push(goal);
      const bindings: Record<string, string> = {};
      const edgeIds = idsIn(
        goal,
        /kb_relationship_edges\(\[[^\]]*\], \[([^\]]*)\]/,
      );
      if (edgeIds !== undefined) {
        const rows = edges
          .filter(
            ([, from, to]) => edgeIds.includes(from) || edgeIds.includes(to),
          )
          .map(([rel, from, to]) => `[${rel},'${from}','${to}']`);
        bindings.Edges = `[${rows.join(",")}]`;
      }
      const rowIds = idsIn(goal, /member\(Id, \[([^\]]*)\]\)/);
      if (rowIds !== undefined) {
        const rows = rowIds.flatMap((id) => {
          const entity = entities[id];
          if (!entity) return [];
          const props = Object.entries(entity)
            .filter(([key]) => key !== "type")
            .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
            .join(",");
          return [`['${id}',${entity.type},[${props}]]`];
        });
        bindings.Results = `[${rows.join(",")}]`;
      }
      const schemaIds = idsIn(goal, /member\(FactId, \[([^\]]*)\]\)/);
      if (schemaIds !== undefined) {
        const rows = schemaIds.flatMap((id) => {
          const schema = options.schemas?.[id];
          if (!schema) return [];
          return [
            `['${id}',[${schema.names.join(",")}],[${schema.keys.join(",")}]]`,
          ];
        });
        bindings.Schemas = `[${rows.join(",")}]`;
      }
      const verdictIds = idsIn(
        goal,
        /search_answer_verdicts_json\(\[([^\]]*)\]/,
      );
      if (verdictIds !== undefined) {
        if (options.verdictError !== undefined)
          return { success: false, bindings: {}, error: options.verdictError };
        const payload = {
          requirements: verdictIds.map(
            (id) =>
              options.verdicts?.[id] ?? {
                id,
                contradictions: [],
                scenarios: [],
                forbids: [],
                inventory: {
                  status: "passed",
                  propositionCount: 1,
                  unresolved: [],
                },
              },
          ),
          scope: options.scope ?? {
            snapshotId: "generation-1:7",
            syncedAt: "2026-10-01T12:00:00Z",
          },
        };
        // The engine prints the JSON string as a quoted Prolog string.
        bindings.JsonString = JSON.stringify(JSON.stringify(payload));
      }
      return { success: true, bindings };
    },
  };
}

function match(entity: Row, score: number): IntentSearchMatch {
  return {
    entity,
    score,
    reasons: ["intent token match"],
    evidence: {
      normalizedScore: score,
      matchedFacets: [],
      sourceMatches: [],
      graphPaths: [],
      abstentionEligible: false,
    },
  };
}

const ENTITIES: Record<string, Row> = {
  "REQ-OLD": {
    id: "REQ-OLD",
    type: "req",
    title: "Checkout requires a positive total",
    status: "open",
  },
  "REQ-NEW": {
    id: "REQ-NEW",
    type: "req",
    title: "Checkout allows free orders with a valid promotion",
    status: "open",
  },
  "FACT-TOTAL": {
    id: "FACT-TOTAL",
    type: "fact",
    title: "Final payable total may be zero with a promotion",
    status: "active",
    fact_kind: "rule",
  },
  "SCEN-FREE": {
    id: "SCEN-FREE",
    type: "scenario",
    title: "A fully discounted cart checks out",
    status: "active",
  },
  "TEST-FREE": {
    id: "TEST-FREE",
    type: "test",
    title: "Free checkout end to end",
    status: "passing",
  },
  "ADR-PROMO": {
    id: "ADR-PROMO",
    type: "adr",
    title: "Promotions may zero the payable total",
    status: "accepted",
    source: ".kb/adr/ADR-PROMO.md",
  },
  "FACT-NOTE": {
    id: "FACT-NOTE",
    type: "fact",
    title: "Support saw zero-total carts fail",
    status: "active",
    fact_kind: "observation",
  },
  "REQ-STAFF": {
    id: "REQ-STAFF",
    type: "req",
    title: "Staff orders may skip the promotion check",
    status: "open",
    approved_by: "finance-lead",
  },
};

const EDGES = [
  ["supersedes", "REQ-NEW", "REQ-OLD"],
  ["requires_rule", "REQ-NEW", "FACT-TOTAL"],
  ["specified_by", "REQ-NEW", "SCEN-FREE"],
  ["verified_by", "REQ-NEW", "TEST-FREE"],
  ["relates_to", "REQ-NEW", "ADR-PROMO"],
] as const;

const workspaces: string[] = [];
afterAll(() => {
  for (const dir of workspaces) rmSync(dir, { recursive: true, force: true });
});

function workspaceWith(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(tmpdir(), "kibi-search-answer-"));
  workspaces.push(root);
  for (const [file, content] of Object.entries(files)) {
    const target = path.join(root, file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  return root;
}

describe("search answer layer", () => {
  test("answers with the current requirement, what it requires and what verifies it", async () => {
    const answer = await buildSearchAnswer(fakeKb(ENTITIES, EDGES), [
      match(ENTITIES["REQ-OLD"] as Row, 0.6),
      match(ENTITIES["FACT-NOTE"] as Row, 0.4),
    ]);
    expect(answer.governing.map((req) => req.id)).toEqual(["REQ-NEW"]);
    const [current] = answer.governing;
    expect(current?.via).toBe("supersedes REQ-OLD");
    expect(current?.facts.map((fact) => fact.id)).toEqual(["FACT-TOTAL"]);
    expect(current?.scenarios.map((scenario) => scenario.id)).toEqual([
      "SCEN-FREE",
    ]);
    expect(current?.tests.map(({ id, via }) => ({ id, via }))).toEqual([
      { id: "TEST-FREE", via: "direct" },
    ]);
    expect(current?.adrs.map((adr) => adr.id)).toEqual(["ADR-PROMO"]);
    expect(answer.rationale.map((adr) => adr.id)).toEqual(["ADR-PROMO"]);
    expect(answer.notGoverning).toEqual([
      expect.objectContaining({ id: "REQ-OLD", supersededBy: "REQ-NEW" }),
    ]);
    expect(answer.observations.map((note) => note.id)).toEqual(["FACT-NOTE"]);
  });

  test("a current requirement shows what the closed requirement it supersedes rested on that it does not hold", async () => {
    const stopgap = "Only three test pallets are left on the dock";
    const entities: Record<string, Row> = {
      ...ENTITIES,
      "REQ-OLD": {
        ...(ENTITIES["REQ-OLD"] as Row),
        status: "closed",
        rests_on: [stopgap, "Bays are numbered"],
      },
      "REQ-NEW": {
        ...(ENTITIES["REQ-NEW"] as Row),
        rests_on: ["Bays are numbered."],
      },
    };
    const answer = await buildSearchAnswer(fakeKb(entities, EDGES), [
      match(entities["REQ-NEW"] as Row, 0.9),
    ]);
    const [current] = answer.governing;
    expect(current?.restsOn).toEqual(["Bays are numbered."]);
    expect(current?.stillRestedOn).toEqual([
      { from: "REQ-OLD", items: [stopgap] },
    ]);
    // A predecessor that is not closed adds nothing.
    const open = await buildSearchAnswer(
      fakeKb(
        {
          ...entities,
          "REQ-OLD": { ...entities["REQ-OLD"], status: "open" } as Row,
        },
        EDGES,
      ),
      [match(entities["REQ-NEW"] as Row, 0.9)],
    );
    expect(open.governing[0]?.stillRestedOn).toBeUndefined();
  });

  test("a current requirement lists the reason of each requirement it supersedes, and a requirement that no longer governs gives its own", async () => {
    const entities: Record<string, Row> = {
      ...ENTITIES,
      "REQ-OLD": {
        ...(ENTITIES["REQ-OLD"] as Row),
        status: "closed",
        rationale: "Owners forget to add themselves.",
      },
    };
    const matched = (all: Record<string, Row>) => [
      match(all["REQ-NEW"] as Row, 0.9),
      match(all["REQ-OLD"] as Row, 0.8),
    ];
    const answer = await buildSearchAnswer(
      fakeKb(entities, EDGES),
      matched(entities),
    );
    expect(answer.governing[0]?.earlierReasons).toEqual([
      { id: "REQ-OLD", reason: "Owners forget to add themselves." },
    ]);
    expect(answer.notGoverning).toEqual([
      expect.objectContaining({
        id: "REQ-OLD",
        reason: "Owners forget to add themselves.",
      }),
    ]);
    // A reason the person did not give is said not to be recorded.
    for (const bare of [undefined, "Reason not stated"]) {
      const { rationale: _, ...rest } = entities["REQ-OLD"] as Row;
      const changed = {
        ...entities,
        "REQ-OLD": (bare === undefined
          ? rest
          : { ...rest, rationale: bare }) as Row,
      };
      const unrecorded = await buildSearchAnswer(
        fakeKb(changed, EDGES),
        matched(changed),
      );
      expect(unrecorded.governing[0]?.earlierReasons).toEqual([
        { id: "REQ-OLD" },
      ]);
      expect(unrecorded.notGoverning[0]?.reason).toBe("reason not recorded");
    }
    // A reason cut to its limit says so, in the earlier reasons and the entry.
    const sentence = (n: number) => `Part ${n} ${"w".repeat(120)}.`;
    const long = Array.from({ length: 14 }, (_, n) => sentence(n + 1)).join(
      " ",
    );
    const cutEntities = {
      ...entities,
      "REQ-OLD": { ...(entities["REQ-OLD"] as Row), rationale: long },
    };
    const cutAnswer = await buildSearchAnswer(
      fakeKb(cutEntities, EDGES),
      matched(cutEntities),
    );
    expect(cutAnswer.governing[0]?.earlierReasons?.[0]?.cut).toMatch(
      /^reason cut: \d+ more sentences; kb_query {"id":"REQ-OLD"} shows it whole$/,
    );
    expect(cutAnswer.notGoverning[0]?.reason).toContain("(reason cut: ");
    // A requirement that supersedes nothing lists none.
    const plain = await buildSearchAnswer(fakeKb(entities, []), [
      match(entities["REQ-NEW"] as Row, 0.9),
    ]);
    expect(plain.governing[0]?.earlierReasons).toBeUndefined();
  });

  test("a weak match on a superseded requirement does not pull its replacement in", async () => {
    const entities: Record<string, Row> = {
      ...ENTITIES,
      "REQ-OTHER": {
        id: "REQ-OTHER",
        type: "req",
        title: "Receipts list every discounted line",
        status: "open",
      },
    };
    const weak = await buildSearchAnswer(fakeKb(entities, EDGES), [
      match(entities["REQ-OTHER"] as Row, 0.6),
      match(entities["REQ-OLD"] as Row, 0.6 * SUCCESSOR_PULL_RATIO - 0.01),
    ]);
    expect(weak.governing.map((req) => req.id)).toEqual(["REQ-OTHER"]);
    // The old requirement still says what replaced it.
    expect(weak.notGoverning).toEqual([
      expect.objectContaining({ id: "REQ-OLD", supersededBy: "REQ-NEW" }),
    ]);
    const strong = await buildSearchAnswer(fakeKb(entities, EDGES), [
      match(entities["REQ-OTHER"] as Row, 0.6),
      match(entities["REQ-OLD"] as Row, 0.6 * SUCCESSOR_PULL_RATIO),
    ]);
    expect(strong.governing.map((req) => req.id)).toEqual([
      "REQ-OTHER",
      "REQ-NEW",
    ]);
  });

  test("a closed requirement reached through its fact ranks below a current one reached as well", async () => {
    const entities: Record<string, Row> = {
      "REQ-DONE": {
        id: "REQ-DONE",
        type: "req",
        title: "Audit log records every mutation",
        status: "closed",
      },
      "REQ-LIVE": {
        id: "REQ-LIVE",
        type: "req",
        title: "Usage metrics record every command",
        status: "open",
      },
      "FACT-DONE": {
        id: "FACT-DONE",
        type: "fact",
        title: "No mutation is missing from the audit log",
        status: "active",
        fact_kind: "rule",
      },
      "FACT-LIVE": {
        id: "FACT-LIVE",
        type: "fact",
        title: "No command is missing from usage metrics",
        status: "active",
        fact_kind: "rule",
      },
    };
    const edges = [
      ["requires_rule", "REQ-DONE", "FACT-DONE"],
      ["requires_rule", "REQ-LIVE", "FACT-LIVE"],
    ] as const;
    const answer = await buildSearchAnswer(fakeKb(entities, edges), [
      match(entities["FACT-DONE"] as Row, 0.6),
      match(entities["FACT-LIVE"] as Row, 0.55),
    ]);
    expect(answer.governing.map((req) => [req.id, req.score])).toEqual([
      ["REQ-LIVE", 0.55 * 0.9],
      ["REQ-DONE", 0.6 * 0.9 * CLOSED_REQUIREMENT_FACTOR],
    ]);
    // A matched closed requirement already carries the factor.
    const matched = await buildSearchAnswer(fakeKb(entities, edges), [
      match(entities["REQ-DONE"] as Row, 0.5),
    ]);
    expect(matched.governing.map((req) => req.score)).toEqual([0.5]);
  });

  test("reaches the owning requirement from a matched scenario", async () => {
    const answer = await buildSearchAnswer(fakeKb(ENTITIES, EDGES), [
      match(ENTITIES["SCEN-FREE"] as Row, 0.5),
    ]);
    expect(answer.governing).toEqual([
      expect.objectContaining({ id: "REQ-NEW", via: "scenario SCEN-FREE" }),
    ]);
  });

  test("a top-ranked fact no requirement owns is named instead of passing lower hits off as its requirement", async () => {
    const entities: Record<string, Row> = {
      ...ENTITIES,
      "FACT-ALICE": {
        id: "FACT-ALICE",
        type: "fact",
        title: "alice holds the admin role",
        status: "active",
        fact_kind: "predicate",
        predicate_name: "has_role",
        predicate_args: ["alice", "admin"],
      },
    };
    const answer = await buildSearchAnswer(fakeKb(entities, EDGES), [
      match(entities["FACT-ALICE"] as Row, 0.58),
      match(entities["SCEN-FREE"] as Row, 0.46),
    ]);
    expect(answer.ungoverned).toEqual([
      {
        id: "FACT-ALICE",
        title: "alice holds the admin role",
        status: "active",
        type: "fact",
        rank: 1,
        factKind: "predicate",
        claim: "has_role(alice, admin)",
        ask: 'kb_query({"predicate":"has_role","args":["alice","admin"]})',
      },
    ]);
    expect(answer.governing).toEqual([
      expect.objectContaining({ id: "REQ-NEW", via: "scenario SCEN-FREE" }),
    ]);
    expect(answer.note).toMatch(
      /^The top-ranked match FACT-ALICE \(fact\) is linked to no requirement; the governing requirements below were reached through lower-ranked matches\. /,
    );

    // Alone, the fact leaves no governing requirement and the note says
    // both: the top match is unowned, and absence is not evidence.
    const alone = await buildSearchAnswer(fakeKb(entities, EDGES), [
      match(entities["FACT-ALICE"] as Row, 0.58),
    ]);
    expect(alone.governing).toEqual([]);
    expect(alone.ungoverned.map((row) => row.id)).toEqual(["FACT-ALICE"]);
    expect(alone.note).toMatch(
      /^The top-ranked match FACT-ALICE \(fact\) is linked to no requirement\. A fact in ungoverned is linked to no requirement, so it decides nothing: where it disagrees with a governing requirement's fact, the governing fact holds\. No current requirement matched/,
    );
    expect(alone.note).toContain("not evidence");

    // An owned match at the top keeps the plain note; an unowned test or
    // scenario lower down is still listed with its rank.
    const lower = await buildSearchAnswer(fakeKb(entities, EDGES), [
      match(entities["REQ-NEW"] as Row, 0.7),
      match(
        { id: "TEST-LOOSE", type: "test", title: "Unlinked test", status: "x" },
        0.3,
      ),
    ]);
    expect(lower.note.startsWith("Governing requirements are")).toBe(true);
    // A lower-ranked fact no requirement links is listed, and the note says
    // it decides nothing next to a governing requirement's fact.
    const withFact = await buildSearchAnswer(fakeKb(entities, EDGES), [
      match(entities["REQ-NEW"] as Row, 0.7),
      match(entities["FACT-ALICE"] as Row, 0.3),
    ]);
    expect(withFact.ungoverned.map((row) => row.id)).toEqual(["FACT-ALICE"]);
    expect(withFact.note).toStartWith(
      "A fact in ungoverned is linked to no requirement, so it decides nothing",
    );
    expect(lower.ungoverned).toEqual([
      {
        id: "TEST-LOOSE",
        title: "Unlinked test",
        status: "x",
        type: "test",
        rank: 2,
      },
    ]);
  });

  test("an unlinked fact that disagrees with a governing fact names the fact that holds", async () => {
    const rule = (actor: string, resource: string, decision: string) => ({
      type: "fact",
      title: `${actor} ${decision} read ${resource}`,
      status: "active",
      fact_kind: "predicate",
      predicate_name: "permission_rule",
      predicate_args: [actor, "read", resource, decision],
      polarity: decision === "deny" ? "deny" : "assert",
    });
    const entities: Record<string, Row> = {
      "REQ-COACH": {
        id: "REQ-COACH",
        type: "req",
        title: "A coach must not read unassigned requests",
        status: "open",
      },
      "FACT-DENY": { id: "FACT-DENY", ...rule("coach", "unassigned", "deny") },
      "FACT-LOOSE": {
        id: "FACT-LOOSE",
        ...rule("coach", "unassigned", "allow"),
      },
      // Same predicate, other key arguments: no disagreement to name.
      "FACT-OTHER": { id: "FACT-OTHER", ...rule("coach", "assigned", "allow") },
    };
    const schema = {
      names: ["actor", "action", "resource", "decision"],
      keys: ["actor", "action", "resource"],
    };
    const kb = fakeKb(
      entities,
      [["requires_predicate", "REQ-COACH", "FACT-DENY"]],
      {
        schemas: {
          "FACT-DENY": schema,
          "FACT-LOOSE": schema,
          "FACT-OTHER": schema,
        },
      },
    );
    const answer = await buildSearchAnswer(kb, [
      match(entities["REQ-COACH"] as Row, 0.8),
      match(entities["FACT-LOOSE"] as Row, 0.5),
      match(entities["FACT-OTHER"] as Row, 0.4),
    ]);
    const byId = Object.fromEntries(
      answer.ungoverned.map((entry) => [entry.id, entry]),
    );
    expect(byId["FACT-LOOSE"]?.overriddenBy).toEqual({
      fact: "FACT-DENY",
      requirement: "REQ-COACH",
      claim: "permission_rule(coach, read, unassigned, deny) [deny]",
    });
    expect(byId["FACT-OTHER"]).not.toHaveProperty("overriddenBy");
    expect(answer.note).toContain(
      "FACT-DENY of REQ-COACH (permission_rule(coach, read, unassigned, deny) [deny]) holds over FACT-LOOSE (permission_rule(coach, read, unassigned, allow)).",
    );
    expect(answer.note).not.toContain("over FACT-OTHER");

    // Without declared key arguments both tuples may hold (a user with two
    // roles), so no pair is named.
    const roles: Record<string, Row> = {
      "REQ-ROLES": {
        id: "REQ-ROLES",
        type: "req",
        title: "alice is an admin",
        status: "open",
      },
      "FACT-ADMIN": {
        id: "FACT-ADMIN",
        type: "fact",
        title: "alice is an admin",
        status: "active",
        fact_kind: "predicate",
        predicate_name: "has_role",
        predicate_args: ["alice", "admin"],
      },
      "FACT-VIEWER": {
        id: "FACT-VIEWER",
        type: "fact",
        title: "alice is a viewer",
        status: "active",
        fact_kind: "predicate",
        predicate_name: "has_role",
        predicate_args: ["alice", "viewer"],
      },
    };
    const unkeyed = { names: ["subject", "role"], keys: [] };
    const roleAnswer = await buildSearchAnswer(
      fakeKb(roles, [["requires_predicate", "REQ-ROLES", "FACT-ADMIN"]], {
        schemas: { "FACT-ADMIN": unkeyed, "FACT-VIEWER": unkeyed },
      }),
      [
        match(roles["REQ-ROLES"] as Row, 0.8),
        match(roles["FACT-VIEWER"] as Row, 0.5),
      ],
    );
    expect(roleAnswer.ungoverned.map((entry) => entry.id)).toEqual([
      "FACT-VIEWER",
    ]);
    expect(roleAnswer.ungoverned[0]).not.toHaveProperty("overriddenBy");
  });

  test("says that finding nothing is not evidence that nothing governs", async () => {
    const answer = await buildSearchAnswer(fakeKb(ENTITIES, EDGES), [
      match(ENTITIES["FACT-NOTE"] as Row, 0.4),
    ]);
    expect(answer.governing).toEqual([]);
    expect(answer.note).toContain("not evidence");
  });

  test("linked typed facts state their claim and the kb_query that asks about them", async () => {
    const entities: Record<string, Row> = {
      "REQ-ROLES": {
        id: "REQ-ROLES",
        type: "req",
        title: "Admins hold at most two roles",
        status: "open",
      },
      "FACT-ROLE": {
        id: "FACT-ROLE",
        type: "fact",
        title: "alice has the admin role",
        status: "active",
        fact_kind: "predicate",
        predicate_name: "has_role",
        predicate_args: ["alice", "admin"],
        polarity: "assert",
      },
      "FACT-DENY": {
        id: "FACT-DENY",
        type: "fact",
        title: "viewers cannot export",
        status: "active",
        fact_kind: "predicate",
        predicate_name: "permission_rule",
        predicate_args: ["viewer", "export", "report", "deny"],
        polarity: "deny",
      },
      "FACT-LIMIT": {
        id: "FACT-LIMIT",
        type: "fact",
        title: "at most two roles per user",
        status: "active",
        fact_kind: "property_value",
        subject_key: "user.role_assignment",
        property_key: "max_roles",
        operator: "lte",
        value_type: "int",
        value_int: "2",
        unit: "",
      },
      "FACT-SUBJECT": {
        id: "FACT-SUBJECT",
        type: "fact",
        title: "user role assignment",
        status: "active",
        fact_kind: "subject",
        subject_key: "user.role_assignment",
      },
    };
    const kb = fakeKb(entities, [
      ["requires_predicate", "REQ-ROLES", "FACT-ROLE"],
      ["requires_predicate", "REQ-ROLES", "FACT-DENY"],
      ["requires_property", "REQ-ROLES", "FACT-LIMIT"],
      ["constrains", "REQ-ROLES", "FACT-SUBJECT"],
    ]);
    const answer = await buildSearchAnswer(kb, [
      match(entities["REQ-ROLES"] as Row, 0.9),
    ]);
    const facts = answer.governing[0]?.facts ?? [];
    const byId = Object.fromEntries(facts.map((fact) => [fact.id, fact]));
    // Without a schema the ask is the fact's own positional tuple.
    expect(byId["FACT-ROLE"]).toMatchObject({
      factKind: "predicate",
      claim: "has_role(alice, admin)",
      ask: 'kb_query({"predicate":"has_role","args":["alice","admin"]})',
    });
    expect(byId["FACT-DENY"]).toMatchObject({
      claim: "permission_rule(viewer, export, report, deny) [deny]",
      ask: 'kb_query({"predicate":"permission_rule","args":["viewer","export","report","deny"]})',
    });
    expect(byId["FACT-LIMIT"]).toMatchObject({
      factKind: "property_value",
      claim: "user.role_assignment max_roles lte 2",
      ask: 'kb_query({"subjectKey":"user.role_assignment","propertyKey":"max_roles"})',
    });
    expect(byId["FACT-SUBJECT"]).toMatchObject({
      claim: "user.role_assignment",
      ask: 'kb_query({"subjectKey":"user.role_assignment"})',
    });
    expect(answer.truncated).toBe(false);
  });

  test("grounding facts come before the constrained subject, and facts over the limit are counted with the ask that lists them", async () => {
    const entities: Record<string, Row> = {
      "REQ-ADMIN": {
        id: "REQ-ADMIN",
        type: "req",
        title: "An admin can read, update, delete and export",
        status: "open",
      },
      "FACT-SUBJECT": {
        id: "FACT-SUBJECT",
        type: "fact",
        title: "analysis request access",
        status: "active",
        fact_kind: "subject",
        subject_key: "access.analysis_request_access",
      },
    };
    // The subject is linked first, as stored; then nine clause facts, one
    // more than an answer lists, the last of them the one the query matched.
    const edges: [string, string, string][] = [
      ["constrains", "REQ-ADMIN", "FACT-SUBJECT"],
    ];
    const actions = [
      "read",
      "update",
      "delete",
      "assign",
      "close",
      "reopen",
      "archive",
      "restore",
      "export",
    ];
    for (const action of actions) {
      const id = `FACT-${action.toUpperCase()}`;
      entities[id] = {
        id,
        type: "fact",
        title: `admin may ${action}`,
        status: "active",
        fact_kind: "predicate",
        predicate_name: "permission_rule",
        predicate_args: ["admin", action, "report", "allow"],
        polarity: "assert",
      };
      edges.push(["requires_predicate", "REQ-ADMIN", id]);
    }
    const answer = await buildSearchAnswer(fakeKb(entities, edges), [
      match(entities["REQ-ADMIN"] as Row, 0.9),
      match(entities["FACT-EXPORT"] as Row, 0.8),
    ]);
    const [req] = answer.governing;
    const listed = (req?.facts ?? []).map((fact) => fact.id);
    expect(listed).toHaveLength(SEARCH_ANSWER_LIMITS.factsPerRequirement);
    // The matched fact leads; the subject, whose key every clause fact
    // already states, is the one left out.
    expect(listed[0]).toBe("FACT-EXPORT");
    expect(listed).not.toContain("FACT-SUBJECT");
    expect(req?.moreFacts).toEqual({
      count: 2,
      ask: 'kb_query({"id":"REQ-ADMIN"})',
    });
    // Facts left out are evidence: counted, not flagged.
    expect(answer.truncated).toBe(false);
    expect(answer.droppedEvidence).toBe(2);
  });

  test("a predicate fact's ask selects by the key arguments its schema declares", async () => {
    const entities: Record<string, Row> = {
      "REQ-ROLES": {
        id: "REQ-ROLES",
        type: "req",
        title: "Roles and permissions",
        status: "open",
      },
      "FACT-ALICE-ADMIN": {
        id: "FACT-ALICE-ADMIN",
        type: "fact",
        title: "alice has the admin role",
        status: "active",
        fact_kind: "predicate",
        predicate_namespace: "access",
        predicate_name: "has_role",
        predicate_args: ["alice", "admin"],
        polarity: "assert",
      },
      "FACT-OWNS": {
        id: "FACT-OWNS",
        type: "fact",
        title: "the report belongs to alice",
        status: "active",
        fact_kind: "predicate",
        predicate_namespace: "default",
        predicate_name: "owned_by",
        predicate_args: ["alice", "report"],
      },
      "FACT-VIEWER-DENY": {
        id: "FACT-VIEWER-DENY",
        type: "fact",
        title: "viewers cannot export reports",
        status: "active",
        fact_kind: "predicate",
        predicate_namespace: "default",
        predicate_name: "permission_rule",
        predicate_args: ["viewer", "export", "report", "deny"],
        polarity: "deny",
      },
      "FACT-STALE": {
        id: "FACT-STALE",
        type: "fact",
        title: "a fact whose schema no longer fits",
        status: "active",
        fact_kind: "predicate",
        predicate_name: "has_role",
        predicate_args: ["carol", "coach", "extra"],
      },
    };
    const schemas = {
      // A project schema without key_arguments: the first argument is the key.
      "FACT-ALICE-ADMIN": { names: ["user", "role"], keys: [] },
      // A schema that names a subject argument, in any position.
      "FACT-OWNS": { names: ["asset", "subject"], keys: [] },
      // The built-in decision predicate: one decision per key tuple.
      "FACT-VIEWER-DENY": {
        names: ["actor", "action", "resource", "decision"],
        keys: ["actor", "action", "resource"],
      },
      "FACT-STALE": { names: ["user", "role"], keys: [] },
    };
    const kb = fakeKb(
      entities,
      [
        ["requires_predicate", "REQ-ROLES", "FACT-OWNS"],
        ["requires_predicate", "REQ-ROLES", "FACT-VIEWER-DENY"],
        ["requires_predicate", "REQ-ROLES", "FACT-STALE"],
      ],
      { schemas },
    );
    const answer = await buildSearchAnswer(kb, [
      match(entities["FACT-ALICE-ADMIN"] as Row, 0.8),
      match(entities["REQ-ROLES"] as Row, 0.7),
    ]);

    // The ungoverned fact keeps its namespace and asks by its key argument,
    // so the pasted call returns alice's roles and nobody else's.
    expect(answer.ungoverned).toEqual([
      expect.objectContaining({
        id: "FACT-ALICE-ADMIN",
        rank: 1,
        claim: "has_role(alice, admin)",
        ask: 'kb_query({"predicate":"has_role","namespace":"access","where":{"user":"alice"}})',
      }),
    ]);
    const facts = answer.governing[0]?.facts ?? [];
    const byId = Object.fromEntries(facts.map((fact) => [fact.id, fact]));
    expect(byId["FACT-OWNS"]?.ask).toBe(
      'kb_query({"predicate":"owned_by","where":{"subject":"report"}})',
    );
    expect(byId["FACT-VIEWER-DENY"]?.ask).toBe(
      'kb_query({"predicate":"permission_rule","where":{"actor":"viewer","action":"export","resource":"report"}})',
    );
    // A schema whose arity does not fit the fact cannot name its arguments:
    // the ask falls back to the positional tuple.
    expect(byId["FACT-STALE"]?.ask).toBe(
      'kb_query({"predicate":"has_role","args":["carol","coach","extra"]})',
    );
    // The schemas were fetched with the linked rows, not in a round trip of
    // their own.
    expect(
      kb.goals.filter((goal) => goal.includes("member(FactId,")),
    ).toHaveLength(1);
  });

  test("a schema lookup the engine cannot run leaves the asks positional", async () => {
    const entities: Record<string, Row> = {
      "REQ-ROLES": {
        id: "REQ-ROLES",
        type: "req",
        title: "Roles",
        status: "open",
      },
      "FACT-ROLE": {
        id: "FACT-ROLE",
        type: "fact",
        title: "alice has the admin role",
        status: "active",
        fact_kind: "predicate",
        predicate_name: "has_role",
        predicate_args: ["alice", "admin"],
      },
    };
    const inner = fakeKb(entities, [
      ["requires_predicate", "REQ-ROLES", "FACT-ROLE"],
    ]);
    const kb = {
      query: async (goal: string): Promise<PrologQueryResult> =>
        goal.includes("member(FactId,")
          ? { success: false, bindings: {}, error: "Unknown procedure" }
          : inner.query(goal),
    };
    const answer = await buildSearchAnswer(kb, [
      match(entities["REQ-ROLES"] as Row, 0.7),
    ]);
    expect(answer.governing[0]?.facts).toEqual([
      expect.objectContaining({
        id: "FACT-ROLE",
        ask: 'kb_query({"predicate":"has_role","args":["alice","admin"]})',
      }),
    ]);
  });

  test("answering costs a few engine round trips however many entities are linked", async () => {
    const entities: Record<string, Row> = {
      "REQ-WIDE": {
        id: "REQ-WIDE",
        type: "req",
        title: "Wide requirement",
        status: "open",
      },
    };
    const edges: [string, string, string][] = [];
    for (let index = 0; index < 4; index += 1) {
      const fact = `FACT-W${index}`;
      const scenario = `SCEN-W${index}`;
      const test = `TEST-W${index}`;
      entities[fact] = {
        id: fact,
        type: "fact",
        title: fact,
        status: "active",
        fact_kind: "rule",
      };
      entities[scenario] = {
        id: scenario,
        type: "scenario",
        title: scenario,
        status: "active",
      };
      entities[test] = {
        id: test,
        type: "test",
        title: test,
        status: "active",
      };
      edges.push(
        ["requires_rule", "REQ-WIDE", fact],
        ["specified_by", "REQ-WIDE", scenario],
        ["verified_by", scenario, test],
      );
    }
    const kb = fakeKb(entities, edges);
    const answer = await buildSearchAnswer(kb, [
      match(entities["REQ-WIDE"] as Row, 0.8),
    ]);
    expect(answer.governing[0]?.facts).toHaveLength(4);
    expect(answer.governing[0]?.scenarios).toHaveLength(4);
    expect(answer.governing[0]?.tests).toHaveLength(4);
    // Seeds, requirement rows, linked entities, then verdicts with test rows.
    expect(kb.goals.length).toBeLessThanOrEqual(4);
  });
});

describe("search answer verdicts, exceptions and scope", () => {
  test("a requirement no check names has verdict none and the snapshot scope", async () => {
    const answer = await buildSearchAnswer(
      fakeKb(ENTITIES, EDGES),
      [match(ENTITIES["REQ-NEW"] as Row, 0.9)],
      { branch: "feature/promo" },
    );
    expect(answer.governing[0]?.verdict).toEqual({
      status: "none",
      witnesses: [],
    });
    expect(answer.governing[0]?.unknowns).toEqual([]);
    expect(answer.governing[0]?.exceptions).toEqual([]);
    expect(answer.scope).toEqual({
      branch: "feature/promo",
      snapshotId: "generation-1:7",
      syncedAt: "2026-10-01T12:00:00Z",
    });
  });

  test("contradiction and infeasibility witnesses set the verdict, unknowns are listed", async () => {
    const kb = fakeKb(ENTITIES, EDGES, {
      verdicts: {
        "REQ-NEW": {
          id: "REQ-NEW",
          contradictions: [
            {
              kind: "strict_property",
              status: "contradiction",
              with: "REQ-OLD",
              facts: ["FACT-TOTAL", "FACT-POSITIVE"],
              reason: "payable total: zero allowed vs strictly positive",
            },
            {
              kind: "rule",
              status: "unresolved",
              with: "REQ-STAFF",
              facts: ["FACT-TOTAL", "FACT-STAFF"],
              reason:
                "Rule conflict (unresolved) between REQ-NEW and REQ-STAFF",
            },
          ],
          scenarios: [
            {
              scenario: "SCEN-FREE",
              outcome: "infeasible",
              requirement: "REQ-OLD",
              requirements: ["REQ-OLD"],
              assumed: ["FACT-ZERO"],
              fact: ["FACT-POSITIVE"],
              reason: "total 0 violates total > 0",
            },
            {
              scenario: "SCEN-GIFT",
              outcome: "unknown",
              reason: "no_assumptions",
              facts: [],
            },
          ],
          forbids: [],
          inventory: {
            status: "unresolved",
            propositionCount: 2,
            unresolved: [
              { claim: "promotions are valid", status: "ontology_gap" },
            ],
          },
        },
      },
    });
    const answer = await buildSearchAnswer(kb, [
      match(ENTITIES["REQ-NEW"] as Row, 0.9),
    ]);
    const [req] = answer.governing;
    expect(req?.verdict.status).toBe("contradiction");
    expect(req?.verdict.witnesses).toEqual([
      {
        check: "domain-contradictions",
        status: "contradiction",
        with: "REQ-OLD",
        facts: ["FACT-TOTAL", "FACT-POSITIVE"],
        detail: "payable total: zero allowed vs strictly positive",
      },
      {
        check: "scenario-feasibility",
        status: "infeasible",
        with: "REQ-OLD",
        scenario: "SCEN-FREE",
        facts: ["FACT-ZERO", "FACT-POSITIVE"],
        detail: "total 0 violates total > 0",
      },
    ]);
    expect(req?.unknowns.map((unknown) => unknown.kind)).toEqual([
      "contradiction_unresolved",
      "feasibility_unknown",
      "unresolved_proposition",
    ]);
    expect(req?.unknowns[0]?.entities).toEqual([
      "REQ-STAFF",
      "FACT-TOTAL",
      "FACT-STAFF",
    ]);
    expect(req?.unknowns[1]?.detail).toContain("SCEN-GIFT");
    expect(req?.unknowns[2]?.detail).toBe("ontology_gap: promotions are valid");
  });

  test("only unknowns give verdict unknown; a missing clause ledger is one", () => {
    const projected = projectVerdict({
      id: "REQ-X",
      contradictions: [],
      scenarios: [],
      forbids: [],
      inventory: { status: "missing", propositionCount: 0, unresolved: [] },
    });
    expect(projected.verdict).toEqual({ status: "unknown", witnesses: [] });
    expect(projected.unknowns.map((unknown) => unknown.kind)).toEqual([
      "analysis_incomplete",
    ]);
  });

  test("a scenario the requirement forbids elsewhere makes it infeasible", () => {
    const projected = projectVerdict({
      id: "REQ-X",
      contradictions: [],
      scenarios: [],
      forbids: [
        {
          scenario: "SCEN-OTHER",
          assumed: ["FACT-A"],
          fact: ["FACT-B"],
          reason: "limit 5 excludes 10",
        },
      ],
      inventory: { status: "passed", propositionCount: 1, unresolved: [] },
    });
    expect(projected.verdict).toEqual({
      status: "infeasible",
      witnesses: [
        {
          check: "scenario-feasibility",
          status: "infeasible",
          scenario: "SCEN-OTHER",
          facts: ["FACT-A", "FACT-B"],
          detail: "limit 5 excludes 10",
        },
      ],
    });
  });

  test("witnesses and unknowns beyond the per-requirement limit mark the answer truncated", () => {
    const many = Array.from({ length: 6 }, (_, index) => ({
      status: "contradiction",
      with: `REQ-${index}`,
      facts: [],
      reason: `conflict ${index}`,
    }));
    const projected = projectVerdict(
      { id: "REQ-X", contradictions: many, scenarios: [], forbids: [] },
      4,
    );
    expect(projected.verdict.status).toBe("contradiction");
    expect(projected.verdict.witnesses).toHaveLength(4);
    expect(projected.truncated).toBe(true);
  });

  test("a verdict the engine cannot compute leaves the answer standing as unknown", async () => {
    const answer = await buildSearchAnswer(
      fakeKb(ENTITIES, EDGES, { verdictError: "timeout after 30000ms" }),
      [match(ENTITIES["REQ-NEW"] as Row, 0.9)],
    );
    const [req] = answer.governing;
    expect(req?.id).toBe("REQ-NEW");
    expect(req?.tests.map((test) => test.id)).toEqual(["TEST-FREE"]);
    expect(req?.verdict).toEqual({ status: "unknown", witnesses: [] });
    expect(req?.unknowns.map((unknown) => unknown.kind)).toEqual([
      "verdict_unavailable",
    ]);
    expect(answer.scope).toEqual({
      branch: null,
      snapshotId: "unknown",
      syncedAt: null,
    });
  });

  test("a requirement whose checks raised an error reports it as unavailable", async () => {
    const answer = await buildSearchAnswer(
      fakeKb(ENTITIES, EDGES, {
        verdicts: {
          "REQ-NEW": { id: "REQ-NEW", error: "type_error(dict, foo)" },
        },
      }),
      [match(ENTITIES["REQ-NEW"] as Row, 0.9)],
    );
    expect(answer.governing[0]?.verdict.status).toBe("unknown");
    expect(answer.governing[0]?.unknowns[0]).toEqual({
      kind: "verdict_unavailable",
      detail:
        "The checks could not be evaluated for this requirement: type_error(dict, foo)",
      entities: [],
    });
  });

  test("requirements that exempt the governing one are listed with their approver", async () => {
    const answer = await buildSearchAnswer(
      fakeKb(ENTITIES, [...EDGES, ["exempts", "REQ-STAFF", "REQ-NEW"]]),
      [match(ENTITIES["REQ-NEW"] as Row, 0.9)],
    );
    expect(answer.governing[0]?.exceptions).toEqual([
      {
        id: "REQ-STAFF",
        title: "Staff orders may skip the promotion check",
        status: "open",
        firmness: "firm",
        approvedBy: "finance-lead",
      },
    ]);
  });

  test("a matched exception keeps its approver although search rows omit it", async () => {
    const { approved_by: _omitted, ...searchRow } = ENTITIES[
      "REQ-STAFF"
    ] as Row;
    const answer = await buildSearchAnswer(
      fakeKb(ENTITIES, [...EDGES, ["exempts", "REQ-STAFF", "REQ-NEW"]]),
      [match(ENTITIES["REQ-NEW"] as Row, 0.9), match(searchRow, 0.8)],
    );
    const current = answer.governing.find((req) => req.id === "REQ-NEW");
    expect(current?.exceptions).toEqual([
      expect.objectContaining({ id: "REQ-STAFF", approvedBy: "finance-lead" }),
    ]);
  });
});

describe("search answer rationale excerpts", () => {
  test("an ADR's rationale carries its source and the opening of its decision", async () => {
    const root = workspaceWith({
      ".kb/adr/ADR-PROMO.md": [
        "---",
        "id: ADR-PROMO",
        "---",
        "# Promotions may zero the payable total",
        "",
        "## Context",
        "",
        "Support saw zero-total carts fail.",
        "",
        "## Decision",
        "",
        "Allow a **valid** promotion to bring the payable total to zero. Keep `min_total` at 0 for Node.js clients.",
        "",
        "## Consequences",
        "",
        "Free orders skip payment capture.",
      ].join("\n"),
    });
    const answer = await buildSearchAnswer(
      fakeKb(ENTITIES, EDGES),
      [match(ENTITIES["REQ-NEW"] as Row, 0.9)],
      { workspaceRoot: root },
    );
    expect(answer.rationale).toEqual([
      {
        id: "ADR-PROMO",
        title: "Promotions may zero the payable total",
        status: "accepted",
        firmness: "firm",
        source: ".kb/adr/ADR-PROMO.md",
        excerpt:
          "Allow a valid promotion to bring the payable total to zero. Keep min_total at 0 for Node.js clients.",
      },
    ]);
    // The requirement names its ADRs; the excerpt is not repeated there.
    expect(answer.governing[0]?.adrs).toEqual([
      {
        id: "ADR-PROMO",
        title: "Promotions may zero the payable total",
        status: "accepted",
        firmness: "firm",
      },
    ]);
  });

  test("requirements and ADRs say how firmly they were decided; other rows do not", async () => {
    const answer = await buildSearchAnswer(
      fakeKb(
        {
          ...ENTITIES,
          "ADR-PROMO": { ...(ENTITIES["ADR-PROMO"] as Row), firmness: "firm" },
          "REQ-NEW": {
            ...(ENTITIES["REQ-NEW"] as Row),
            firmness: "exploratory",
          },
        },
        EDGES,
      ),
      [match(ENTITIES["REQ-NEW"] as Row, 0.9)],
    );
    const [current] = answer.governing;
    expect(current?.firmness).toBe("exploratory");
    expect(current?.adrs[0]?.firmness).toBe("firm");
    expect(answer.rationale[0]?.firmness).toBe("firm");
    expect(current?.scenarios[0]?.firmness).toBeUndefined();
    expect(current?.tests[0]?.firmness).toBeUndefined();
  });

  test("a decision without firmness is default only when an agent wrote it", async () => {
    const answer = await buildSearchAnswer(
      fakeKb(
        {
          ...ENTITIES,
          "REQ-NEW": {
            ...(ENTITIES["REQ-NEW"] as Row),
            origin: { kind: "agent" },
          } as unknown as Row,
          "ADR-PROMO": {
            ...(ENTITIES["ADR-PROMO"] as Row),
            origin: { kind: "import", ref: "docs/pricing.md#L4" },
          } as unknown as Row,
        },
        EDGES,
      ),
      [match(ENTITIES["REQ-NEW"] as Row, 0.9)],
    );
    const [current] = answer.governing;
    expect(current?.firmness).toBe("default");
    expect(current?.adrs[0]?.firmness).toBe("firm");
  });

  test("an ADR whose source cannot be read keeps its source path without an excerpt", async () => {
    const answer = await buildSearchAnswer(
      fakeKb(ENTITIES, EDGES),
      [match(ENTITIES["REQ-NEW"] as Row, 0.9)],
      { workspaceRoot: workspaceWith({}) },
    );
    expect(answer.rationale).toEqual([
      expect.objectContaining({
        id: "ADR-PROMO",
        source: ".kb/adr/ADR-PROMO.md",
      }),
    ]);
    expect(answer.rationale[0]?.excerpt).toBeUndefined();
  });
});

describe("ADR excerpts", () => {
  test("prefer the decision, then the rationale, then the first prose", () => {
    expect(adrExcerpt("## Context\n\nWhy.\n\n## Decision\n\nDo this.\n")).toBe(
      "Do this.",
    );
    expect(adrExcerpt("## Context\n\nWhy.\n\n## Rationale\n\nBecause.\n")).toBe(
      "Because.",
    );
    expect(adrExcerpt("Intro paragraph.\n\n## Notes\n\nMore.\n")).toBe(
      "Intro paragraph.",
    );
    expect(adrExcerpt("")).toBeUndefined();
  });

  test("keep whole sentences, dotted names and snake_case, without code, tables or links", () => {
    const body = [
      "## Decision",
      "",
      "- Store shards in .kb/relationships/ keyed by created_at.",
      "- See [ADR-017](./ADR-017.md) for Node.js 18+ support.",
      "",
      "| a | b |",
      "```ts",
      "const ignored = true.",
      "```",
    ].join("\n");
    expect(adrExcerpt(body)).toBe(
      "Store shards in .kb/relationships/ keyed by created_at. See ADR-017 for Node.js 18+ support.",
    );
  });

  test("stop at the last sentence that fits and clip a single long sentence", () => {
    const body = `## Decision\n\nFirst short sentence. ${"word ".repeat(100)}end.`;
    expect(adrExcerpt(body, 60)).toBe("First short sentence.");
    const long = adrExcerpt(`## Decision\n\n${"x".repeat(500)}`, 60);
    expect(Array.from(long ?? "")).toHaveLength(60);
    expect(long?.endsWith("…")).toBe(true);
  });
});

const CHAIN: Record<string, Row> = {
  "REQ-A": { id: "REQ-A", type: "req", title: "Orders ship", status: "open" },
  "SCEN-A": {
    id: "SCEN-A",
    type: "scenario",
    title: "A paid order ships",
    status: "active",
  },
  "TEST-A": {
    id: "TEST-A",
    type: "test",
    title: "Shipping end to end",
    status: "passing",
  },
  "TEST-V": {
    id: "TEST-V",
    type: "test",
    title: "Shipping validation",
    status: "passing",
  },
  "TEST-D": {
    id: "TEST-D",
    type: "test",
    title: "Shipping unit",
    status: "passing",
  },
};

describe("search answer verification paths", () => {
  test("collects tests through the requirement's scenarios and says how each was reached", async () => {
    const answer = await buildSearchAnswer(
      fakeKb(CHAIN, [
        ["specified_by", "REQ-A", "SCEN-A"],
        ["verified_by", "SCEN-A", "TEST-A"],
        ["validates", "TEST-V", "SCEN-A"],
        ["verified_by", "REQ-A", "TEST-D"],
        // Reached directly and through the scenario: reported once, as direct.
        ["verified_by", "SCEN-A", "TEST-D"],
      ]),
      [match(CHAIN["REQ-A"] as Row, 0.7)],
    );
    expect(answer.governing.map((req) => req.id)).toEqual(["REQ-A"]);
    expect(
      answer.governing[0]?.tests.map(({ id, via }) => ({ id, via })),
    ).toEqual([
      { id: "TEST-D", via: "direct" },
      { id: "TEST-A", via: "SCEN-A" },
      { id: "TEST-V", via: "SCEN-A" },
    ]);
    expect(answer.truncated).toBe(false);
  });

  test("the canonical chain alone gives the requirement its scenario-backed test", async () => {
    const answer = await buildSearchAnswer(
      fakeKb(CHAIN, [
        ["specified_by", "REQ-A", "SCEN-A"],
        ["verified_by", "SCEN-A", "TEST-A"],
      ]),
      [match(CHAIN["REQ-A"] as Row, 0.7)],
    );
    expect(answer.governing[0]?.tests).toEqual([
      {
        id: "TEST-A",
        title: "Shipping end to end",
        status: "passing",
        via: "SCEN-A",
      },
    ]);
  });

  test("a matched test that verifies a scenario is lifted to the scenario's requirement", async () => {
    const edges = [
      ["specified_by", "REQ-A", "SCEN-A"],
      ["verified_by", "SCEN-A", "TEST-A"],
      ["validates", "TEST-V", "SCEN-A"],
    ] as const;
    for (const testId of ["TEST-A", "TEST-V"]) {
      const answer = await buildSearchAnswer(fakeKb(CHAIN, edges), [
        match(CHAIN[testId] as Row, 0.5),
      ]);
      expect(answer.governing).toEqual([
        expect.objectContaining({
          id: "REQ-A",
          via: `test ${testId} via SCEN-A`,
        }),
      ]);
    }
  });

  test("a matched test that verifies a requirement directly still reaches it", async () => {
    const answer = await buildSearchAnswer(
      fakeKb(CHAIN, [["verified_by", "REQ-A", "TEST-D"]]),
      [match(CHAIN["TEST-D"] as Row, 0.5)],
    );
    expect(answer.governing).toEqual([
      expect.objectContaining({ id: "REQ-A", via: "test TEST-D" }),
    ]);
  });
});

describe("search answer failure-side assumptions", () => {
  const entities: Record<string, Row> = {
    ...CHAIN,
    "SCEN-UNPAID": {
      id: "SCEN-UNPAID",
      type: "scenario",
      title: "An unpaid order is refused shipping",
      status: "active",
    },
    "FACT-UNPAID": {
      id: "FACT-UNPAID",
      type: "fact",
      title: "The order is unpaid",
      status: "active",
      fact_kind: "property_value",
    },
  };

  test("a matched fact that a requirement's scenario assumes is lifted to that requirement", async () => {
    const answer = await buildSearchAnswer(
      fakeKb(entities, [
        ["specified_by", "REQ-A", "SCEN-UNPAID"],
        ["assumes", "SCEN-UNPAID", "FACT-UNPAID"],
      ]),
      [match(entities["FACT-UNPAID"] as Row, 0.6)],
    );
    expect(answer.governing).toEqual([
      expect.objectContaining({
        id: "REQ-A",
        via: "fact FACT-UNPAID via SCEN-UNPAID",
      }),
    ]);
    expect(answer.ungoverned).toEqual([]);
  });

  test("an assumed fact whose scenario no requirement specifies stays ungoverned", async () => {
    const answer = await buildSearchAnswer(
      fakeKb(entities, [["assumes", "SCEN-UNPAID", "FACT-UNPAID"]]),
      [match(entities["FACT-UNPAID"] as Row, 0.6)],
    );
    expect(answer.governing).toEqual([]);
    expect(answer.ungoverned.map((row) => row.id)).toEqual(["FACT-UNPAID"]);
  });
});

describe("search answer byte ceiling", () => {
  const maxBytes = SEARCH_ANSWER_LIMITS.maxBytes;
  const size = (value: unknown) =>
    Buffer.byteLength(JSON.stringify(value), "utf8");
  const emptyVerdict = { status: "none", witnesses: [] } as const;
  const scope = { branch: null, snapshotId: "s", syncedAt: null };

  test("a single requirement with an oversized title is clipped to fit", async () => {
    const huge: Record<string, Row> = {
      "REQ-BIG": {
        id: "REQ-BIG",
        type: "req",
        title: "é".repeat(20_000),
        status: "open",
      },
    };
    const answer = await buildSearchAnswer(fakeKb(huge, []), [
      match(huge["REQ-BIG"] as Row, 0.9),
    ]);
    expect(size(answer)).toBeLessThanOrEqual(maxBytes);
    // A clipped title is neither a statement nor a reason.
    expect(answer.truncated).toBe(false);
    expect(answer.governing.map((req) => req.id)).toEqual(["REQ-BIG"]);
    expect(answer.governing[0]?.title.endsWith("…")).toBe(true);
  });

  test("many long-titled facts and large observations stay under the ceiling", async () => {
    const entities: Record<string, Row> = {
      "REQ-F": { id: "REQ-F", type: "req", title: "Facts", status: "open" },
    };
    const edges: [string, string, string][] = [];
    for (let index = 0; index < 12; index += 1) {
      const id = `FACT-${index}`;
      entities[id] = {
        id,
        type: "fact",
        title: `fact ${index} ${"x".repeat(9_000)}`,
        status: "active",
        fact_kind: "rule",
      };
      edges.push(["requires_rule", "REQ-F", id]);
    }
    const notes = Array.from({ length: 6 }, (_, index) =>
      match(
        {
          id: `FACT-NOTE-${index}`,
          type: "fact",
          title: "n".repeat(30_000),
          status: "active",
          fact_kind: "observation",
        },
        0.3,
      ),
    );
    const answer = await buildSearchAnswer(fakeKb(entities, edges), [
      match(entities["REQ-F"] as Row, 0.9),
      ...notes,
    ]);
    expect(size(answer)).toBeLessThanOrEqual(maxBytes);
    expect(answer.truncated).toBe(false);
    expect(answer.droppedEvidence).toBeGreaterThan(0);
    expect(answer.governing[0]?.id).toBe("REQ-F");
    expect(answer.governing[0]?.facts.length).toBeGreaterThan(0);
    expect(answer.observations.length).toBeGreaterThan(0);
  });

  test("large ADR excerpts are clipped and then dropped before any governing requirement", async () => {
    const entities: Record<string, Row> = {};
    const edges: [string, string, string][] = [];
    const files: Record<string, string> = {};
    const matches: IntentSearchMatch[] = [];
    for (let index = 0; index < 5; index += 1) {
      const req = `REQ-${index}-${"r".repeat(2_600)}`;
      const adr = `ADR-${index}`;
      entities[req] = { id: req, type: "req", title: "t", status: "open" };
      entities[adr] = {
        id: adr,
        type: "adr",
        title: "a",
        status: "accepted",
        source: `.kb/adr/${adr}.md`,
      };
      files[`.kb/adr/${adr}.md`] =
        `## Decision\n\n${"é".repeat(50_000)}. Second sentence.\n`;
      edges.push(["relates_to", req, adr]);
      matches.push(match(entities[req] as Row, 0.9 - index / 100));
    }
    const answer = await buildSearchAnswer(fakeKb(entities, edges), matches, {
      workspaceRoot: workspaceWith(files),
    });
    expect(size(answer)).toBeLessThanOrEqual(maxBytes);
    // Each requirement's id alone is 2.6 KB, so even the governing
    // requirements' own text had to give way in the end: the excerpts and
    // the rest of the evidence went first, then reasons (named by a marker
    // that shows them whole), and the answer says so.
    expect(answer.truncated).toBe(true);
    expect(answer.droppedEvidence).toBeGreaterThan(0);
    expect(answer.governing.length).toBeGreaterThan(0);
    expect(answer.governing[0]?.id.startsWith("REQ-0-")).toBe(true);
    for (const req of answer.governing) {
      expect(req.why.recorded).toBe(true);
      expect(req.why).toMatchObject({ from: "adr" });
      expect(
        "text" in req.why || ("cut" in req.why && req.why.cut !== undefined),
      ).toBe(true);
      expect(req.tests).toEqual([]);
      expect(req.facts).toEqual([]);
    }
    for (const adr of answer.rationale) {
      expect(adr.source).toBe(`.kb/adr/${adr.id}.md`);
      expect(adr.excerpt).toBeUndefined();
    }
  });

  test("a verdict keeps its status when its witnesses must be dropped", () => {
    const witness = (index: number) => ({
      check: "domain-contradictions" as const,
      status: "contradiction" as const,
      with: `REQ-${index}`,
      facts: [`FACT-${index}-${"f".repeat(6_000)}`],
      detail: "d".repeat(5_000),
    });
    const answer = fitSearchAnswer(
      {
        version: "kibi.search-answer.v1",
        governing: [
          {
            id: "REQ-C",
            title: "Contradicted",
            score: 1,
            via: "matched",
            why: { recorded: false },
            facts: [],
            scenarios: [],
            tests: [],
            adrs: [],
            verdict: {
              status: "contradiction",
              witnesses: [0, 1, 2, 3].map(witness),
            },
            exceptions: [],
            unknowns: [],
          },
        ],
        rationale: [],
        notGoverning: [],
        observations: [],
        ungoverned: [],
        scope,
        truncated: false,
        droppedEvidence: 0,
        note: "n",
      },
      maxBytes,
    );
    expect(size(answer)).toBeLessThanOrEqual(maxBytes);
    expect(answer.truncated).toBe(false);
    expect(answer.droppedEvidence).toBeGreaterThan(0);
    expect(answer.governing[0]?.verdict.status).toBe("contradiction");
    const witnesses = answer.governing[0]?.verdict.witnesses ?? [];
    expect(witnesses.length).toBeGreaterThan(0);
    expect(witnesses.length).toBeLessThan(4);
    for (const kept of witnesses)
      expect(Array.from(kept.detail).length).toBeLessThanOrEqual(
        SEARCH_ANSWER_LIMITS.detailChars,
      );
  });

  test("when ids alone exceed the ceiling, side lists go before the requirement's links", () => {
    const long = (prefix: string, index: number) =>
      `${prefix}-${index}-${"z".repeat(3_000)}`;
    const entity = (prefix: string, index: number) => ({
      id: long(prefix, index),
      title: "t",
    });
    const input: SearchAnswer = {
      version: "kibi.search-answer.v1",
      governing: [
        {
          ...entity("REQ", 0),
          score: 1,
          via: `supersedes ${long("REQ", 9)}`,
          why: { recorded: false },
          facts: [0, 1, 2, 3].map((index) => entity("FACT", index)),
          scenarios: [0, 1].map((index) => entity("SCEN", index)),
          tests: [0, 1].map((index) => ({
            ...entity("TEST", index),
            via: "direct",
          })),
          adrs: [entity("ADR", 0)],
          verdict: emptyVerdict,
          exceptions: [entity("REQ", 8)],
          unknowns: [
            {
              kind: "analysis_incomplete",
              detail: "x",
              entities: [long("FACT", 7)],
            },
          ],
        },
      ],
      rationale: [entity("ADR", 0)],
      notGoverning: [entity("REQ", 9)],
      observations: [entity("FACT-NOTE", 0)],
      ungoverned: [{ ...entity("FACT-LOOSE", 0), type: "fact", rank: 2 }],
      scope,
      truncated: false,
      droppedEvidence: 0,
      note: "n",
    };
    const answer = fitSearchAnswer(input, maxBytes);
    expect(size(answer)).toBeLessThanOrEqual(maxBytes);
    expect(answer.truncated).toBe(false);
    expect(answer.droppedEvidence).toBeGreaterThan(0);
    expect(answer.governing[0]?.id).toBe(long("REQ", 0));
    expect(answer.observations).toEqual([]);
    expect(answer.notGoverning).toEqual([]);
    expect(answer.ungoverned).toEqual([]);
    expect(answer.governing[0]?.exceptions).toEqual([]);
    expect(answer.governing[0]?.tests).toEqual([]);
    expect(answer.governing[0]?.scenarios).toEqual([]);
    // The facts are the last of the listed evidence to go.
    expect(answer.governing[0]?.facts).toEqual([]);
    expect(answer.governing[0]?.moreFacts?.count).toBe(4);
    expect(answer.scope).toEqual(scope);
  });

  test("a requirement's extra scenarios and tests go before another governing requirement", () => {
    const pad = "p".repeat(2_000);
    const requirement = (index: number) => ({
      id: `REQ-${index}`,
      title: "t",
      score: 1 - index / 10,
      via: "matched",
      why: { recorded: false } as const,
      facts: [],
      scenarios: [0, 1, 2].map((scenario) => ({
        id: `SCEN-${index}-${scenario}-${pad}`,
        title: "t",
      })),
      tests: [0, 1].map((test) => ({
        id: `TEST-${index}-${test}-${pad}`,
        title: "t",
        via: "direct" as const,
      })),
      adrs: [],
      verdict: emptyVerdict,
      exceptions: [],
      unknowns: [],
    });
    const input: SearchAnswer = {
      version: "kibi.search-answer.v1",
      governing: [0, 1].map(requirement),
      rationale: [],
      notGoverning: [],
      observations: [],
      ungoverned: [],
      scope,
      truncated: false,
      droppedEvidence: 0,
      note: "n",
    };
    // Ten 2 KB links do not fit: the last requirement's tests go first, then
    // one of the first's; both requirements stay with their statement and
    // reason.
    const answer = fitSearchAnswer(input, maxBytes);
    expect(size(answer)).toBeLessThanOrEqual(maxBytes);
    expect(answer.truncated).toBe(false);
    expect(answer.droppedEvidence).toBe(3);
    expect(answer.governing.map((req) => req.id)).toEqual(["REQ-0", "REQ-1"]);
    expect(answer.governing[1]?.tests).toHaveLength(0);
    expect(answer.governing[1]?.scenarios).toHaveLength(3);
    expect(answer.governing[0]?.tests).toHaveLength(1);
  });

  test("an answer already under the ceiling is returned unchanged", async () => {
    const answer = await buildSearchAnswer(fakeKb(ENTITIES, EDGES), [
      match(ENTITIES["REQ-NEW"] as Row, 0.9),
    ]);
    expect(fitSearchAnswer(answer, maxBytes)).toBe(answer);
    expect(answer.truncated).toBe(false);
  });
});

/** A requirement with five 3 KB facts, a reason, and a superseded row. */
const heavy = (statement?: string): SearchAnswer => ({
  version: "kibi.search-answer.v1",
  governing: [
    {
      id: "REQ-0",
      title: "t",
      score: 1,
      via: "matched",
      ...(statement === undefined ? {} : { statement }),
      why: { recorded: true, text: "r".repeat(280), from: "rationale" },
      facts: [0, 1, 2, 3, 4].map((index) => ({
        id: `FACT-${index}-${"q".repeat(3_000)}`,
        title: "t",
      })),
      scenarios: [],
      tests: [],
      adrs: [],
      verdict: { status: "none", witnesses: [] },
      exceptions: [],
      unknowns: [],
    },
  ],
  rationale: [],
  notGoverning: [{ id: `REQ-9-${"q".repeat(3_000)}`, title: "t" }],
  observations: [],
  ungoverned: [],
  scope: { branch: null, snapshotId: "s", syncedAt: null },
  truncated: false,
  droppedEvidence: 0,
  note: "n",
});

/** `heavy` with its facts and the superseded row gone, as the fit leaves it. */
const heavyWithoutFacts = (
  statement?: string,
  over: Partial<SearchAnswer["governing"][number]> = {},
): SearchAnswer => {
  const base = heavy(statement);
  const [req] = base.governing;
  return {
    ...base,
    notGoverning: [],
    droppedEvidence: 6,
    governing: [
      {
        ...(req as SearchAnswer["governing"][number]),
        facts: [],
        moreFacts: { count: 5, ask: 'kb_query({"id":"REQ-0"})' },
        ...over,
      },
    ],
  };
};

describe("a governing requirement's recorded reason", () => {
  const body = (...sections: string[]) => sections.join("\n\n");

  test("a reason cut to its limit says so and names the call that shows it whole", () => {
    const sentence = (n: number) => `Part ${n} ${"w".repeat(120)}.`;
    const rationale = Array.from({ length: 14 }, (_, n) => n + 1)
      .map(sentence)
      .join(" ");
    const why = requirementReason({ id: "REQ-LONG", rationale }, null, []);
    expect(why).toMatchObject({ recorded: true, from: "rationale" });
    if (!why.recorded) throw new Error("recorded");
    expect(Array.from(why.text as string).length).toBeLessThanOrEqual(1200);
    expect(why.cut).toMatch(/^reason cut: \d+ more sentences?; /);
    expect(why.cut).toContain('kb_query {"id":"REQ-LONG"} shows it whole');
    // A section's reason is marked the same way.
    const fromSection = requirementReason(
      { id: "REQ-LONG" },
      `Statement.\n\n## Why\n\n${rationale}`,
      [],
    );
    expect(fromSection).toMatchObject({ from: "section" });
    expect((fromSection as { cut?: string }).cut).toContain(
      'kb_query {"id":"REQ-LONG","includeBody":true} shows it whole',
    );
    // A reason of up to 1,200 characters is shown whole.
    const whole = requirementReason(
      {
        id: "REQ-LONG",
        rationale: [1, 2, 3, 4, 5, 6, 7, 8].map(sentence).join(" "),
      },
      null,
      [],
    );
    expect(whole).not.toHaveProperty("cut");
  });

  test("a single clipped sentence is marked, and a whole reason is not", () => {
    const clipped = requirementReason(
      { id: "REQ-ONE", rationale: `${"x".repeat(1400)}.` },
      null,
      [],
    );
    expect((clipped as { cut?: string }).cut).toContain(
      "a sentence is clipped",
    );
    expect(
      requirementReason(
        { id: "REQ-ONE", rationale: "Short. Whole." },
        null,
        [],
      ),
    ).not.toHaveProperty("cut");
    expect(reasonCutNote("REQ-ONE", ["A. B. C."], "A. … C.")).toContain(
      "1 more sentence;",
    );
  });

  test("the rationale field comes first", () => {
    expect(
      requirementReason(
        { id: "REQ-A", rationale: "Support asked for it. It cut refunds." },
        body("Statement.", "## Why", "Another reason."),
        ["An ADR decision."],
      ),
    ).toEqual({
      recorded: true,
      text: "Support asked for it. It cut refunds.",
      from: "rationale",
    });
  });

  test("then a Why section, before the Why this changed section", () => {
    expect(
      requirementReason(
        { id: "REQ-A" },
        body(
          "Statement.",
          "## Why this changed",
          "The **limit** moved to 9 after the audit.",
          "## Why",
          "Finance reconciles to the cent.",
        ),
        [],
      ),
    ).toEqual({
      recorded: true,
      text: "Finance reconciles to the cent.",
      from: "section",
    });
    expect(
      requirementReason(
        { id: "REQ-A" },
        body(
          "Statement.",
          "## Why",
          "Reason not stated.",
          "## Why this changed",
          "The limit moved to 9 after the audit.",
        ),
        [],
      ),
    ).toEqual({
      recorded: true,
      text: "The limit moved to 9 after the audit.",
      from: "why_this_changed",
    });
  });

  test("split and supersede notes are not a reason", () => {
    const reason = (...lines: string[]) =>
      requirementReason({ id: "REQ-A" }, body("Statement.", ...lines), []);
    expect(
      reason(
        "## Why this changed",
        "Split from REQ-B, which held three behaviors.",
        "## Context",
        "Finance reconciles to the cent.",
      ),
    ).toEqual({
      recorded: true,
      text: "Finance reconciles to the cent.",
      from: "section",
    });
    // A note section is skipped for a later section of the same kind.
    expect(
      reason(
        "## Why",
        "Superseded by REQ-C.",
        "## Context",
        "Audits need cents.",
      ),
    ).toEqual({ recorded: true, text: "Audits need cents.", from: "section" });
    expect(
      reason("## Why this changed", "- Replaces REQ-D.", "- The audit failed."),
    ).toEqual({
      recorded: true,
      text: "The audit failed.",
      from: "why_this_changed",
    });
    expect(
      reason("## Why this changed", "Supersedes REQ-E.\nThe audit failed."),
    ).toEqual({
      recorded: true,
      text: "The audit failed.",
      from: "why_this_changed",
    });
    expect(reason("## Why", "> Replaced by REQ-F.")).toEqual({
      recorded: false,
    });
    expect(
      requirementReason(
        { id: "REQ-A", rationale: "Split from REQ-B." },
        body("Statement.", "## Why", "Real."),
        [],
      ),
    ).toEqual({ recorded: true, text: "Real.", from: "section" });
    expect(
      requirementReason(
        { id: "REQ-A", rationale: "Audits need cents.\nSplit from REQ-B." },
        null,
        [],
      ),
    ).toEqual({
      recorded: true,
      text: "Audits need cents.",
      from: "rationale",
    });
  });

  test("a note is only a note when it opens its line", () => {
    expect(
      withoutChangeNotes([
        "It was split from REQ-B because it held two rules.",
        "Splitting from REQ-B helped.",
        "Split fromREQ-B",
        "  - Supersedes REQ-C.",
        ">Replaced by REQ-D.",
        "*Replaces REQ-E",
        "",
        "Kept.",
      ]),
    ).toEqual([
      "It was split from REQ-B because it held two rules.",
      "Splitting from REQ-B helped.",
      "Split fromREQ-B",
      "",
      "Kept.",
    ]);
  });

  test("then a Why, Rationale or Context section, at any level", () => {
    for (const heading of ["## Why", "### Rationale", "# Context and source"])
      expect(
        requirementReason(
          { id: "REQ-A" },
          body("Statement.", heading, "- Users churned at checkout."),
          ["An ADR decision."],
        ),
      ).toEqual({
        recorded: true,
        text: "Users churned at checkout.",
        from: "section",
      });
  });

  test("then the first linked ADR with an excerpt", () => {
    expect(
      requirementReason(
        { id: "REQ-A", rationale: "  " },
        body("Statement.", "## Why", "", "## Source", "> quote"),
        [undefined, "Allow a zero total."],
      ),
    ).toEqual({ recorded: true, text: "Allow a zero total.", from: "adr" });
  });

  test("a section that says no reason was stated records none", () => {
    expect(
      requirementReason(
        { id: "REQ-A" },
        body("Statement.", "## Context", "Reason not stated. Asked in review."),
        [],
      ),
    ).toEqual({ recorded: false });
  });

  test("a section that names who asked before saying no reason was stated records none", () => {
    for (const lines of [
      [
        "Asked by the owner in the project chat on 2026-11-10. Reason not stated.",
      ],
      ["Requested by the owner (chat); reason not stated."],
      ["- Asked by the owner", "- Source: chat", "- Reason", "  not stated"],
      [
        `Asked by the owner. ${"Background words. ".repeat(30)}Reason not stated.`,
      ],
    ])
      expect(
        requirementReason(
          { id: "REQ-A" },
          body("Statement.", "## Context", ...lines),
          [],
        ),
      ).toEqual({ recorded: false });
  });

  test("a rationale field that says no reason was stated records none", () => {
    expect(
      requirementReason(
        { id: "REQ-A", rationale: "Asked by the owner. Reason not stated." },
        null,
        [],
      ),
    ).toEqual({ recorded: false });
    expect(
      requirementReason(
        { id: "REQ-A", rationale: "Reason not stated" },
        body("Statement.", "## Why", "Users churned at checkout."),
        [],
      ),
    ).toEqual({
      recorded: true,
      text: "Users churned at checkout.",
      from: "section",
    });
  });

  test("no reason stated across a line break, or with extra spaces, records none", () => {
    expect(
      requirementReason(
        { id: "REQ-A", rationale: "Asked by the owner. Reason not\nstated." },
        null,
        [],
      ),
    ).toEqual({ recorded: false });
    for (const lines of [
      ["Asked by the owner. Reason not", "stated."],
      ["Asked by the owner. Reason not  stated."],
    ])
      expect(
        requirementReason(
          { id: "REQ-A" },
          body("Statement.", "## Context", ...lines),
          [],
        ),
      ).toEqual({ recorded: false });
  });

  test("nothing recorded, or no readable document, is marked", () => {
    expect(requirementReason({ id: "REQ-A" }, null, [])).toEqual({
      recorded: false,
    });
    expect(
      requirementReason({ id: "REQ-A" }, body("Statement.", "## Source"), []),
    ).toEqual({ recorded: false });
  });

  test("the text is at most the reason limit", () => {
    const reason = requirementReason(
      { id: "REQ-A", rationale: `${"w".repeat(1400)}. Next.` },
      null,
      [],
    );
    expect(reason.recorded).toBe(true);
    if (reason.recorded)
      expect(Array.from(reason.text ?? "").length).toBe(
        SEARCH_ANSWER_LIMITS.reasonChars,
      );
  });

  test("the answer carries each governing requirement's reason", async () => {
    const root = workspaceWith({
      ".kb/requirements/REQ-WHY.md": body(
        "---\nid: REQ-WHY\n---",
        "# Cap retries",
        "Retries are capped at 3.",
        "## Why",
        "The provider bans clients that retry more.",
      ),
    });
    const entities: Record<string, Row> = {
      "REQ-WHY": {
        id: "REQ-WHY",
        type: "req",
        title: "Cap retries",
        status: "open",
        source: ".kb/requirements/REQ-WHY.md",
      },
      "REQ-BARE": { id: "REQ-BARE", type: "req", title: "t", status: "open" },
    };
    const answer = await buildSearchAnswer(
      fakeKb(entities, []),
      [
        match(entities["REQ-WHY"] as Row, 0.9),
        match(entities["REQ-BARE"] as Row, 0.8),
      ],
      { workspaceRoot: root },
    );
    expect(answer.governing.map((req) => [req.id, req.why])).toEqual([
      [
        "REQ-WHY",
        {
          recorded: true,
          text: "The provider bans clients that retry more.",
          from: "section",
        },
      ],
      ["REQ-BARE", { recorded: false }],
    ]);
  });

  test("the requirement's facts go before its reason text", () => {
    const answer = fitSearchAnswer(heavy(), 8_000);
    expect(answer.notGoverning).toEqual([]);
    expect(answer.governing[0]?.why).toEqual({
      recorded: true,
      text: "r".repeat(280),
      from: "rationale",
    });
    expect(answer.governing[0]?.facts.length).toBe(2);
    expect(answer.truncated).toBe(false);
    expect(answer.droppedEvidence).toBe(4);
  });

  test("the reason text goes only once every fact is gone, and the cut names the call that shows it whole", () => {
    const answer = fitSearchAnswer(
      heavy(),
      Buffer.byteLength(JSON.stringify(heavyWithoutFacts()), "utf8") - 1,
    );
    expect(answer.governing[0]?.facts).toEqual([]);
    expect(answer.governing[0]?.moreFacts?.count).toBe(5);
    expect(answer.governing[0]?.why).toEqual({
      recorded: true,
      cut: 'reason cut to fit the answer; kb_query {"id":"REQ-0"} shows it whole',
      from: "rationale",
    });
    expect(answer.truncated).toBe(true);
  });
});

describe("who a recorded reason came from", () => {
  test("the approver, else the origin's kind, with the recorded date", () => {
    expect(
      reasonSource({
        kind: "agent",
        approved_by: " maintainer ",
        recorded_at: "2026-11-11T05:45:01.592Z",
      }),
    ).toEqual({ by: "maintainer", on: "2026-11-11" });
    expect(reasonSource({ kind: "human", recorded_at: "2026-10-27" })).toEqual({
      by: "human",
      on: "2026-10-27",
    });
    expect(reasonSource({ kind: "import", approved_by: "  " })).toStrictEqual({
      by: "import",
    });
    expect(
      reasonSource({ kind: "agent", recorded_at: "yesterday" }),
    ).toStrictEqual({ by: "agent" });
    // Only a date at the start of the timestamp counts.
    expect(
      reasonSource({ kind: "agent", recorded_at: "before 2026-11-11" }),
    ).toStrictEqual({ by: "agent" });
  });

  test("a migration origin, an unknown kind or no origin names no one", () => {
    expect(
      reasonSource({ kind: "migration", recorded_at: "2026-10-04" }),
    ).toBeUndefined();
    expect(reasonSource({ kind: "robot" })).toBeUndefined();
    expect(reasonSource({ approved_by: "maintainer" })).toBeUndefined();
    expect(reasonSource(null)).toBeUndefined();
    expect(reasonSource("agent")).toBeUndefined();
    expect(reasonSource(undefined)).toBeUndefined();
  });

  test("the requirement's own reason says who and when; an ADR's does not", () => {
    const origin = {
      kind: "agent",
      approved_by: "maintainer",
      recorded_at: "2026-11-11T05:45:01.592Z",
    };
    const said = { by: "maintainer", on: "2026-11-11" };
    expect(
      requirementReason(
        { id: "REQ-A", rationale: "Because.", origin },
        null,
        [],
      ),
    ).toEqual({ recorded: true, text: "Because.", from: "rationale", said });
    expect(
      requirementReason({ id: "REQ-A", origin }, "S.\n\n## Why\n\nSo.", []),
    ).toEqual({ recorded: true, text: "So.", from: "section", said });
    expect(
      requirementReason({ id: "REQ-A", origin }, null, ["ADR decision."]),
    ).toEqual({ recorded: true, text: "ADR decision.", from: "adr" });
    expect(requirementReason({ id: "REQ-A", origin }, null, [])).toEqual({
      recorded: false,
    });
  });
});

describe("a governing requirement's statement", () => {
  test("the authored semantic_text, flattened", () => {
    expect(
      requirementStatementOf(
        { id: "REQ-A", semantic_text: "  Totals round\n  to cents. " },
        "Body statement.",
      ),
    ).toBe("Totals round to cents.");
  });

  test("else the statement the body derives, without its context sections", () => {
    expect(
      requirementStatementOf(
        { id: "REQ-A", semantic_text: "  " },
        "# Title\n\n- Retries stop at 3.\n\n## Why\n\nThe provider bans more.",
      ),
    ).toBe("Retries stop at 3.");
  });

  test("nothing when neither holds prose", () => {
    expect(requirementStatementOf({ id: "REQ-A" }, null)).toBeUndefined();
    expect(
      requirementStatementOf({ id: "REQ-A" }, "## Why\n\nOnly a reason."),
    ).toBeUndefined();
  });

  test("whole up to 1,200 characters, else cut", () => {
    const statement = requirementStatementOf(
      { id: "REQ-A", semantic_text: "s".repeat(1300) },
      null,
    );
    expect(Array.from(statement ?? "").length).toBe(
      SEARCH_ANSWER_LIMITS.statementChars,
    );
    expect(SEARCH_ANSWER_LIMITS.statementChars).toBe(1200);
    expect(statement?.endsWith("…")).toBe(true);
    expect(
      requirementStatementOf(
        { id: "REQ-A", semantic_text: "s".repeat(1200) },
        null,
      ),
    ).toBe("s".repeat(1200));
  });

  test("a cut statement names the kb_query call that shows it whole", () => {
    const long = "s".repeat(1201);
    expect(
      requirementStatementCut({ id: "REQ-A", semantic_text: long }, null),
    ).toBe('statement cut: kb_query {"id":"REQ-A"} shows it whole');
    // A statement the body derives is returned only with the body.
    expect(
      requirementStatementCut({ id: "REQ-A" }, `# Title\n\n- ${long}\n`),
    ).toBe(
      'statement cut: kb_query {"id":"REQ-A","includeBody":true} shows it whole',
    );
    expect(
      requirementStatementCut(
        { id: "REQ-A", semantic_text: "s".repeat(1200) },
        null,
      ),
    ).toBeUndefined();
  });

  test("the answer gives each governing requirement's statement", async () => {
    const root = workspaceWith({
      ".kb/requirements/REQ-BODY.md":
        "---\nid: REQ-BODY\n---\n\nRetries stop at 3.\n\n## Why\n\nBans.\n",
    });
    const entities: Record<string, Row> = {
      "REQ-TEXT": {
        id: "REQ-TEXT",
        type: "req",
        title: "Round",
        status: "open",
        semantic_text: "Totals round to cents.",
      },
      "REQ-BODY": {
        id: "REQ-BODY",
        type: "req",
        title: "Retries",
        status: "open",
        source: ".kb/requirements/REQ-BODY.md",
      },
      "REQ-BARE": { id: "REQ-BARE", type: "req", title: "t", status: "open" },
    };
    const answer = await buildSearchAnswer(
      fakeKb(entities, []),
      [
        match(entities["REQ-TEXT"] as Row, 0.9),
        match(entities["REQ-BODY"] as Row, 0.8),
        match(entities["REQ-BARE"] as Row, 0.7),
      ],
      { workspaceRoot: root },
    );
    expect(answer.governing.map((req) => [req.id, req.statement])).toEqual([
      ["REQ-TEXT", "Totals round to cents."],
      ["REQ-BODY", "Retries stop at 3."],
      ["REQ-BARE", undefined],
    ]);
    expect("statement" in (answer.governing[2] as object)).toBe(false);
  });

  test("the statement outlasts the reason text when the answer must shrink", () => {
    const statement = "s".repeat(300);
    const reasonCut = heavyWithoutFacts(statement, {
      why: {
        recorded: true,
        cut: 'reason cut to fit the answer; kb_query {"id":"REQ-0"} shows it whole',
        from: "rationale",
      },
    });
    const size = (value: unknown) =>
      Buffer.byteLength(JSON.stringify(value), "utf8");
    // Room for the statement and the cut reason, not for the whole reason.
    const keepsStatement = fitSearchAnswer(heavy(statement), size(reasonCut));
    expect(keepsStatement.governing[0]?.statement).toBe(statement);
    expect(keepsStatement.governing[0]?.why).toHaveProperty("cut");
    expect(keepsStatement.truncated).toBe(true);
    // Less room: the statement goes too.
    const noStatement = fitSearchAnswer(
      heavy(statement),
      size(reasonCut) - 100,
    );
    expect("statement" in (noStatement.governing[0] as object)).toBe(false);
    expect(noStatement.truncated).toBe(true);
    expect(noStatement.governing).toHaveLength(1);
  });
});

describe("fact calls in a summary answer", () => {
  const entities: Record<string, Row> = {
    "REQ-ROLES": {
      id: "REQ-ROLES",
      type: "req",
      title: "Admins hold at most two roles",
      status: "open",
    },
    "FACT-LIMIT": {
      id: "FACT-LIMIT",
      type: "fact",
      title: "at most two roles per user",
      status: "active",
      fact_kind: "property_value",
      subject_key: "user.role_assignment",
      property_key: "max_roles",
      operator: "lte",
      value_type: "int",
      value_int: "2",
    },
    "FACT-LOOSE": {
      id: "FACT-LOOSE",
      type: "fact",
      title: "bob has the admin role",
      status: "active",
      fact_kind: "predicate",
      predicate_name: "has_role",
      predicate_args: ["bob", "admin"],
    },
  };
  const edges = [["requires_property", "REQ-ROLES", "FACT-LIMIT"]] as const;
  const matches = () => [
    match(entities["FACT-LOOSE"] as Row, 0.95),
    match(entities["REQ-ROLES"] as Row, 0.9),
  ];

  test("summary keeps each fact's claim and omits ask, default active status, title, empty lists and static note except the why line", async () => {
    const answer = await buildSearchAnswer(fakeKb(entities, edges), matches(), {
      detail: "summary",
    });
    expect(answer.governing[0]?.facts).toEqual([
      {
        id: "FACT-LIMIT",
        factKind: "property_value",
        claim: "user.role_assignment max_roles lte 2",
      },
    ]);
    expect(answer.ungoverned).toEqual([
      {
        id: "FACT-LOOSE",
        factKind: "predicate",
        claim: "has_role(bob, admin)",
        type: "fact",
        rank: 1,
      },
    ]);
    // Situational warning about ungoverned top match is preserved; of the
    // static boilerplate only the one-line why guidance stays.
    expect(answer.note).toContain("FACT-LOOSE");
    expect(answer.note?.endsWith(SUMMARY_WHY_NOTE)).toBe(true);
    expect(answer.note).not.toContain("Use kb_check and kb_coverage");
    // Empty lists and verdict:none are omitted in summary mode.
    expect(answer.rationale).toBeUndefined();
    expect(answer.governing[0]?.verdict).toBeUndefined();
    expect(answer.governing[0]?.adrs).toBeUndefined();
  });

  test("full, the default, keeps the calls", async () => {
    for (const options of [{ detail: "full" as const }, {}]) {
      const answer = await buildSearchAnswer(
        fakeKb(entities, edges),
        matches(),
        options,
      );
      expect(answer.governing[0]?.facts[0]?.ask).toBe(
        'kb_query({"subjectKey":"user.role_assignment","propertyKey":"max_roles"})',
      );
      expect(answer.ungoverned[0]?.ask).toBe(
        'kb_query({"predicate":"has_role","args":["bob","admin"]})',
      );
    }
  });
});

describe("the digest's name for the governing list", () => {
  test("close top matches make a non-empty list candidates", () => {
    expect(governingLabel(true, 2)).toBe(
      "Candidate requirements, not confirmed to govern",
    );
  });

  test("a clear ranking or an empty list keeps the governing name", () => {
    expect(governingLabel(false, 2)).toBe("Governing");
    expect(governingLabel(true, 0)).toBe("Governing");
  });
});

describe("what governs leads the answer and only a governing cut truncates it", () => {
  const sentence = (n: number) => `Part ${n} ${"w".repeat(120)}.`;
  const longReason = Array.from({ length: 14 }, (_, n) => n + 1)
    .map(sentence)
    .join(" ");
  const req = (id: string, over: Row = {}): Row => ({
    id,
    type: "req",
    title: `${id} title`,
    status: "open",
    ...over,
  });
  const ask = (entities: Record<string, Row>, ids: string[]) =>
    buildSearchAnswer(
      fakeKb(entities, []),
      ids.map((id, index) => match(entities[id] as Row, 0.9 - index / 100)),
    ) as Promise<SearchAnswer>;

  test("the answer opens with the governing requirements, each with its id, title, statement and reason", async () => {
    const entities = {
      "REQ-A": req("REQ-A", {
        semantic_text: "A must hold.",
        rationale: "Because of B.",
      }),
    };
    const answer = await ask(entities, ["REQ-A"]);
    expect(Object.keys(answer)[0]).toBe("governing");
    expect(Object.keys(answer.governing[0] as object).slice(0, 4)).toEqual([
      "id",
      "title",
      "statement",
      "why",
    ]);
    expect(Object.keys(answer.governing[0]?.why as object)).toEqual([
      "recorded",
      "text",
      "from",
    ]);
    // Evidence, look-alike rows and notes follow.
    expect(Object.keys(answer).indexOf("rationale")).toBeGreaterThan(
      Object.keys(answer).indexOf("governing"),
    );
    expect(Object.keys(answer).at(-1)).toBe("note");
  });

  test("a reason cut at 1,200 characters carries its marker right after the reason text and flags the answer", async () => {
    const answer = await ask(
      { "REQ-A": req("REQ-A", { rationale: longReason }) },
      ["REQ-A"],
    );
    const why = answer.governing[0]?.why;
    expect(Object.keys(why as object).slice(0, 3)).toEqual([
      "recorded",
      "text",
      "cut",
    ]);
    expect((why as { cut: string }).cut).toContain(
      'kb_query {"id":"REQ-A"} shows it whole',
    );
    expect(answer.truncated).toBe(true);
    expect(answer.droppedEvidence).toBe(0);
  });

  test("a statement shortened at 1,200 characters is marked and flags the answer, one that fits is not", async () => {
    const long = await ask(
      { "REQ-A": req("REQ-A", { semantic_text: "s".repeat(1201) }) },
      ["REQ-A"],
    );
    expect(long.governing[0]?.statement?.endsWith("…")).toBe(true);
    expect(long.governing[0]?.statementCut).toBe(
      'statement cut: kb_query {"id":"REQ-A"} shows it whole',
    );
    expect(long.truncated).toBe(true);
    const exact = await ask(
      { "REQ-A": req("REQ-A", { semantic_text: "s".repeat(1200) }) },
      ["REQ-A"],
    );
    expect(exact.governing[0]?.statement).toBe("s".repeat(1200));
    expect(exact.governing[0]).not.toHaveProperty("statementCut");
    expect(exact.truncated).toBe(false);
    // A 301-character statement is now shown whole.
    const mid = await ask(
      { "REQ-A": req("REQ-A", { semantic_text: "s".repeat(301) }) },
      ["REQ-A"],
    );
    expect(mid.governing[0]?.statement).toBe("s".repeat(301));
    expect(mid.truncated).toBe(false);
  });

  test("a governing requirement left out flags the answer", async () => {
    const entities = Object.fromEntries(
      [0, 1, 2, 3, 4, 5].map((index) => [`REQ-${index}`, req(`REQ-${index}`)]),
    );
    const answer = await ask(entities, Object.keys(entities).slice(0, 6));
    expect(answer.governing).toHaveLength(SEARCH_ANSWER_LIMITS.governing);
    expect(answer.truncated).toBe(true);
  });

  test("evidence left out is counted and does not flag the answer", async () => {
    const entities: Record<string, Row> = {
      "REQ-A": req("REQ-A", { semantic_text: "A must hold." }),
    };
    const edges: [string, string, string][] = [];
    for (let index = 0; index < 6; index += 1) {
      const id = `SCEN-${index}`;
      entities[id] = { id, type: "scenario", title: id, status: "active" };
      edges.push(["specified_by", "REQ-A", id]);
    }
    const answer = (await buildSearchAnswer(fakeKb(entities, edges), [
      match(entities["REQ-A"] as Row, 0.9),
    ])) as SearchAnswer;
    expect(answer.governing[0]?.scenarios).toHaveLength(
      SEARCH_ANSWER_LIMITS.perRequirement,
    );
    expect(answer.droppedEvidence).toBe(
      6 - SEARCH_ANSWER_LIMITS.perRequirement,
    );
    expect(answer.truncated).toBe(false);
  });

  test("a summary answer keeps the same order and counts", () => {
    const answer = fitSearchAnswer(heavy(), 8_000);
    const compact = compactSearchAnswer(answer);
    expect(Object.keys(compact)[0]).toBe("governing");
    expect(compact.droppedEvidence).toBe(answer.droppedEvidence);
    expect("truncated" in compact).toBe(false);
    const cut = compactSearchAnswer({ ...answer, truncated: true });
    expect(Object.keys(cut).slice(0, 3)).toEqual([
      "governing",
      "truncated",
      "droppedEvidence",
    ]);
    const clean = compactSearchAnswer({ ...answer, droppedEvidence: 0 });
    expect("droppedEvidence" in clean).toBe(false);
  });
});

describe("the answer's trim steps", () => {
  test("evidence goes one piece at a time, and nothing is left to take from a bare answer", () => {
    const bare = fitSearchAnswer(heavyWithoutFacts("s"), 1_000_000);
    const stripped = {
      ...bare,
      governing: bare.governing.map((req) => {
        const { moreFacts: _more, ...rest } = req;
        return rest;
      }),
    };
    expect(trimEvidenceStep(stripped)).toBeNull();
    const withRow = {
      ...stripped,
      observations: [{ id: "O", title: "o" }],
    };
    expect(trimEvidenceStep(withRow)).toMatchObject({
      observations: [],
      droppedEvidence: withRow.droppedEvidence + 1,
      truncated: false,
    });
  });

  test("a requirement is cut in the order reason, statement, title, requirement, and flags the answer", () => {
    const first = heavyWithoutFacts("s".repeat(300), {
      title: "t".repeat(400),
      via: "v".repeat(400),
      statementCut: 'statement cut: kb_query {"id":"REQ-0"} shows it whole',
    });
    const reason = trimGoverningStep(first) as SearchAnswer;
    expect(reason.governing[0]?.why).toHaveProperty("cut");
    expect(reason.truncated).toBe(true);
    const statement = trimGoverningStep(reason) as SearchAnswer;
    expect(statement.governing[0]).not.toHaveProperty("statement");
    expect(statement.governing[0]).not.toHaveProperty("statementCut");
    const clipped = trimGoverningStep(statement) as SearchAnswer;
    expect(clipped.governing[0]?.title).toHaveLength(160);
    expect(clipped.governing[0]?.via).toHaveLength(160);
    const gone = trimGoverningStep(clipped) as SearchAnswer;
    expect(gone.governing).toEqual([]);
    expect(trimGoverningStep(gone)).toBeNull();
  });

  test("dropping a statement alone flags the answer, and a long via alone is clipped", () => {
    const unrecorded = { recorded: false as const };
    const withStatement = trimGoverningStep(
      heavyWithoutFacts("s".repeat(300), { why: unrecorded }),
    ) as SearchAnswer;
    expect(withStatement.governing[0]).not.toHaveProperty("statement");
    expect(withStatement.truncated).toBe(true);
    const viaOnly = heavyWithoutFacts(undefined, {
      why: unrecorded,
      title: "short",
      via: "v".repeat(400),
    });
    const clipped = trimGoverningStep({
      ...viaOnly,
      governing: viaOnly.governing.map(
        ({ statement: _statement, statementCut: _cut, ...rest }) => rest,
      ),
    }) as SearchAnswer;
    expect(clipped.governing[0]?.title).toBe("short");
    expect(clipped.governing[0]?.via).toHaveLength(160);
  });

  test("an unrecorded reason and a reason already cut are skipped", () => {
    const base = heavyWithoutFacts();
    const bare = {
      ...base,
      governing: [
        {
          ...(base.governing[0] as SearchAnswer["governing"][number]),
          why: { recorded: false as const },
        },
      ],
    };
    // No reason text, no statement and a short title: the requirement goes.
    const next = trimGoverningStep(bare) as SearchAnswer;
    expect(next.governing).toEqual([]);
    expect(next.truncated).toBe(true);
  });
});

describe("body reads", () => {
  test("a body shared by several requirements is read once", async () => {
    const root = workspaceWith({
      ".kb/requirements/SHARED.md": "---\nid: A\n---\n\nStatement.\n",
    });
    const entities = {
      "REQ-A": {
        id: "REQ-A",
        type: "req",
        title: "A",
        status: "open",
        source: ".kb/requirements/SHARED.md",
      },
      "REQ-B": {
        id: "REQ-B",
        type: "req",
        title: "B",
        status: "open",
        source: ".kb/requirements/SHARED.md",
      },
    };
    const read = spyOn(fsPromises, "readFile");
    try {
      await buildSearchAnswer(
        fakeKb(entities, []),
        [match(entities["REQ-A"], 1), match(entities["REQ-B"], 0.9)],
        { workspaceRoot: root },
      );
      const bodyReads = read.mock.calls.filter(([file]) =>
        String(file).endsWith("SHARED.md"),
      );
      expect(bodyReads).toHaveLength(1);
    } finally {
      read.mockRestore();
    }
  });
});
