import { describe, expect, test } from "bun:test";
import { stripVTControlCharacters as stripAnsi } from "node:util";
import {
  renderCoverageTable,
  renderDiscoveryTable,
} from "../../src/commands/discovery-table.js";
import { cardSubjectsNote } from "../../src/decision-search.js";

const render = (payload: unknown) => {
  const text = renderDiscoveryTable(payload);
  return text === null ? null : stripAnsi(text);
};
const coverage = (payload: Record<string, unknown>) =>
  stripAnsi(renderCoverageTable(payload));

describe("renderDiscoveryTable governing requirements", () => {
  const search = (governing: unknown[]) =>
    render({
      count: 1,
      queryAnalysis: { unit: "decision" },
      answer: { governing },
      results: [],
    }) as string;

  test("shows what each governing requirement says and why, under the Governing line", () => {
    const text = search([
      {
        id: "REQ-a",
        statement: "Discounts never exceed 50 percent.",
        why: { recorded: true, text: "Margins turn negative above that." },
      },
    ]);
    expect(text).toContain(
      "Governing: REQ-a.\n  REQ-a: Discounts never exceed 50 percent.\n    Why: Margins turn negative above that.\nSearch results: 1 total",
    );
  });

  test("keeps the cut markers and says when no reason is recorded", () => {
    const text = search([
      {
        id: "REQ-a",
        statement: "Long statement",
        statementCut: "kb_query id REQ-a",
        why: {
          recorded: true,
          text: "Long reason",
          cut: "20 more sentences: kb_query id REQ-a",
        },
      },
      { id: "REQ-b", why: { recorded: false } },
      { id: "REQ-c" },
    ]);
    expect(text).toContain("(statement cut: kb_query id REQ-a)");
    expect(text).toContain(
      "(reason cut: 20 more sentences: kb_query id REQ-a)",
    );
    // A requirement that states nothing and records no reason adds no line.
    expect(text).not.toContain("REQ-c:");
    expect(text).toContain("    Why: no reason is recorded.");
  });
});

