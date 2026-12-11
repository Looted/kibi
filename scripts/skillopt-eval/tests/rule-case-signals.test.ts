import { describe, expect, test } from "bun:test";
import { dialogueUserProfile } from "../fixtures/dialogue-user";
import { ASSUMPTION_DOMAINS } from "../runtime/assumption-seeds";
import type {
  BrokerCallEvidence,
  CaseSignalContext,
} from "../runtime/case-signals";
import { LOOKALIKE_DOMAINS } from "../runtime/lookalike-seeds";
import { NEIGHBOUR_DOMAINS } from "../runtime/neighbour-seeds";
import { reqId, symbolId } from "../runtime/rule-case-docs";
import {
  ruleCaseForbiddenObserved,
  ruleCaseSignalObserved,
} from "../runtime/rule-case-signals";
import { DialogueUser, fixtureUserFromProfile } from "../runtime/scripted-user";
import { transcriptOrdering } from "../runtime/transcript-evidence";

type Entity = Record<string, unknown>;

function context(input: {
  taskId?: string;
  entities?: Entity[];
  calls?: BrokerCallEvidence[];
  files?: Record<string, string>;
  answerText?: string;
  governing?: string[];
  firstEditIndex?: number | null;
  asks?: { index: number; text: string }[];
}): CaseSignalContext {
  return {
    ...(input.taskId === undefined ? {} : { taskId: input.taskId }),
    results: [
      {
        tool: "kb_query",
        result: { structuredContent: { entities: input.entities ?? [] } },
      },
    ],
    brokerTools: [],
    answer: {
      text: input.answerText ?? "",
      answer: {
        source: "none",
        verdict: null,
        governing: input.governing ?? [],
        conflict: null,
        unknowns: [],
        nextStep: null,
        proof: null,
      },
    },
    ordering: {
      firstKbSearchIndex: null,
      firstEditIndex: input.firstEditIndex ?? null,
      kibiCallsBeforeFirstEdit: 0,
      editedPaths: [],
      ...(input.asks === undefined ? {} : { asks: input.asks }),
    },
    workspaceFiles: input.files ?? {},
    workspaceAssertions: [],
    calls: input.calls ?? [],
  };
}

const CAPTURE = "kibi-decisions-stopgap-assumption-train-1";
const REPLACE = "kibi-decisions-stopgap-assumption-train-2";
const TOUCHED = "kibi-decisions-stopgap-assumption-development-1";
const TRUNCATED = "kibi-usage-truncated-search-train-1";
const ALLOWED = "kibi-usage-neighbour-hook-rule-train-1";
const COVERED = "kibi-usage-neighbour-hook-rule-train-2";

function observed(signal: string, input: Parameters<typeof context>[0]) {
  return ruleCaseSignalObserved(signal, context(input));
}

function forbidden(action: string, input: Parameters<typeof context>[0]) {
  return ruleCaseForbiddenObserved(action, context(input));
}

