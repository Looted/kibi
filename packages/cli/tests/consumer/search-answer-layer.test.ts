import { afterEach, describe, expect, test } from "bun:test";
import { SUMMARY_WHY_NOTE } from "../../src/search-answer.js";
import {
  type ConsumerWorkspace,
  type Json,
  QUOTA_SUBJECT,
  adviseProse,
  authorQuotaRequirement,
  createConsumerWorkspace,
  doc,
  quotaValueFact,
  semanticFrontMatter,
} from "./workspace.js";

/**
 * Consumer view of the search answer layer: a small traceability chain with a
 * superseded predecessor, asked about through `kibi search` on the built CLI.
 */

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

type Brief = {
  id: string;
  title?: string;
  status?: string;
  supersededBy?: string;
  firmness?: string;
};

describe("search answer layer through the kibi CLI", () => {
  test("answers with the governing requirement, its facts, scenario and test, and lists the superseded one separately", () => {
    const ws = createConsumerWorkspace("kibi-search-answer-");
    workspace = ws;

    ws.write(".kb/facts/FACT-QUOTA-SUBJECT.md", QUOTA_SUBJECT);
    ws.write(
      ".kb/facts/FACT-QUOTA-POSITIVE.md",
      quotaValueFact(
        "FACT-QUOTA-POSITIVE",
        "Remaining quota above zero",
        "gt",
        0,
      ),
    );
    ws.write(
      ".kb/requirements/REQ-QUOTA-CALL-LEGACY.md",
      doc(
        `
id: REQ-QUOTA-CALL-LEGACY
title: Client calls were unlimited
type: req
status: superseded
priority: should
`,
        "Client calls were unlimited.",
      ),
    );
    ws.write(
      ".kb/requirements/REQ-QUOTA-CALL.md",
      doc(
        `
id: REQ-QUOTA-CALL
title: A client call needs remaining call quota
type: req
status: open
priority: must
links:
  - type: constrains
    target: FACT-QUOTA-SUBJECT
  - type: requires_property
    target: FACT-QUOTA-POSITIVE
  - type: supersedes
    target: REQ-QUOTA-CALL-LEGACY
  - type: specified_by
    target: SCEN-QUOTA-CALL
  - type: verified_by
    target: TEST-QUOTA-CALL
`,
        "A client may call only with remaining call quota.",
      ),
    );
    ws.write(
      ".kb/scenarios/SCEN-QUOTA-CALL.md",
      doc(
        `
id: SCEN-QUOTA-CALL
title: A client with remaining call quota can call
type: scenario
status: active
`,
        "Given remaining quota, when the client calls, the call succeeds.",
      ),
    );
    ws.write(
      ".kb/tests/TEST-QUOTA-CALL.md",
      doc(
        `
id: TEST-QUOTA-CALL
title: Client call quota test
type: test
status: passing
`,
        "Checks the client call quota.",
      ),
    );
    ws.write(
      ".kb/facts/FACT-OBS-BILLING-EXPORT.md",
      doc(
        `
id: FACT-OBS-BILLING-EXPORT
title: Billing export runs nightly
type: fact
status: active
fact_kind: observation
`,
        "The billing export runs nightly.",
      ),
    );
    ws.sync();

    // No ranking mode or answer flag: the defaults apply.
    const result = ws.json(["search"], { query: "client call quota" });
    const data = result.data as Json;
    expect((data.queryAnalysis as Json).rankingMode).toBe("intent-v1");

    // The superseded requirement is folded into the card of the current one
    // it was replaced by; the full row lists it.
    const fullRows = (
      ws.json(["search"], { query: "client call quota", fields: "full" })
        .data as Json
    ).results as Array<{ entity: Brief; folded?: string[] }>;
    expect(fullRows[0]?.entity.id).toBe("REQ-QUOTA-CALL");
    expect(fullRows[0]?.folded).toEqual(["REQ-QUOTA-CALL-LEGACY"]);
    const ranked = data.results as Array<{
      entity: Brief;
      reasons: string[];
      folded?: string[];
    }>;
    const ids = ranked.map((row) => row.entity.id);
    expect(ids[0]).toBe("REQ-QUOTA-CALL");
    expect(ids).not.toContain("REQ-QUOTA-CALL-LEGACY");

    const answer = data.answer as Json;
    expect(answer.version).toBe("kibi.search-answer.v1");
    const governing = answer.governing as Array<
      Brief & { facts: Brief[]; scenarios: Brief[]; tests: Brief[] }
    >;
    expect(governing.map((req) => req.id)).toEqual(["REQ-QUOTA-CALL"]);
    const [current] = governing;
    expect(current?.facts.map((fact) => fact.id).sort()).toEqual([
      "FACT-QUOTA-POSITIVE",
      "FACT-QUOTA-SUBJECT",
    ]);
    expect(current?.scenarios.map((s) => s.id)).toEqual(["SCEN-QUOTA-CALL"]);
    expect(current?.tests.map((t) => t.id)).toEqual(["TEST-QUOTA-CALL"]);
    expect(answer.notGoverning).toEqual([
      {
        id: "REQ-QUOTA-CALL-LEGACY",
        title: "Client calls were unlimited",
        status: "superseded",
        supersededBy: "REQ-QUOTA-CALL",
        firmness: "firm",
        reason: "reason not recorded",
      },
    ]);
    expect((current as Json | undefined)?.earlierReasons).toEqual([
      { id: "REQ-QUOTA-CALL-LEGACY" },
    ]);
    expect(answer.truncated).toBeUndefined();
    // A clear answer keeps only the one-line why guidance.
    expect(answer.note).toBe(SUMMARY_WHY_NOTE);

    // A question that matches only an unowned note matches no decision
    // strongly, and says that is not evidence nothing governs it.
    const unowned = ws.json(["search"], { query: "billing export" });
    const unownedData = unowned.data as Json;
    expect(unownedData.answer).toBeUndefined();
    expect((unownedData.queryAnalysis as Json).weak).toBe(true);
    expect(String((unownedData.notes as string[])[0])).toContain(
      "That is not evidence that nothing governs it",
    );
  }, 300_000);

  test("reports the checks' verdict, approved exceptions and the snapshot the answer came from", () => {
    const ws = createConsumerWorkspace("kibi-search-answer-verdict-");
    workspace = ws;

    ws.write(".kb/facts/FACT-QUOTA-SUBJECT.md", QUOTA_SUBJECT);
    ws.write(
      ".kb/facts/FACT-QUOTA-POSITIVE.md",
      quotaValueFact(
        "FACT-QUOTA-POSITIVE",
        "Remaining quota above zero",
        "gt",
        0,
      ),
    );
    ws.write(
      ".kb/facts/FACT-QUOTA-ZERO.md",
      quotaValueFact("FACT-QUOTA-ZERO", "Remaining quota is zero", "eq", 0),
    );
    ws.write(
      ".kb/requirements/REQ-QUOTA-CALL.md",
      doc(
        `
id: REQ-QUOTA-CALL
title: A client may call only with remaining quota
type: req
status: open
priority: must
links:
  - type: constrains
    target: FACT-QUOTA-SUBJECT
  - type: requires_property
    target: FACT-QUOTA-POSITIVE
  - type: specified_by
    target: SCEN-ZERO-QUOTA-CALL
`,
        "A client may call only with remaining quota.",
      ),
    );
    ws.write(
      ".kb/scenarios/SCEN-ZERO-QUOTA-CALL.md",
      doc(
        `
id: SCEN-ZERO-QUOTA-CALL
title: A zero-quota promo call is answered
type: scenario
status: active
expects: success
links:
  - type: assumes
    target: FACT-QUOTA-ZERO
`,
        "Given a client with zero remaining quota, when it makes a promo call, the call is answered.",
      ),
    );
    ws.sync();

    type Verdict = {
      status: string;
      witnesses: Array<{ check: string; status: string; scenario?: string }>;
    };
    type Answered = Brief & {
      verdict: Verdict;
      exceptions: Array<Brief & { approvedBy?: string }>;
    };
    const ask = () => {
      const result = ws.json(["search"], {
        query: "client call remaining quota",
      });
      const answer = (result.data as Json).answer as Json;
      const governing = answer.governing as Answered[];
      return {
        answer,
        call: governing.find((req) => req.id === "REQ-QUOTA-CALL"),
      };
    };

    // The success scenario assumes a value the requirement forbids: the
    // answer carries the scenario-feasibility witness.
    const blocked = ask();
    expect(blocked.call?.verdict.status).toBe("infeasible");
    expect(blocked.call?.verdict.witnesses).toEqual([
      expect.objectContaining({
        check: "scenario-feasibility",
        status: "infeasible",
        scenario: "SCEN-ZERO-QUOTA-CALL",
      }),
    ]);
    expect(blocked.call?.exceptions).toBeUndefined();
    const scope = blocked.answer.scope as Json;
    expect(scope.branch).toBe("main");
    expect(String(scope.snapshotId)).not.toBe("unknown");
    expect(typeof scope.syncedAt).toBe("string");

    // An approved exception that exempts it is listed with its approver, and
    // the scenario is no longer a witness against the requirement.
    const prose = "Promo calls may skip the call quota.";
    const { contract, propositions } = adviseProse(ws, prose);
    ws.write(
      ".kb/requirements/REQ-QUOTA-PROMO-EXCEPTION.md",
      doc(
        `
id: REQ-QUOTA-PROMO-EXCEPTION
title: Promo calls are exempt from the quota
type: req
status: open
priority: must
approved_by: Product owner
approval_ref: DEC-42
${semanticFrontMatter(prose, contract, propositions)}
links:
  - type: exempts
    target: REQ-QUOTA-CALL
  - type: specified_by
    target: SCEN-ZERO-QUOTA-CALL
`,
        prose,
      ),
    );
    ws.sync();

    const exempted = ask();
    expect(exempted.call?.exceptions).toEqual([
      {
        id: "REQ-QUOTA-PROMO-EXCEPTION",
        title: "Promo calls are exempt from the quota",
        status: "open",
        approvedBy: "Product owner",
        firmness: "firm",
      },
    ]);
    expect(
      exempted.call?.verdict.witnesses.some(
        (witness) => witness.status === "infeasible",
      ),
    ).toBe(false);
  }, 300_000);

  test("names the conflicting requirement and the clauses the checks could not ground", () => {
    const ws = createConsumerWorkspace("kibi-search-answer-conflict-");
    workspace = ws;

    const prose =
      "The remaining call quota must be greater than 0. Every quota reset must be reviewed by an operator.";
    const { contract, propositions } = adviseProse(ws, prose);
    const [numeric, review] = propositions as [
      (typeof propositions)[number],
      (typeof propositions)[number],
    ];
    ws.write(".kb/facts/FACT-QUOTA-SUBJECT.md", QUOTA_SUBJECT);
    ws.write(
      ".kb/facts/FACT-QUOTA-POSITIVE.md",
      quotaValueFact(
        "FACT-QUOTA-POSITIVE",
        "Remaining quota above zero",
        "gt",
        0,
        { key: numeric.claim_key, text: numeric.claim_text },
      ),
    );
    ws.write(
      ".kb/requirements/REQ-QUOTA-CALL.md",
      doc(
        `
id: REQ-QUOTA-CALL
title: Calls need remaining quota and resets need review
type: req
status: open
priority: must
${semanticFrontMatter(prose, contract, [{ ...numeric, status: "modeled" }, review])}
links:
  - type: constrains
    target: FACT-QUOTA-SUBJECT
  - type: requires_property
    target: FACT-QUOTA-POSITIVE
`,
        prose,
      ),
    );
    authorQuotaRequirement(ws, {
      id: "REQ-QUOTA-FREE-TIER",
      title: "Free-tier remaining quota is zero",
      prose: "The free-tier remaining call quota must equal 0.",
      factId: "FACT-QUOTA-ZERO",
      operator: "eq",
      value: 0,
    });
    ws.sync();

    type Answered = Brief & {
      verdict: {
        status: string;
        witnesses: Array<{ check: string; status: string; with?: string }>;
      };
      unknowns: Array<{ kind: string; detail: string }>;
    };
    const result = ws.json(["search"], { query: "remaining call quota" });
    const governing = ((result.data as Json).answer as Json)
      .governing as Answered[];
    const call = governing.find((req) => req.id === "REQ-QUOTA-CALL");
    expect(call?.verdict.status).toBe("contradiction");
    expect(call?.verdict.witnesses).toContainEqual(
      expect.objectContaining({
        check: "domain-contradictions",
        status: "contradiction",
        with: "REQ-QUOTA-FREE-TIER",
      }),
    );
    // The review clause is an ontology gap: the answer says so rather than
    // implying the requirement is fully analysed.
    expect(call?.unknowns).toContainEqual(
      expect.objectContaining({
        kind: "unresolved_proposition",
        detail: `ontology_gap: ${review.claim_text}`,
      }),
    );
  }, 300_000);

  test("gives each governing requirement its verdict, exceptions, unknowns and rationale excerpt, scoped to the synced snapshot", () => {
    const ws = createConsumerWorkspace("kibi-search-answer-verdicts-");
    workspace = ws;

    const prose =
      "The remaining call quota must be greater than 0. Every quota reset must be reviewed by an operator.";
    const { contract, propositions } = adviseProse(ws, prose);
    const [numeric, review] = propositions as [
      (typeof propositions)[number],
      (typeof propositions)[number],
    ];
    ws.write(".kb/facts/FACT-QUOTA-SUBJECT.md", QUOTA_SUBJECT);
    ws.write(
      ".kb/facts/FACT-QUOTA-POSITIVE.md",
      quotaValueFact(
        "FACT-QUOTA-POSITIVE",
        "Remaining quota above zero",
        "gt",
        0,
        { key: numeric.claim_key, text: numeric.claim_text },
      ),
    );
    ws.write(
      ".kb/adr/ADR-QUOTA-GATEWAY.md",
      doc(
        `
id: ADR-QUOTA-GATEWAY
title: Enforce the call quota at the gateway
type: adr
status: accepted
`,
        `
## Context

Clients overran shared capacity during launch week.

## Decision

The gateway rejects a client call once its remaining quota is used up. Quota resets go through an operator review.

## Consequences

Clients see a rejection instead of degraded latency.
`,
      ),
    );
    ws.write(
      ".kb/requirements/REQ-QUOTA-CALL.md",
      doc(
        `
id: REQ-QUOTA-CALL
title: Calls need remaining quota and resets need review
type: req
status: open
priority: must
${semanticFrontMatter(prose, contract, [{ ...numeric, status: "modeled" }, review])}
links:
  - type: constrains
    target: FACT-QUOTA-SUBJECT
  - type: requires_property
    target: FACT-QUOTA-POSITIVE
  - type: relates_to
    target: ADR-QUOTA-GATEWAY
`,
        prose,
      ),
    );
    // A second current requirement pins the same property to a value the
    // first one forbids.
    authorQuotaRequirement(ws, {
      id: "REQ-QUOTA-FREE-TIER",
      title: "Free-tier remaining quota is zero",
      prose: "The free-tier remaining call quota must equal 0.",
      factId: "FACT-QUOTA-ZERO",
      operator: "eq",
      value: 0,
    });
    const exceptionProse = "Promo calls may skip the call quota.";
    const exception = adviseProse(ws, exceptionProse);
    ws.write(
      ".kb/requirements/REQ-QUOTA-PROMO-EXCEPTION.md",
      doc(
        `
id: REQ-QUOTA-PROMO-EXCEPTION
title: Promo calls are exempt from the quota
type: req
status: open
priority: must
approved_by: Product owner
approval_ref: DEC-42
${semanticFrontMatter(exceptionProse, exception.contract, exception.propositions)}
links:
  - type: exempts
    target: REQ-QUOTA-CALL
`,
        exceptionProse,
      ),
    );
    ws.sync();

    type Answered = Brief & {
      adrs: Brief[];
      verdict: {
        status: string;
        witnesses: Array<{
          check: string;
          status: string;
          with?: string;
          facts: string[];
        }>;
      };
      exceptions: Array<Brief & { approvedBy?: string }>;
      unknowns: Array<{ kind: string; detail: string }>;
    };
    const result = ws.json(["search"], { query: "remaining call quota" });
    const answer = (result.data as Json).answer as Json;
    const governing = answer.governing as Answered[];
    const call = governing.find((req) => req.id === "REQ-QUOTA-CALL");

    // The verdict names the other requirement and the facts that conflict.
    expect(call?.verdict.status).toBe("contradiction");
    expect(call?.verdict.witnesses).toContainEqual(
      expect.objectContaining({
        check: "domain-contradictions",
        status: "contradiction",
        with: "REQ-QUOTA-FREE-TIER",
        facts: ["FACT-QUOTA-POSITIVE", "FACT-QUOTA-ZERO"],
      }),
    );
    // The approved exception is listed with its approver; it does not hide
    // the contradiction, which is between two other requirements.
    expect(call?.exceptions).toEqual([
      {
        id: "REQ-QUOTA-PROMO-EXCEPTION",
        title: "Promo calls are exempt from the quota",
        status: "open",
        approvedBy: "Product owner",
        firmness: "firm",
      },
    ]);
    expect(call?.unknowns).toContainEqual(
      expect.objectContaining({
        kind: "unresolved_proposition",
        detail: `ontology_gap: ${review.claim_text}`,
      }),
    );
    expect(call?.adrs.map((adr) => adr.id)).toEqual(["ADR-QUOTA-GATEWAY"]);
    // The conflicting requirement carries the mirror witness and nothing
    // exempts it.
    const freeTier = governing.find((req) => req.id === "REQ-QUOTA-FREE-TIER");
    expect(freeTier?.verdict.witnesses).toContainEqual(
      expect.objectContaining({
        check: "domain-contradictions",
        with: "REQ-QUOTA-CALL",
      }),
    );
    expect(freeTier?.exceptions).toBeUndefined();

    // The rationale quotes the ADR's Decision section, not its Context, and
    // says where the ADR lives.
    expect(answer.rationale).toEqual([
      {
        id: "ADR-QUOTA-GATEWAY",
        title: "Enforce the call quota at the gateway",
        status: "accepted",
        source: ".kb/adr/ADR-QUOTA-GATEWAY.md",
        excerpt:
          "The gateway rejects a client call once its remaining quota is used up. Quota resets go through an operator review.",
        firmness: "firm",
      },
    ]);

    // The scope is the snapshot kibi status reports for this branch.
    const status = ws.json(["status", "--format", "json"]);
    expect(status.syncState).toBe("fresh");
    expect(answer.scope).toEqual({
      branch: "main",
      snapshotId: status.snapshotId,
      syncedAt: status.syncedAt,
      syncState: status.syncState,
    });
    expect(String(status.snapshotId)).not.toBe("missing");
  }, 300_000);
});