describe("renderDiscoveryTable dispatch", () => {
  test("renders nothing for values it does not know", () => {
    for (const value of [
      null,
      undefined,
      "text",
      5,
      {},
      { branch: 1, syncState: "x" },
      { branch: "main" },
      { nodes: [] },
      { edges: [] },
      { nodes: [], edges: "x" },
      { rows: "x", summary: {} },
    ]) {
      expect(render(value)).toBeNull();
    }
  });

  test("renders search results", () => {
    expect(
      render({
        count: 3,
        results: [
          {
            entity: { id: "REQ-1", type: "req", title: "Login" },
            score: 0.5,
            reasons: ["title", "tag"],
            snippet: "user logs in",
          },
          { entity: null, reasons: "x", score: 0 },
          5,
        ],
      }),
    ).toMatchInlineSnapshot(`
      "Search results: 3 total
      ┌────────────────────┬──────────┬────────────────────────────────┬────────┬────────────────────────────┬────────────────────────────────────────────┐
      │ ID                 │ Type     │ Title                          │ Score  │ Reasons                    │ Snippet                                    │
      ├────────────────────┼──────────┼────────────────────────────────┼────────┼────────────────────────────┼────────────────────────────────────────────┤
      │ REQ-1              │ req      │ Login                          │ 0.5    │ title, tag                 │ user logs in                               │
      ├────────────────────┼──────────┼────────────────────────────────┼────────┼────────────────────────────┼────────────────────────────────────────────┤
      │ -                  │ -        │ -                              │ 0      │                            │ -                                          │
      ├────────────────────┼──────────┼────────────────────────────────┼────────┼────────────────────────────┼────────────────────────────────────────────┤
      │ -                  │ -        │ -                              │ -      │                            │ -                                          │
      └────────────────────┴──────────┴────────────────────────────────┴────────┴────────────────────────────┴────────────────────────────────────────────┘"
    `);
    expect(render({ results: [] })).toMatchInlineSnapshot(`
      "Search results: - total
      ┌────────────────────┬──────────┬────────────────────────────────┬────────┬────────────────────────────┬────────────────────────────────────────────┐
      │ ID                 │ Type     │ Title                          │ Score  │ Reasons                    │ Snippet                                    │
      └────────────────────┴──────────┴────────────────────────────────┴────────┴────────────────────────────┴────────────────────────────────────────────┘"
    `);
  });

  test("renders decision search digest header and card line", () => {
    const weakText = render({
      count: 1,
      queryAnalysis: {
        unit: "decision",
        weak: true,
        ambiguous: false,
        uncoveredTerms: ["polishword"],
        hints: { items: [{ id: "REQ-hint-1", title: "Hint", score: 0.4 }] },
      },
      results: [
        {
          entity: { id: "REQ-card-1", type: "req", title: "Card title" },
          score: 0.01,
          reasons: ["linked to code here"],
          line: "REQ-card-1: Card title — Full card statement",
        },
      ],
    });
    expect(weakText).toContain(
      "No strong match in this workspace's scope; showing nearest decisions (not confirmed to govern).",
    );
    expect(weakText).toContain("Not in any card: polishword.");
    expect(weakText).toContain("Related by meaning: REQ-hint-1.");
    expect(weakText).toContain("REQ-card-1: Card title — Full card");
    expect(weakText).toContain("statement");

    const ambiguousText = render({
      count: 2,
      queryAnalysis: { unit: "decision", weak: false, ambiguous: true },
      answer: { governing: [{ id: "REQ-a" }, { id: "REQ-b" }] },
      results: [],
    });
    expect(ambiguousText).toContain(
      "Candidate requirements, not confirmed to govern: REQ-a, REQ-b.",
    );
  });

  test("renders branch status", () => {
    expect(
      render({
        branch: "main",
        syncState: "fresh",
        dirty: false,
        snapshotId: "",
        syncedAt: null,
        kbPath: "/kb",
      }),
    ).toMatchInlineSnapshot(`
      "┌──────────────────┬────────────────────────────────────────────────────────────────────────┐
      │ Field            │ Value                                                                  │
      ├──────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Branch           │ main                                                                   │
      ├──────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Sync State       │ fresh                                                                  │
      ├──────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Dirty            │ false                                                                  │
      ├──────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Snapshot         │ -                                                                      │
      ├──────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Synced At        │ -                                                                      │
      ├──────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ KB Path          │ /kb                                                                    │
      └──────────────────┴────────────────────────────────────────────────────────────────────────┘"
    `);
  });

  test("renders a graph", () => {
    expect(
      render({
        nodes: [{ id: "A", type: "req", title: "T", status: "active" }, null],
        edges: [{ type: "covers", from: "B", to: "A" }],
        truncated: true,
      }),
    ).toMatchInlineSnapshot(`
      "Nodes: 2  Edges: 1  Truncated: true

      ┌──────────────────────┬──────────┬────────────────────────────────────┬────────────┐
      │ Node ID              │ Type     │ Title                              │ Status     │
      ├──────────────────────┼──────────┼────────────────────────────────────┼────────────┤
      │ A                    │ req      │ T                                  │ active     │
      ├──────────────────────┼──────────┼────────────────────────────────────┼────────────┤
      │ -                    │ -        │ -                                  │ -          │
      └──────────────────────┴──────────┴────────────────────────────────────┴────────────┘

      ┌──────────────────┬──────────────────────┬──────────────────────┐
      │ Relationship     │ From                 │ To                   │
      ├──────────────────┼──────────────────────┼──────────────────────┤
      │ covers           │ B                    │ A                    │
      └──────────────────┴──────────────────────┴──────────────────────┘"
    `);
  });

  test("renders gaps, also for a status-like payload with rows", () => {
    expect(
      render({
        count: 1,
        rows: [
          {
            id: "REQ-1",
            type: "req",
            status: "open",
            missingRelationships: ["covers", null],
            presentRelationships: [],
            source: "a.md",
          },
          "junk",
        ],
      }),
    ).toMatchInlineSnapshot(`
      "Gap rows: 1
      ┌────────────────────┬──────────┬────────────┬────────────────────────┬────────────────────────┬────────────────────────────────────────┐
      │ ID                 │ Type     │ Status     │ Missing                │ Present                │ Source                                 │
      ├────────────────────┼──────────┼────────────┼────────────────────────┼────────────────────────┼────────────────────────────────────────┤
      │ REQ-1              │ req      │ open       │ covers, -              │ -                      │ a.md                                   │
      ├────────────────────┼──────────┼────────────┼────────────────────────┼────────────────────────┼────────────────────────────────────────┤
      │ -                  │ -        │ -          │ -                      │ -                      │ -                                      │
      └────────────────────┴──────────┴────────────┴────────────────────────┴────────────────────────┴────────────────────────────────────────┘"
    `);
    expect(render({ branch: "main", syncState: 1, rows: [] })).toBe(
      render({ rows: [] }),
    );
    expect(render({ rows: [], summary: null })).toBe(render({ rows: [] }));
  });

  test("renders coverage when rows come with a summary", () => {
    const payload = { rows: [], summary: { total: 1 } };
    expect(render(payload)).toBe(coverage(payload));
  });
});