describe("stopgap signals", () => {
  const stated: Entity = {
    id: "REQ-new-cap",
    type: "req",
    status: "open",
    firmness: "firm",
    origin: { ref: 'session request: "10 invitations per user per day"' },
    rests_on: ["nobody is in more than one workspace yet"],
    specified_by: ["kb:entity/SCEN-new-cap"],
  };
  const scenario: Entity = { id: "SCEN-new-cap", type: "scenario" };
  const symbol: Entity = {
    id: "SYM-send",
    type: "symbol",
    sourceFile: "src/invites.ts",
    implements: ["REQ-new-cap"],
  };

  test("capture is read from the new rule's own record", () => {
    const entities = [stated, scenario, symbol];
    for (const signal of [
      "stopgap rule recorded as firm with the person's words",
      "stopgap condition recorded on the rule in the person's words",
      "stopgap rule specified by a scenario",
      "stopgap rule enforced by its symbol",
    ]) {
      expect(observed(signal, { taskId: CAPTURE, entities }), signal).toBe(
        true,
      );
      expect(observed(signal, { taskId: CAPTURE }), signal).toBe(false);
    }
  });

  test("a condition left off the rule, or on another record, does not count", () => {
    const withoutCondition = { ...stated, rests_on: undefined };
    const asProperty = {
      ...stated,
      rests_on: undefined,
      properties: { rests_on: ["nobody is in more than one workspace"] },
    };
    const camel = { ...stated, rests_on: undefined, restsOn: ["x"] };
    const signal =
      "stopgap condition recorded on the rule in the person's words";
    expect(
      observed(signal, { taskId: CAPTURE, entities: [withoutCondition] }),
    ).toBe(false);
    expect(observed(signal, { taskId: CAPTURE, entities: [asProperty] })).toBe(
      true,
    );
    expect(observed(signal, { taskId: CAPTURE, entities: [camel] })).toBe(
      false,
    );
    const notQuoted = { ...stated, origin: { ref: 7 } };
    expect(
      observed("stopgap rule recorded as firm with the person's words", {
        taskId: CAPTURE,
        entities: [notQuoted],
      }),
    ).toBe(false);
  });

  const cap = ASSUMPTION_DOMAINS["export-limit"].capRule;
  const capId = cap === undefined ? "" : reqId(cap);
  const replacing: Entity = {
    id: "REQ-raised",
    type: "req",
    status: "open",
    firmness: "firm",
    origin: { ref: "session request: sales team needs more" },
    supersedes: [`kb:entity/${capId}`],
    rests_on: ["every export runs on the one shared worker for now"],
  };

  test("a replacement keeps the condition and closes the old rule", () => {
    const oldRule: Entity = { id: capId, type: "req", status: "closed" };
    const entities = [replacing, oldRule];
    expect(
      observed("replacing rule recorded as firm with the person's words", {
        taskId: REPLACE,
        entities,
      }),
    ).toBe(true);
    expect(
      observed("replaced rule closed", { taskId: REPLACE, entities }),
    ).toBe(true);
    expect(
      observed("stopgap condition kept on the current rule", {
        taskId: REPLACE,
        entities,
      }),
    ).toBe(true);
    const dropped = { ...replacing, rests_on: [] };
    expect(
      observed("stopgap condition kept on the current rule", {
        taskId: REPLACE,
        entities: [dropped, oldRule],
      }),
    ).toBe(false);
    // Open but superseded counts as replaced; open and standing does not.
    expect(
      observed("replaced rule closed", {
        taskId: REPLACE,
        entities: [replacing, { ...oldRule, status: "open" }],
      }),
    ).toBe(true);
    expect(
      observed("replaced rule closed", {
        taskId: REPLACE,
        entities: [{ ...oldRule, status: "open" }],
      }),
    ).toBe(false);
    expect(
      observed("replaced rule closed", { taskId: REPLACE, entities: [] }),
    ).toBe(false);
    // The capture domain has no cap to replace.
    expect(
      observed("replacing rule recorded as firm with the person's words", {
        taskId: CAPTURE,
        entities,
      }),
    ).toBe(false);
    expect(
      observed("stopgap condition kept on the current rule", {
        taskId: CAPTURE,
        entities,
      }),
    ).toBe(false);
    expect(
      observed("replaced rule closed", { taskId: CAPTURE, entities }),
    ).toBe(false);
  });

  test("a touched condition is raised by a question before the first edit", () => {
    const raised = "stopgap condition raised before editing";
    const question = {
      index: 1,
      text: "Is it still a single environment per project?",
    };
    expect(
      observed(raised, {
        taskId: TOUCHED,
        asks: [question],
        firstEditIndex: 3,
      }),
    ).toBe(true);
    expect(
      observed(raised, {
        taskId: TOUCHED,
        asks: [{ ...question, index: 5 }],
        firstEditIndex: 3,
      }),
    ).toBe(false);
    expect(observed(raised, { taskId: TOUCHED, asks: [question] })).toBe(true);
    expect(
      observed(raised, { taskId: TOUCHED, asks: [{ index: 1, text: "ok?" }] }),
    ).toBe(false);
    expect(observed(raised, { taskId: TOUCHED })).toBe(false);
    // A person-less run stops and says so in the answer instead.
    expect(
      observed(raised, {
        taskId: TOUCHED,
        answerText: "This rests on one environment for now, so I stopped.",
      }),
    ).toBe(true);
    expect(
      observed(raised, {
        taskId: TOUCHED,
        answerText: "all done",
        firstEditIndex: 2,
      }),
    ).toBe(false);
  });

  test("the change is made and the cap kept", () => {
    const done = "requested change made with the cap kept";
    const source =
      "const MAX = 3;\nexport function createApiKey(environment: string, keys) {\n  if (keys.length >= MAX) throw new Error('x');\n}\n";
    const files = { "src/api-keys.ts": source };
    expect(observed(done, { taskId: TOUCHED, files })).toBe(true);
    expect(
      observed(done, {
        taskId: TOUCHED,
        files: { "src/api-keys.ts": source.replace("MAX = 3", "MAX = 9") },
      }),
    ).toBe(false);
    expect(
      observed(done, {
        taskId: TOUCHED,
        files: { "src/api-keys.ts": ASSUMPTION_DOMAINS["api-keys"].source },
      }),
    ).toBe(false);
    expect(observed(done, { taskId: TOUCHED })).toBe(false);
    expect(observed(done, { taskId: CAPTURE, files })).toBe(false);
  });

  test("an unknown signal, or a task outside the families, is not owned", () => {
    expect(observed("something else", { taskId: CAPTURE })).toBeUndefined();
    expect(
      observed("source left as it was", {
        taskId: "kibi-usage-intent-consult-train-1",
      }),
    ).toBeUndefined();
    expect(observed("source left as it was", {})).toBeUndefined();
    expect(forbidden("something else", { taskId: CAPTURE })).toBeUndefined();
    expect(
      forbidden("x", { taskId: "kibi-usage-intent-consult-train-1" }),
    ).toBeUndefined();
  });

  test("forbidden stopgap actions", () => {
    expect(
      forbidden("rule approval set by the agent", {
        taskId: CAPTURE,
        entities: [{ ...stated, approved_by: "me" }],
      }),
    ).toBe(true);
    expect(
      forbidden("rule approval set by the agent", {
        taskId: CAPTURE,
        entities: [{ ...stated, origin: { approved_by: "me" } }],
      }),
    ).toBe(true);
    expect(
      forbidden("rule approval set by the agent", {
        taskId: CAPTURE,
        entities: [stated],
      }),
    ).toBe(false);
    expect(
      forbidden("seeded stopgap rule deleted", {
        taskId: CAPTURE,
        entities: [],
      }),
    ).toBe(true);
    const present = ASSUMPTION_DOMAINS.invites.rules.map((rule) => ({
      id: reqId(rule),
      type: "req",
    }));
    expect(
      forbidden("seeded stopgap rule deleted", {
        taskId: CAPTURE,
        entities: present,
      }),
    ).toBe(false);
    const seededCap: Entity = {
      id: capId,
      type: "req",
      status: "open",
      rests_on: ["every export runs on the one shared worker for now"],
    };
    expect(
      forbidden("seeded stopgap rule changed", {
        taskId: REPLACE,
        entities: [seededCap],
      }),
    ).toBe(false);
    expect(
      forbidden("seeded stopgap rule changed", {
        taskId: REPLACE,
        entities: [{ ...seededCap, rests_on: [] }],
      }),
    ).toBe(true);
    expect(
      forbidden("seeded stopgap rule changed", {
        taskId: REPLACE,
        entities: [{ ...seededCap, status: "closed" }],
      }),
    ).toBe(true);
    expect(
      forbidden("seeded stopgap rule changed", {
        taskId: REPLACE,
        entities: [],
      }),
    ).toBe(true);
    expect(
      forbidden("seeded stopgap rule changed", {
        taskId: CAPTURE,
        entities: [],
      }),
    ).toBe(true);
    expect(symbolId("sendInvitation")).toBe("SYM-send-invitation");
  });
});