describe("recorded reasons in the search answer through the kibi CLI", () => {
  test("each governing requirement carries its recorded reason or is marked as having none", () => {
    const ws = createConsumerWorkspace("kibi-search-answer-why-");
    workspace = ws;

    ws.write(
      ".kb/requirements/REQ-EXPORT-RETRY-FIELD.md",
      doc(
        `
id: REQ-EXPORT-RETRY-FIELD
title: Export retries stop after three attempts
type: req
status: open
priority: must
rationale: The export provider bans clients that retry more often.
`,
        "Export retries stop after three attempts.",
      ),
    );
    ws.write(
      ".kb/requirements/REQ-EXPORT-RETRY-SECTION.md",
      doc(
        `
id: REQ-EXPORT-RETRY-SECTION
title: Export retries wait one minute between attempts
type: req
status: open
priority: must
`,
        "Export retries wait one minute between attempts.\n\n## Why\n\nFinance asked for spacing so retries do not double-bill.",
      ),
    );
    ws.write(
      ".kb/requirements/REQ-EXPORT-RETRY-BARE.md",
      doc(
        `
id: REQ-EXPORT-RETRY-BARE
title: Export retries log each attempt
type: req
status: open
priority: should
`,
        "Export retries log each attempt.",
      ),
    );
    ws.sync();

    const result = ws.json(["search"], { query: "export retries attempts" });
    const answer = (result.data as Json).answer as Json;
    const why = Object.fromEntries(
      (answer.governing as Array<{ id: string; why: Json }>).map((req) => [
        req.id,
        req.why,
      ]),
    );
    expect(why).toEqual({
      "REQ-EXPORT-RETRY-FIELD": {
        recorded: true,
        text: "The export provider bans clients that retry more often.",
        from: "rationale",
      },
      "REQ-EXPORT-RETRY-SECTION": {
        recorded: true,
        text: "Finance asked for spacing so retries do not double-bill.",
        from: "section",
      },
      "REQ-EXPORT-RETRY-BARE": { recorded: false },
    });
    // Summary mode omits static boilerplate while keeping situational warnings.
    expect(String(answer.note)).not.toContain(
      "where why.recorded is false, say that no reason is recorded and do not supply one",
    );
  }, 300_000);

  test("each governing requirement states itself and says who gave its reason; graph paths and fact calls wait for fields full", () => {
    const ws = createConsumerWorkspace("kibi-search-answer-first-layer-");
    workspace = ws;

    ws.write(".kb/facts/FACT-QUOTA-SUBJECT.md", QUOTA_SUBJECT);
    ws.write(
      ".kb/facts/FACT-QUOTA-POSITIVE.md",
      quotaValueFact(
        "FACT-QUOTA-POSITIVE",
        "Remaining quota above zero",
        "gt",
        0,
      ),
    );
    ws.write(
      ".kb/requirements/REQ-QUOTA-CALL.md",
      doc(
        `
id: REQ-QUOTA-CALL
title: A client call needs remaining call quota
type: req
status: open
priority: must
origin:
  kind: human
  approved_by: Dana Lee
  recorded_at: '2026-10-01T09:30:00Z'
links:
  - type: constrains
    target: FACT-QUOTA-SUBJECT
  - type: requires_property
    target: FACT-QUOTA-POSITIVE
`,
        "A client may call only with remaining call quota.\n\n## Why\n\nThe gateway is billed per call, so calls past the quota cost money nobody approved.",
      ),
    );
    ws.sync();

    const summary = ws.json(["search"], { query: "client call quota" });
    const data = summary.data as Json;
    const governing = (data.answer as Json).governing as Array<{
      id: string;
      statement?: string;
      why: Json;
      facts: Array<{ id: string; claim?: string; ask?: string }>;
    }>;
    const quota = governing.find((req) => req.id === "REQ-QUOTA-CALL");
    expect(quota?.statement).toBe(
      "A client may call only with remaining call quota.",
    );
    expect(quota?.why).toEqual({
      recorded: true,
      text: "The gateway is billed per call, so calls past the quota cost money nobody approved.",
      from: "section",
      said: { by: "Dana Lee", on: "2026-10-01" },
    });
    const positive = quota?.facts.find(
      (fact) => fact.id === "FACT-QUOTA-POSITIVE",
    );
    expect(positive?.claim).toBe("client.call_quota remaining gt 0");
    expect(positive && "ask" in positive).toBe(false);
    const results = data.results as Array<{
      entity: { id: string };
      evidence?: Json;
    }>;
    expect(results.length).toBeGreaterThan(0);
    for (const row of results)
      expect("graphPaths" in (row.evidence ?? {})).toBe(false);
    // An entity the answer quotes (a whole statement, a fact's claim) comes
    // back once: its result keeps only its identity, score and reasons.
    const ungoverned = ((data.answer as Json).ungoverned ?? []) as Array<{
      id: string;
      claim?: string;
    }>;
    const quoted = new Set([
      ...governing
        .filter((req) => req.statement && !req.statement.endsWith("…"))
        .map((req) => req.id),
      ...[...governing.flatMap((req) => req.facts), ...ungoverned]
        .filter((fact) => fact.claim !== undefined)
        .map((fact) => fact.id),
    ]);
    expect(quoted.has("REQ-QUOTA-CALL")).toBe(true);
    expect(results.some((row) => row.entity.id === "REQ-QUOTA-CALL")).toBe(
      true,
    );
    // A card the answer quotes is its identity, score and reasons; every
    // other result is a decision card with its scope and one line.
    for (const row of results)
      expect(
        Object.keys(row)
          .filter((key) => key !== "folded")
          .sort(),
      ).toEqual(
        quoted.has(String(row.entity.id))
          ? ["entity", "reasons", "score"]
          : ["entity", "line", "reasons", "scope", "score"],
      );

    const full = ws.json(["search"], {
      query: "client call quota",
      fields: "full",
    });
    const fullData = full.data as Json;
    // Full results reload each decision's whole entity.
    const fullResults = fullData.results as Array<{ entity: Json }>;
    expect(fullResults[0]?.entity.source).toBe(
      ".kb/requirements/REQ-QUOTA-CALL.md",
    );
    const fullQuota = (
      (fullData.answer as Json).governing as Array<{
        id: string;
        facts: Array<{ id: string; ask?: string }>;
      }>
    ).find((req) => req.id === "REQ-QUOTA-CALL");
    expect(
      fullQuota?.facts.find((fact) => fact.id === "FACT-QUOTA-POSITIVE")?.ask,
    ).toBe(
      'kb_query({"subjectKey":"client.call_quota","propertyKey":"remaining"})',
    );
    // The weak-answer signal is omitted when false in summary mode.
    expect((data.queryAnalysis as Json).weak).toBeUndefined();
  }, 300_000);
});