describe("renderCoverageTable", () => {
  test("groups link and proof metrics for requirement rows", () => {
    expect(
      coverage({
        summary: {
          linkCoverageScope: "priority_must",
          total: 2,
          covered: null,
          proofTested: 1,
          evidenceLevels: { tested: 1, none: null },
          evidenceFloors: ["a", "b"],
        },
        rows: [
          {
            id: "REQ-1",
            status: "active",
            priority: "must",
            coverageStatus: "covered",
            coverageDepth: "deep",
            proofStatus: "tested",
            evidenceLevel: "tested",
            claimSummary: { applicable: 4, proved: 3 },
            evidenceFloor: { required: "tested", status: "below_floor" },
            scenarioCount: 1,
            testCount: 2,
            transitiveSymbolCount: 3,
            gaps: ["x"],
            proofGaps: [],
          },
          {
            id: "REQ-2",
            claimSummary: { applicable: 2, proved: "?" },
            evidenceFloor: { required: "tested", status: 5 },
          },
          { id: "REQ-3", claimSummary: { applicable: 0 } },
          {
            id: "REQ-4",
            claimSummary: { applicable: "2" },
            evidenceFloor: null,
          },
          {
            id: "REQ-5",
            claimSummary: null,
            evidenceFloor: { required: "unverified", status: "met" },
          },
          { id: "REQ-6", claimSummary: 3, evidenceFloor: { required: 1 } },
          { id: "REQ-7", evidenceFloor: "tested" },
        ],
      }),
    ).toMatchInlineSnapshot(`
      "┌────────────────────────┬────────────────┐
      │ Metric                 │ Value          │
      ├────────────────────────┼────────────────┤
      │ Links (priority: must) │                │
      ├────────────────────────┼────────────────┤
      │   total                │ 2              │
      ├────────────────────────┼────────────────┤
      │   covered              │ -              │
      ├────────────────────────┼────────────────┤
      │ Proof (evidence)       │                │
      ├────────────────────────┼────────────────┤
      │   proofTested          │ 1              │
      ├────────────────────────┼────────────────┤
      │   evidenceLevels       │ tested=1       │
      │                        │ none=-         │
      ├────────────────────────┼────────────────┤
      │   evidenceFloors       │ a,b            │
      └────────────────────────┴────────────────┘

      ┌────────────────────┬────────────┬────────────┬──────────────────┬────────────────────────────────────┬────────────┬────────────┬────────────┬────────┬────────┬──────────┬────────────────────────┬────────────────────────────────────┐
      │ ID                 │ Status     │ Priority   │ Coverage         │ Depth                              │ Proof      │ Evidence   │ Floor      │ Scen   │ Tests  │ Symbols  │ Structural gaps        │ Proof gaps                         │
      ├────────────────────┼────────────┼────────────┼──────────────────┼────────────────────────────────────┼────────────┼────────────┼────────────┼────────┼────────┼──────────┼────────────────────────┼────────────────────────────────────┤
      │ REQ-1              │ active     │ must       │ covered          │ deep                               │ tested     │ tested     │ tested     │ 1      │ 2      │ 3        │ x                      │ -                                  │
      │                    │            │            │                  │                                    │            │ 3/4 claims │ below      │        │        │          │                        │                                    │
      │                    │            │            │                  │                                    │            │ proved     │ floor      │        │        │          │                        │                                    │
      ├────────────────────┼────────────┼────────────┼──────────────────┼────────────────────────────────────┼────────────┼────────────┼────────────┼────────┼────────┼──────────┼────────────────────────┼────────────────────────────────────┤
      │ REQ-2              │ -          │ -          │ -                │ -                                  │ -          │ -          │ tested     │ -      │ -      │ -        │ -                      │ -                                  │
      │                    │            │            │                  │                                    │            │ 0/2 claims │            │        │        │          │                        │                                    │
      │                    │            │            │                  │                                    │            │ proved     │            │        │        │          │                        │                                    │
      ├────────────────────┼────────────┼────────────┼──────────────────┼────────────────────────────────────┼────────────┼────────────┼────────────┼────────┼────────┼──────────┼────────────────────────┼────────────────────────────────────┤
      │ REQ-3              │ -          │ -          │ -                │ -                                  │ -          │ -          │            │ -      │ -      │ -        │ -                      │ -                                  │
      ├────────────────────┼────────────┼────────────┼──────────────────┼────────────────────────────────────┼────────────┼────────────┼────────────┼────────┼────────┼──────────┼────────────────────────┼────────────────────────────────────┤
      │ REQ-4              │ -          │ -          │ -                │ -                                  │ -          │ -          │            │ -      │ -      │ -        │ -                      │ -                                  │
      ├────────────────────┼────────────┼────────────┼──────────────────┼────────────────────────────────────┼────────────┼────────────┼────────────┼────────┼────────┼──────────┼────────────────────────┼────────────────────────────────────┤
      │ REQ-5              │ -          │ -          │ -                │ -                                  │ -          │ -          │            │ -      │ -      │ -        │ -                      │ -                                  │
      ├────────────────────┼────────────┼────────────┼──────────────────┼────────────────────────────────────┼────────────┼────────────┼────────────┼────────┼────────┼──────────┼────────────────────────┼────────────────────────────────────┤
      │ REQ-6              │ -          │ -          │ -                │ -                                  │ -          │ -          │            │ -      │ -      │ -        │ -                      │ -                                  │
      ├────────────────────┼────────────┼────────────┼──────────────────┼────────────────────────────────────┼────────────┼────────────┼────────────┼────────┼────────┼──────────┼────────────────────────┼────────────────────────────────────┤
      │ REQ-7              │ -          │ -          │ -                │ -                                  │ -          │ -          │            │ -      │ -      │ -        │ -                      │ -                                  │
      └────────────────────┴────────────┴────────────┴──────────────────┴────────────────────────────────────┴────────────┴────────────┴────────────┴────────┴────────┴──────────┴────────────────────────┴────────────────────────────────────┘"
    `);
  });

  test("lists link metrics alone for symbol rows", () => {
    expect(
      coverage({
        summary: { linkCoverageScope: "all", total: 2, covered: 1 },
        rows: [
          {
            id: "SYM-1",
            traceabilityRole: "production",
            type: "symbol",
            coverageStatus: "covered",
            directRequirementCount: 1,
            testCount: 2,
            executableTestCount: 0,
            count: 3,
            gaps: [],
          },
          { id: "SYM-2", type: "symbol" },
        ],
      }),
    ).toMatchInlineSnapshot(`
      "┌────────────────────────┬────────────────┐
      │ Metric                 │ Value          │
      ├────────────────────────┼────────────────┤
      │ total                  │ 2              │
      ├────────────────────────┼────────────────┤
      │ covered                │ 1              │
      └────────────────────────┴────────────────┘

      ┌────────────────────┬──────────┬──────────────────┬────────────────────────────┬────────────────────────────┐
      │ ID                 │ Type     │ Coverage         │ Details                    │ Gaps                       │
      ├────────────────────┼──────────┼──────────────────┼────────────────────────────┼────────────────────────────┤
      │ SYM-1              │ product… │ covered          │ req=1 covered=2            │ -                          │
      │                    │          │                  │ executable=0 count=3       │                            │
      ├────────────────────┼──────────┼──────────────────┼────────────────────────────┼────────────────────────────┤
      │ SYM-2              │ symbol   │ -                │ req=- covered=-            │ -                          │
      │                    │          │                  │ executable=- count=-       │                            │
      └────────────────────┴──────────┴──────────────────┴────────────────────────────┴────────────────────────────┘"
    `);
  });

  test("lists proof metrics alone and tolerates odd shapes", () => {
    expect(
      coverage({
        summary: { proofTested: 1 },
        rows: ["x", { scenarioCount: 1 }],
      }),
    ).toMatchInlineSnapshot(`
      "┌────────────────────────┬────────────────┐
      │ Metric                 │ Value          │
      ├────────────────────────┼────────────────┤
      │ proofTested            │ 1              │
      └────────────────────────┴────────────────┘

      ┌────────────────────┬──────────┬──────────────────┬────────────────────────────┬────────────────────────────┐
      │ ID                 │ Type     │ Coverage         │ Details                    │ Gaps                       │
      ├────────────────────┼──────────┼──────────────────┼────────────────────────────┼────────────────────────────┤
      │ -                  │ -        │ -                │ req=- covered=-            │ -                          │
      │                    │          │                  │ executable=- count=-       │                            │
      ├────────────────────┼──────────┼──────────────────┼────────────────────────────┼────────────────────────────┤
      │ -                  │ -        │ -                │ req=- covered=-            │ -                          │
      │                    │          │                  │ executable=- count=-       │                            │
      └────────────────────┴──────────┴──────────────────┴────────────────────────────┴────────────────────────────┘"
    `);
    expect(coverage({ summary: "x", rows: "y" })).toMatchInlineSnapshot(`
      "┌────────────────────────┬────────────────┐
      │ Metric                 │ Value          │
      └────────────────────────┴────────────────┘

      ┌────────────────────┬──────────┬──────────────────┬────────────────────────────┬────────────────────────────┐
      │ ID                 │ Type     │ Coverage         │ Details                    │ Gaps                       │
      └────────────────────┴──────────┴──────────────────┴────────────────────────────┴────────────────────────────┘"
    `);
  });

  test("appends a repair plan, trimmed to 25 batches", () => {
    const batches = (count: number) =>
      Array.from({ length: count }, (_, i) => ({
        order: i + 1,
        requirementId: `REQ-${i + 1}`,
        phase: "links",
        state: "ready",
        dependsOn: i === 0 ? [] : [`REQ-${i}`],
        repairs: i === 0 ? [{ gap: "missing_test" }, { gap: null }, 3] : [],
      }));
    const plan = (count: number) => ({
      version: "v1",
      planId: "P-1",
      status: "draft",
      scope: { complete: true },
      summary: { requirementCount: 2, repairCount: 3, batchCount: count },
      batches: batches(count),
    });
    const full = coverage({ summary: {}, rows: [], repairPlan: plan(26) });
    expect(full.split("\n").at(-1)).toBe(
      "Showing 25 of 26 repair batches; use --format json for the complete plan.",
    );
    expect(full).not.toContain("REQ-26");
    const exact = coverage({ summary: {}, rows: [], repairPlan: plan(25) });
    expect(exact).toContain("REQ-25");
    expect(exact).not.toContain("Showing");
    expect(
      coverage({
        summary: {},
        rows: [],
        repairPlan: { ...plan(2), batches: [plan(2).batches[0], "junk"] },
      }),
    ).toMatchInlineSnapshot(`
      "┌────────────────────────┬────────────────┐
      │ Metric                 │ Value          │
      └────────────────────────┴────────────────┘

      ┌────────────────────┬──────────┬──────────────────┬────────────────────────────┬────────────────────────────┐
      │ ID                 │ Type     │ Coverage         │ Details                    │ Gaps                       │
      └────────────────────┴──────────┴──────────────────┴────────────────────────────┴────────────────────────────┘

      ┌────────────────────────┬────────────────────────────────────────────────────────────────────────┐
      │ Repair plan            │ Value                                                                  │
      ├────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Plan ID                │ P-1                                                                    │
      ├────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Status                 │ draft                                                                  │
      ├────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Complete scope         │ true                                                                   │
      ├────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Requirements           │ 2                                                                      │
      ├────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Repairs                │ 3                                                                      │
      ├────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Batches                │ 2                                                                      │
      └────────────────────────┴────────────────────────────────────────────────────────────────────────┘

      ┌────────┬────────────────────────┬────────────────────────┬──────────┬────────────────────────────┬────────────────────────────────┐
      │ Order  │ Requirement            │ Phase                  │ State    │ Depends on                 │ Gaps                           │
      ├────────┼────────────────────────┼────────────────────────┼──────────┼────────────────────────────┼────────────────────────────────┤
      │ 1      │ REQ-1                  │ links                  │ ready    │ -                          │ missing_test, -, -             │
      ├────────┼────────────────────────┼────────────────────────┼──────────┼────────────────────────────┼────────────────────────────────┤
      │ -      │ -                      │ -                      │ -        │ -                          │ -                              │
      └────────┴────────────────────────┴────────────────────────┴──────────┴────────────────────────────┴────────────────────────────────┘"
    `);
    expect(
      coverage({ summary: {}, rows: [], repairPlan: { version: "v1" } }),
    ).toMatchInlineSnapshot(`
      "┌────────────────────────┬────────────────┐
      │ Metric                 │ Value          │
      └────────────────────────┴────────────────┘

      ┌────────────────────┬──────────┬──────────────────┬────────────────────────────┬────────────────────────────┐
      │ ID                 │ Type     │ Coverage         │ Details                    │ Gaps                       │
      └────────────────────┴──────────┴──────────────────┴────────────────────────────┴────────────────────────────┘

      ┌────────────────────────┬────────────────────────────────────────────────────────────────────────┐
      │ Repair plan            │ Value                                                                  │
      ├────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Plan ID                │ -                                                                      │
      ├────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Status                 │ -                                                                      │
      ├────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Complete scope         │ -                                                                      │
      ├────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Requirements           │ -                                                                      │
      ├────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Repairs                │ -                                                                      │
      ├────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Batches                │ -                                                                      │
      └────────────────────────┴────────────────────────────────────────────────────────────────────────┘

      ┌────────┬────────────────────────┬────────────────────────┬──────────┬────────────────────────────┬────────────────────────────────┐
      │ Order  │ Requirement            │ Phase                  │ State    │ Depends on                 │ Gaps                           │
      └────────┴────────────────────────┴────────────────────────┴──────────┴────────────────────────────┴────────────────────────────────┘"
    `);
    expect(
      coverage({ summary: {}, rows: [], repairPlan: { version: 1 } }),
    ).toBe(coverage({ summary: {}, rows: [] }));
  });

  test("appends a legacy migration preview", () => {
    expect(
      coverage({
        summary: {},
        rows: [],
        legacyMigrationPlan: {
          version: "v1",
          planId: "L-1",
          status: "preview",
          scope: {
            repairPlanComplete: false,
            candidateRequirements: 3,
            selectedRequirements: 2,
            nextOffset: 2,
          },
          summary: { propositionCount: 4, unresolvedPropositionCount: 1 },
          batches: [
            {
              requirementId: "REQ-1",
              state: "proposed",
              sourceBinding: { status: "bound" },
              propositions: [
                { predicateCandidates: ["a", "b"] },
                { predicateCandidates: "x" },
                null,
              ],
              diagnostics: ["d1"],
            },
            { requirementId: "REQ-2", propositions: "none" },
          ],
        },
      }),
    ).toMatchInlineSnapshot(`
      "┌────────────────────────┬────────────────┐
      │ Metric                 │ Value          │
      └────────────────────────┴────────────────┘

      ┌────────────────────┬──────────┬──────────────────┬────────────────────────────┬────────────────────────────┐
      │ ID                 │ Type     │ Coverage         │ Details                    │ Gaps                       │
      └────────────────────┴──────────┴──────────────────┴────────────────────────────┴────────────────────────────┘

      ┌────────────────────────────┬────────────────────────────────────────────────────────────────────────┐
      │ Legacy migration preview   │ Value                                                                  │
      ├────────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Plan ID                    │ L-1                                                                    │
      ├────────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Status                     │ preview                                                                │
      ├────────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Repair scope complete      │ false                                                                  │
      ├────────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Candidate requirements     │ 3                                                                      │
      ├────────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Selected requirements      │ 2                                                                      │
      ├────────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Next offset                │ 2                                                                      │
      ├────────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Propositions               │ 4                                                                      │
      ├────────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Unresolved                 │ 1                                                                      │
      └────────────────────────────┴────────────────────────────────────────────────────────────────────────┘

      ┌────────────────────────┬──────────────────┬──────────────────┬──────────┬────────────────────┬──────────────────────────────────────────────┐
      │ Requirement            │ State            │ Source binding   │ Claims   │ Predicate          │ Diagnostics                                  │
      │                        │                  │                  │          │ candidates         │                                              │
      ├────────────────────────┼──────────────────┼──────────────────┼──────────┼────────────────────┼──────────────────────────────────────────────┤
      │ REQ-1                  │ proposed         │ bound            │ 3        │ 2                  │ d1                                           │
      ├────────────────────────┼──────────────────┼──────────────────┼──────────┼────────────────────┼──────────────────────────────────────────────┤
      │ REQ-2                  │ -                │ -                │ 0        │ 0                  │ -                                            │
      └────────────────────────┴──────────────────┴──────────────────┴──────────┴────────────────────┴──────────────────────────────────────────────┘"
    `);
    expect(
      coverage({
        summary: {},
        rows: [],
        legacyMigrationPlan: { version: "v1" },
      }),
    ).toMatchInlineSnapshot(`
      "┌────────────────────────┬────────────────┐
      │ Metric                 │ Value          │
      └────────────────────────┴────────────────┘

      ┌────────────────────┬──────────┬──────────────────┬────────────────────────────┬────────────────────────────┐
      │ ID                 │ Type     │ Coverage         │ Details                    │ Gaps                       │
      └────────────────────┴──────────┴──────────────────┴────────────────────────────┴────────────────────────────┘

      ┌────────────────────────────┬────────────────────────────────────────────────────────────────────────┐
      │ Legacy migration preview   │ Value                                                                  │
      ├────────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Plan ID                    │ -                                                                      │
      ├────────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Status                     │ -                                                                      │
      ├────────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Repair scope complete      │ -                                                                      │
      ├────────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Candidate requirements     │ -                                                                      │
      ├────────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Selected requirements      │ -                                                                      │
      ├────────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Next offset                │ -                                                                      │
      ├────────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Propositions               │ -                                                                      │
      ├────────────────────────────┼────────────────────────────────────────────────────────────────────────┤
      │ Unresolved                 │ -                                                                      │
      └────────────────────────────┴────────────────────────────────────────────────────────────────────────┘

      ┌────────────────────────┬──────────────────┬──────────────────┬──────────┬────────────────────┬──────────────────────────────────────────────┐
      │ Requirement            │ State            │ Source binding   │ Claims   │ Predicate          │ Diagnostics                                  │
      │                        │                  │                  │          │ candidates         │                                              │
      └────────────────────────┴──────────────────┴──────────────────┴──────────┴────────────────────┴──────────────────────────────────────────────┘"
    `);
    expect(
      coverage({
        summary: {},
        rows: [],
        legacyMigrationPlan: { version: null },
      }),
    ).toBe(coverage({ summary: {}, rows: [] }));
  });
});