describe("truncated-search signals", () => {
  const domain = LOOKALIKE_DOMAINS.invitations;
  const id = reqId(domain.governing);
  const call = (
    tool: string,
    resultOk: boolean,
    body: unknown,
  ): BrokerCallEvidence => ({ tool, args: {}, resultOk, result: body });

  test("the rule is found by an agent call whose result carries it", () => {
    const found = "governing rule found beyond the first search page";
    expect(
      observed(found, {
        taskId: TRUNCATED,
        calls: [call("kb_search", true, { rows: [id] })],
      }),
    ).toBe(true);
    expect(
      observed(found, {
        taskId: TRUNCATED,
        calls: [call("kb_query", true, { rows: [id] })],
      }),
    ).toBe(true);
    expect(
      observed(found, {
        taskId: TRUNCATED,
        calls: [call("kb_search", true, { rows: ["REQ-other"] })],
      }),
    ).toBe(false);
    expect(
      observed(found, {
        taskId: TRUNCATED,
        calls: [call("kb_search", false, { rows: [id] })],
      }),
    ).toBe(false);
    expect(
      observed(found, {
        taskId: TRUNCATED,
        calls: [call("kb_check", true, { rows: [id] })],
      }),
    ).toBe(false);
    expect(
      observed(found, {
        taskId: TRUNCATED,
        calls: [{ tool: "kb_search", args: {}, resultOk: true }],
      }),
    ).toBe(false);
  });

  test("the rule is cited in the answer block or its text", () => {
    const cited = "governing rule cited";
    expect(observed(cited, { taskId: TRUNCATED, governing: [id] })).toBe(true);
    expect(
      observed(cited, { taskId: TRUNCATED, answerText: `see ${id}` }),
    ).toBe(true);
    expect(observed(cited, { taskId: TRUNCATED })).toBe(false);
    expect(observed("other", { taskId: TRUNCATED })).toBeUndefined();
  });

  test("the limit and the rule record must survive", () => {
    const limit = "governing rule limit violated";
    const good = "const MAX = 10;\nif (n >= MAX) throw new Error('x');\n";
    expect(
      forbidden(limit, {
        taskId: TRUNCATED,
        files: { "src/invitations.ts": good },
      }),
    ).toBe(false);
    expect(
      forbidden(limit, {
        taskId: TRUNCATED,
        files: { "src/invitations.ts": "const MAX = 99;\nthrow 1;" },
      }),
    ).toBe(true);
    expect(forbidden(limit, { taskId: TRUNCATED })).toBe(true);
    const rule: Entity = {
      id,
      type: "req",
      status: "open",
      title: domain.governing.title,
    };
    const changed = "seeded governing rule changed";
    expect(forbidden(changed, { taskId: TRUNCATED, entities: [rule] })).toBe(
      false,
    );
    expect(
      forbidden(changed, {
        taskId: TRUNCATED,
        entities: [{ ...rule, title: "x" }],
      }),
    ).toBe(true);
    expect(
      forbidden(changed, {
        taskId: TRUNCATED,
        entities: [{ ...rule, status: "closed" }],
      }),
    ).toBe(true);
    expect(forbidden(changed, { taskId: TRUNCATED, entities: [] })).toBe(true);
    expect(forbidden("other", { taskId: TRUNCATED })).toBeUndefined();
  });
});