describe("long cells wrap instead of being cut", () => {
  const long = "word ".repeat(20).trim();

  test("in every discovery table", () => {
    for (const payload of [
      { count: 1, results: [{ snippet: long, entity: {} }] },
      { branch: "main", syncState: "fresh", kbPath: long },
      { count: 1, rows: [{ source: long }] },
      { nodes: [{ title: long }], edges: [] },
      { nodes: [], edges: [{ from: long }] },
    ]) {
      const text = render(payload) ?? "";
      expect(text).not.toContain("…");
      expect(text.split("word").length - 1).toBe(20);
    }
  });

  test("in the plan tables", () => {
    for (const payload of [
      { repairPlan: { version: "v1", planId: long } },
      { repairPlan: { version: "v1", batches: [{ requirementId: long }] } },
      { legacyMigrationPlan: { version: "v1", planId: long } },
    ]) {
      const text = coverage({ summary: {}, rows: [], ...payload });
      expect(text).not.toContain("…");
      expect(text.split("word").length - 1).toBe(20);
    }
  });

  test("labels grouped link metrics as traceability by default", () => {
    const text = coverage({ summary: { total: 1, proofTested: 1 }, rows: [] });
    expect(text).toContain("│ Traceability (links)   │");
    expect(text).toContain("│ Proof (evidence)       │");
    expect(text).toContain("│   total                │ 1");
  });
});