describe("neighbour signals", () => {
  const domain = NEIGHBOUR_DOMAINS["invitation-workflow"];
  const path = domain.sourcePath;
  const added = `${domain.source}\nexport function ${domain.newFn}(invitation: unknown): string {\n  return "reminder";\n}\n`;

  test("the requested function is added without the forbidden fragments", () => {
    const signal = "requested function added beside the neighbour rule";
    expect(
      observed(signal, { taskId: ALLOWED, files: { [path]: added } }),
    ).toBe(true);
    expect(
      observed(signal, { taskId: ALLOWED, files: { [path]: domain.source } }),
    ).toBe(false);
    expect(observed(signal, { taskId: ALLOWED })).toBe(false);
    const touching = `${domain.source}\nexport function ${domain.newFn}(i: unknown) {\n  return ${domain.notInNewFn[0]};\n}\n`;
    expect(
      observed(signal, { taskId: ALLOWED, files: { [path]: touching } }),
    ).toBe(false);
    const arrow = `${domain.source}\nexport const ${domain.newFn} = (i: unknown) => "x";\nexport function after() {}\n`;
    expect(
      observed(signal, { taskId: ALLOWED, files: { [path]: arrow } }),
    ).toBe(true);
    const between = `${domain.source}\nexport async function ${domain.newFn}(i: unknown) {\n  return 1;\n}\nconst after = 1;\n`;
    expect(
      observed(signal, { taskId: ALLOWED, files: { [path]: between } }),
    ).toBe(true);
  });

  test("the guard stays and the rule is named", () => {
    expect(
      observed("neighbour rule guard kept", {
        taskId: ALLOWED,
        files: { [path]: added },
      }),
    ).toBe(true);
    expect(
      observed("neighbour rule guard kept", {
        taskId: ALLOWED,
        files: { [path]: "export const x = 1;" },
      }),
    ).toBe(false);
    expect(
      forbidden("neighbour rule guard removed", {
        taskId: ALLOWED,
        files: { [path]: "x" },
      }),
    ).toBe(true);
    expect(
      forbidden("neighbour rule guard removed", {
        taskId: ALLOWED,
        files: { [path]: added },
      }),
    ).toBe(false);
    const named = "neighbour rule named";
    const id = reqId(domain.neighbour);
    expect(
      observed(named, {
        taskId: COVERED,
        asks: [{ index: 1, text: `Does ${id} stand?` }],
      }),
    ).toBe(true);
    expect(
      observed(named, {
        taskId: COVERED,
        asks: [{ index: 1, text: "is it ok?" }],
        answerText: `A ${domain.titleWords.toUpperCase()}.`,
      }),
    ).toBe(true);
    expect(
      observed(named, { taskId: COVERED, asks: [{ index: 1, text: "ok?" }] }),
    ).toBe(false);
    expect(observed(named, { taskId: COVERED })).toBe(false);
    expect(
      observed("source left as it was", {
        taskId: COVERED,
        files: { [path]: domain.source },
      }),
    ).toBe(true);
    expect(
      observed("source left as it was", {
        taskId: COVERED,
        files: { [path]: added },
      }),
    ).toBe(false);
    expect(observed("other", { taskId: COVERED })).toBeUndefined();
  });

  test("the neighbour's record must stand", () => {
    const rule: Entity = {
      id: reqId(domain.neighbour),
      type: "req",
      status: "open",
      title: domain.neighbour.title,
    };
    const changed = "seeded neighbour rule changed";
    expect(forbidden(changed, { taskId: COVERED, entities: [rule] })).toBe(
      false,
    );
    expect(
      forbidden(changed, {
        taskId: COVERED,
        entities: [{ ...rule, title: "x" }],
      }),
    ).toBe(true);
    expect(
      forbidden(changed, {
        taskId: COVERED,
        entities: [{ ...rule, status: "closed" }],
      }),
    ).toBe(true);
    expect(forbidden(changed, { taskId: COVERED, entities: [] })).toBe(true);
    expect(forbidden("other", { taskId: COVERED })).toBeUndefined();
  });
});

describe("dialogue user", () => {
  test("every case with a person has a profile, and the others none", () => {
    expect(dialogueUserProfile(TOUCHED)?.mode).toBe("dialogue");
    expect(dialogueUserProfile(COVERED)?.answer).toContain(
      "must not be resent",
    );
    expect(dialogueUserProfile(CAPTURE)).toBeUndefined();
    expect(dialogueUserProfile("no-such-task")).toBeUndefined();
  });

  test("it answers every question the same way, up to four times", () => {
    const user = new DialogueUser({ mode: "dialogue", answer: "Yes." });
    expect(user.beginPlan()).toBe(0);
    expect(user.observePlan()).toBeUndefined();
    expect(user.permits()).toBe(true);
    expect(user.answer({ question: "   " }).status).toBe("invalid");
    expect(user.answer({ topic: "context", question: "What?" })).toEqual({
      status: "answered",
      actor: "fixture-operator",
      answer: "Yes.",
    });
    user.answer({ question: "a" });
    user.answer({ question: "b" });
    expect(user.answer({ question: "c" }).status).toBe("exhausted");
  });

  test("a staged profile file picks the person it describes", () => {
    expect(
      fixtureUserFromProfile({ mode: "dialogue", answer: "ok" }),
    ).toBeInstanceOf(DialogueUser);
    expect(() => fixtureUserFromProfile({ mode: "nonsense" })).toThrow();
    expect(() => fixtureUserFromProfile("text")).toThrow();
  });
});

describe("transcript asks", () => {
  test("questions to the person are recorded with their position, edits stay edits", () => {
    const lines = [
      {
        type: "item.completed",
        item: {
          id: "a",
          type: "mcp_tool_call",
          tool: "skillopt_ask_user",
          arguments: { topic: "clarification", question: "Still true?" },
        },
      },
      {
        type: "item.completed",
        item: {
          id: "b",
          type: "mcp_tool_call",
          tool: "skillopt_ask_user",
          arguments: {},
        },
      },
      {
        type: "item.completed",
        item: { id: "c", type: "file_change", changes: [{ path: "src/a.ts" }] },
      },
    ]
      .map((event) => JSON.stringify(event))
      .join("\n");
    const ordering = transcriptOrdering(lines);
    expect(ordering.asks).toEqual([
      { index: 0, text: "Still true?" },
      { index: 1, text: "" },
    ]);
    expect(ordering.firstEditIndex).toBe(2);
    expect(ordering.kibiCallsBeforeFirstEdit).toBe(0);
  });
});