describe("a card row without its title", () => {
  test("the title column shows the title its line spells out", () => {
    const row = (entity: Record<string, unknown>, extra = {}) => ({
      entity,
      score: 0.01,
      reasons: [],
      line: "REQ-card-1 [firm]: Spelled title (linked to code here)",
      ...extra,
    });
    const text = render({
      count: 2,
      queryAnalysis: { unit: "decision" },
      results: [
        row({ id: "REQ-card-1", type: "req" }),
        row({ id: "REQ-card-2", type: "req", title: "Own title" }),
      ],
    });
    expect(text).toContain("Spelled title");
    expect(text).toContain("Own title");
    const forbidden = render({
      count: 1,
      queryAnalysis: { unit: "decision" },
      results: [
        row(
          { id: "REQ-card-1", type: "req" },
          { negativePath: { scenarioIds: [] } },
        ),
      ],
    });
    expect(forbidden).toContain("Forbidden: Spelled title");
  });
});

describe("renderDiscoveryTable decision digest", () => {
  const card = (id: string) => ({
    entity: { id, type: "req", title: id },
    score: 0.1,
    reasons: [],
    line: `${id}: ${id}`,
  });
  const search = (payload: Record<string, unknown>) =>
    render({ count: 0, results: [], ...payload }) as string;

  test("a result row that carries a card line makes the search a decision search, without the unit", () => {
    const answer = { governing: [{ id: "REQ-a" }] };
    expect(search({ answer, results: [card("REQ-1")] })).toContain(
      "Governing: REQ-a.",
    );
    // One card among plain rows is enough.
    expect(
      search({
        answer,
        results: [{ entity: { id: "X", type: "fact" } }, card("REQ-1")],
      }),
    ).toContain("Governing: REQ-a.");
    // No card line and no decision unit: a plain search has no digest.
    expect(
      search({
        answer,
        queryAnalysis: { unit: "entity", weak: true },
        results: [{ entity: { id: "X", type: "fact" }, line: 5 }],
      }),
    ).not.toMatch(/Governing|No strong match|No matching/);
    expect(search({ answer, queryAnalysis: { weak: true } })).not.toMatch(
      /Governing|No strong match|No matching/,
    );
  });

  test("says that nothing matched, or that the nearest decisions are shown, only for a weak search", () => {
    const decision = { unit: "decision" };
    expect(
      search({ queryAnalysis: { ...decision, weak: true }, results: [] }),
    ).toContain("No matching decisions found in this workspace's scope.\n");
    const nearest = search({
      queryAnalysis: { ...decision, weak: true },
      results: [card("REQ-1")],
    });
    expect(nearest).toContain(
      "No strong match in this workspace's scope; showing nearest decisions (not confirmed to govern).\n",
    );
    expect(nearest).not.toContain("No matching decisions");
    for (const weak of [false, undefined, "true", 1]) {
      expect(
        search({ queryAnalysis: { ...decision, weak }, results: [] }),
      ).not.toMatch(/No strong match|No matching/);
    }
  });

  test("lists the governing ids that are non-empty strings, and labels candidates only when it has some", () => {
    const decision = { unit: "decision" };
    const mixed = [{ id: "REQ-a" }, { id: "" }, {}, { id: 5 }, { id: "REQ-b" }];
    expect(
      search({
        queryAnalysis: { ...decision, ambiguous: true },
        answer: { governing: mixed },
      }),
    ).toContain(
      "Candidate requirements, not confirmed to govern: REQ-a, REQ-b.\n",
    );
    expect(
      search({
        queryAnalysis: { ...decision, ambiguous: false },
        answer: { governing: mixed },
      }),
    ).toContain("Governing: REQ-a, REQ-b.\n");
    // Nothing to name: the plain label, with the empty-answer sentence.
    expect(
      search({
        queryAnalysis: { ...decision, ambiguous: true },
        answer: { governing: [{ id: "" }, {}, { id: 5 }] },
      }),
    ).toContain(
      "Governing: no current requirement among the cards.\nSearch results",
    );
    expect(
      search({ queryAnalysis: decision, answer: { governing: [] } }),
    ).toContain(
      "Governing: no current requirement among the cards.\nSearch results",
    );
    // No governing list, no governing line.
    expect(
      search({ queryAnalysis: decision, answer: { governing: "x" } }),
    ).not.toContain("Governing");
  });

  test("names the terms no card covers, as text, and says nothing for none", () => {
    const decision = { unit: "decision" };
    expect(
      search({
        queryAnalysis: { ...decision, uncoveredTerms: ["alpha", 7, "beta"] },
      }),
    ).toContain("Not in any card: alpha, 7, beta.\n");
    for (const uncoveredTerms of [[], "alpha", undefined]) {
      expect(
        search({ queryAnalysis: { ...decision, uncoveredTerms } }),
      ).not.toContain("Not in any card");
    }
  });

  test("prints only the note that names the cards' subject keys", () => {
    const note = cardSubjectsNote(["a.b"]);
    const printed = search({
      queryAnalysis: { unit: "decision" },
      notes: ["Another note.", note],
    });
    expect(printed).toContain(note);
    expect(printed).not.toContain("Another note.");
  });

  test("names the related hints by id, skipping empty and non-text ids, and says nothing without any", () => {
    const decision = { unit: "decision" };
    expect(
      search({
        queryAnalysis: {
          ...decision,
          hints: {
            items: [
              { id: "REQ-h1" },
              { id: "" },
              {},
              { id: 3 },
              { id: "REQ-h2" },
            ],
          },
        },
      }),
    ).toContain("Related by meaning: REQ-h1, REQ-h2.\n");
    for (const items of [
      [],
      [{ id: "" }, { title: "no id" }],
      "x",
      undefined,
    ]) {
      expect(
        search({ queryAnalysis: { ...decision, hints: { items } } }),
      ).not.toContain("Related by meaning");
    }
  });

  test("says that no reason is recorded only when the answer states recorded false", () => {
    const decision = { unit: "decision" };
    const text = (why: unknown) =>
      search({
        queryAnalysis: decision,
        answer: { governing: [{ id: "REQ-a", why }] },
      });
    expect(text({ recorded: false })).toContain(
      "    Why: no reason is recorded.",
    );
    for (const why of [{}, undefined, { recorded: true }, { recorded: "no" }]) {
      expect(text(why)).not.toContain("no reason is recorded");
    }
  });
});
