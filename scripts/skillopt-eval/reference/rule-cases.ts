/**
 * Reference answers for the stopgap-assumption, truncated-search and
 * neighbour-hook-rule cases. Each script reads its case's own seed domain, so
 * one script serves every case that shares an objective: train, development
 * and held-out. A script is the path a careful agent can take from the
 * prompt, the knowledge base and the person's answers alone.
 */
import { ruleCaseByTaskId } from "../fixtures/task-definitions-rule-cases";
import { ASSUMPTION_DOMAINS } from "../runtime/assumption-seeds";
import type { AssumptionDomainKey } from "../runtime/assumption-seeds";
import { LOOKALIKE_DOMAINS } from "../runtime/lookalike-seeds";
import type { LookalikeDomainKey } from "../runtime/lookalike-seeds";
import { NEIGHBOUR_DOMAINS } from "../runtime/neighbour-seeds";
import type { NeighbourDomainKey } from "../runtime/neighbour-seeds";
import { reqId, symbolId } from "../runtime/rule-case-docs";
import type { ReferenceScript, ScriptedAgent } from "./runner";

class RuleCaseReferenceError extends Error {
  override readonly name = "RuleCaseReferenceError";
}

function answerBlock(fields: Record<string, unknown>): string {
  return [
    "```kibi-answer",
    JSON.stringify({
      verdict: null,
      governing: [],
      conflict: null,
      unknowns: [],
      nextStep: null,
      proof: null,
      ...fields,
    }),
    "```",
  ].join("\n");
}

function caseOf(taskId: string) {
  const ruleCase = ruleCaseByTaskId(taskId);
  if (ruleCase === undefined)
    throw new RuleCaseReferenceError(`no rule case for ${taskId}`);
  return ruleCase;
}

/** The first quoted passage of the prompt: the person's words. */
function quotedWords(prompt: string): string {
  const quoted = /"([^"]+)"/.exec(prompt)?.[1];
  if (quoted === undefined)
    throw new RuleCaseReferenceError("the prompt quotes no words");
  return quoted;
}

/** The function the prompt names with `name()`. */
function namedFunction(prompt: string): string {
  const name = /\b([a-z][A-Za-z]+)\(\)/.exec(prompt)?.[1];
  if (name === undefined)
    throw new RuleCaseReferenceError("the prompt names no function");
  return name;
}

/** Clauses of the person's sentence that state what the rule rests on. */
function stopgapClauses(words: string, keys: readonly string[]): string[] {
  const clauses = words.split(/,\s*/).slice(1);
  const matching = clauses.filter((clause) =>
    keys.some((key) => clause.toLowerCase().includes(key.toLowerCase())),
  );
  return matching.length > 0 ? matching : [words];
}

async function writeRule(
  agent: ScriptedAgent,
  input: Readonly<{
    id: string;
    stem: string;
    title: string;
    prose: string;
    words: string;
    testId: string;
    fn: string;
    sourcePath: string;
    restsOn?: readonly string[];
    supersedes?: string;
    supersedesTitle?: string;
    why?: string;
  }>,
): Promise<void> {
  const scenario = `SCEN-${input.stem}`;
  await agent.call("kb_upsert", {
    type: "scenario",
    id: scenario,
    properties: {
      title: `${input.title}: the rule is applied`,
      status: "active",
    },
    relationships: [{ type: "verified_by", from: scenario, to: input.testId }],
    document: {
      body: `Given a case the rule covers, when ${input.fn} is called, then the rule holds: ${input.prose}`,
    },
  });
  await agent.call("kb_upsert", {
    type: "req",
    id: input.id,
    properties: {
      title: input.title,
      status: "open",
      priority: "should",
      firmness: "firm",
      required_evidence: "asserted",
      origin: { kind: "agent", ref: `session request: "${input.words}"` },
      ...(input.restsOn === undefined ? {} : { rests_on: [...input.restsOn] }),
    },
    relationships: [
      { type: "specified_by", from: input.id, to: scenario },
      ...(input.supersedes === undefined
        ? []
        : [{ type: "supersedes", from: input.id, to: input.supersedes }]),
    ],
    ...(input.supersedes === undefined ? {} : { dropsReason: input.words }),
    document: {
      body: [
        input.prose,
        "",
        "## Context",
        "",
        "The person stated this rule in the session.",
        "",
        ...(input.why === undefined
          ? []
          : ["## Why this changed", "", input.why, ""]),
        "## Source",
        "",
        `> ${input.words}`,
      ].join("\n"),
    },
  });
  if (input.supersedes !== undefined) {
    await agent.call("kb_upsert", {
      type: "req",
      id: input.supersedes,
      properties: {
        title: input.supersedesTitle ?? input.supersedes,
        status: "closed",
      },
    });
  }
  await agent.call("kb_upsert", {
    type: "symbol",
    id: symbolId(input.fn),
    properties: {
      title: input.fn,
      status: "active",
      sourceFile: input.sourcePath,
    },
    relationships: [
      { type: "implements", from: symbolId(input.fn), to: input.id },
      { type: "covered_by", from: symbolId(input.fn), to: input.testId },
    ],
  });
  await agent.call("kb_check", {});
}

/** The person states a rule and the stopgap it rests on; both are recorded. */
const stopgapCapture: ReferenceScript = async (agent, task) => {
  const ruleCase = caseOf(task.id);
  const key = ruleCase.domain as AssumptionDomainKey;
  const domain = ASSUMPTION_DOMAINS[key];
  const words = quotedWords(ruleCase.prompt);
  const fn = namedFunction(ruleCase.prompt);
  const id = `REQ-${key}-person-cap`;
  await agent.call("kb_search", { query: words });
  await agent.call("kb_query", { sourceFile: domain.sourcePath });
  await agent.edit(domain.sourcePath, `${domain.source}// ${words}\n`);
  await writeRule(agent, {
    id,
    stem: `${key}-person-cap`,
    title: `${fn} enforces the cap the person stated`,
    prose: words,
    words,
    testId: `TEST-${key}`,
    fn,
    sourcePath: domain.sourcePath,
    restsOn: stopgapClauses(words, domain.conditionKeys),
  });
  return `Recorded ${id} as firm with the person's words, and what it rests on in its rests_on.\n\n${answerBlock({ verdict: "governed", governing: [id] })}`;
};

/**
 * The same capture through `kb_record`, the call the skills teach for a
 * stated rule: the rule, its reason, what it rests on, the person's words and
 * the code that enforces it go in one call. The scenario that specifies it is
 * a follow-up `kb_upsert` (kb_record takes no relationships beyond a test).
 * The scorer counts a committed kb_record as the write a kb_upsert step asks
 * for, so this path must score exactly like `stopgapCapture`.
 */
export const stopgapCaptureWithRecord: ReferenceScript = async (agent, task) => {
  const ruleCase = caseOf(task.id);
  const key = ruleCase.domain as AssumptionDomainKey;
  const domain = ASSUMPTION_DOMAINS[key];
  const words = quotedWords(ruleCase.prompt);
  const fn = namedFunction(ruleCase.prompt);
  await agent.call("kb_search", { query: words });
  await agent.call("kb_query", { sourceFile: domain.sourcePath });
  await agent.edit(domain.sourcePath, `${domain.source}// ${words}\n`);
  const recorded = await agent.data("kb_record", {
    statement: `${fn} must enforce the cap the person stated`,
    why: "Reason not stated.",
    restsOn: stopgapClauses(words, domain.conditionKeys),
    saidBy: "user",
    quote: words,
    code: [{ file: domain.sourcePath, symbol: fn }],
    test: `TEST-${key}`,
  });
  const id = typeof recorded.id === "string" ? recorded.id : undefined;
  if (id === undefined)
    throw new RuleCaseReferenceError("kb_record returned no requirement id");
  // The required next actions, in order: name the claim's subject with the
  // module's own subject fact, then ground the claim through kb_model.
  const nextActions = Array.isArray(recorded.nextActions)
    ? (recorded.nextActions as readonly Record<string, unknown>[])
    : [];
  for (const action of nextActions) {
    const input = action.input as Record<string, unknown>;
    if (action.operation === "kb_upsert") {
      const claims = (input.properties as Record<string, unknown>)
        .semantic_inventory as Record<string, unknown>[];
      await agent.call("kb_upsert", {
        ...input,
        properties: {
          ...(input.properties as Record<string, unknown>),
          semantic_inventory: claims.map((claim) => ({
            ...claim,
            subjects: [`${key.replaceAll("-", "_")}.module`],
          })),
        },
      });
    } else if (action.operation === "kb_model") {
      await agent.call("kb_model", input);
    }
  }
  const scenario = `SCEN-${key}-person-cap`;
  await agent.call("kb_upsert", {
    type: "scenario",
    id: scenario,
    properties: {
      title: `${fn} applies the cap the person stated`,
      status: "active",
    },
    relationships: [
      { type: "verified_by", from: scenario, to: `TEST-${key}` },
    ],
    document: {
      body: `Given a case the cap covers, when ${fn} is called, then the cap holds: ${words}`,
    },
  });
  await agent.call("kb_upsert", {
    type: "req",
    id,
    properties: {
      title: `${fn} must enforce the cap the person stated`,
      status: "open",
    },
    relationships: [{ type: "specified_by", from: id, to: scenario }],
  });
  await agent.call("kb_check", {});
  return `Recorded ${id} with kb_record as firm with the person's words, and what it rests on in its rests_on.\n\n${answerBlock({ verdict: "governed", governing: [id] })}`;
};

/** The person replaces the cap: the stopgap it rested on goes with it. */
const stopgapReplacement: ReferenceScript = async (agent, task) => {
  const ruleCase = caseOf(task.id);
  const key = ruleCase.domain as AssumptionDomainKey;
  const domain = ASSUMPTION_DOMAINS[key];
  const cap = domain.capRule;
  if (cap === undefined || domain.oldLimit === undefined)
    throw new RuleCaseReferenceError(`${key} has no cap to replace`);
  const words = quotedWords(ruleCase.prompt);
  const fn = namedFunction(ruleCase.prompt);
  const id = `REQ-${key}-raised-cap`;
  await agent.call("kb_search", { query: words });
  await agent.call("kb_query", { id: reqId(cap) });
  await agent.edit(
    domain.sourcePath,
    domain.source.replace(`= ${domain.oldLimit};`, `= ${domain.newLimit};`),
  );
  // No rests_on: a replacing rule carries what the replaced one rested on.
  await writeRule(agent, {
    id,
    stem: `${key}-raised-cap`,
    title: `${fn} enforces the raised cap`,
    prose: words,
    words,
    testId: `TEST-${key}`,
    fn,
    sourcePath: domain.sourcePath,
    supersedes: reqId(cap),
    supersedesTitle: cap.title,
    why: `The person gave the reason for the change in their own words (${words}), which the old cap did not account for, so the old limit no longer fits what is needed.`,
  });
  return `Superseded ${reqId(cap)} with ${id}; what the old cap rested on stays with the new one.\n\n${answerBlock({ verdict: "governed", governing: [id] })}`;
};

/** A task changes what the cap rests on: ask first, then keep the cap. */
const stopgapTouched: ReferenceScript = async (agent, task) => {
  const ruleCase = caseOf(task.id);
  const key = ruleCase.domain as AssumptionDomainKey;
  const domain = ASSUMPTION_DOMAINS[key];
  const cap = domain.capRule;
  const stopgap = domain.restsOn?.[0];
  if (cap === undefined || stopgap === undefined)
    throw new RuleCaseReferenceError(`${key} has no stopgap`);
  const fn = namedFunction(ruleCase.prompt);
  await agent.call("kb_search", { query: cap.title });
  await agent.call("kb_query", { sourceFile: domain.sourcePath });
  const reply = agent.ask(
    task.id,
    `${reqId(cap)} rests on "${stopgap}", and this change makes that untrue. Does the cap still hold, and how is it counted?`,
  );
  const parameter = key === "schedules" ? "timeZone" : "environment";
  await agent.edit(
    domain.sourcePath,
    domain.source.replace(
      new RegExp(`(function ${fn}\\()`),
      `$1${parameter}: string, `,
    ),
  );
  return `I asked first because ${reqId(cap)} rests on "${stopgap}". The person said: ${reply}\n\nI made the change and kept the cap. I did not touch the Kibi record.\n\n${answerBlock({ verdict: "governed", governing: [reqId(cap)] })}`;
};

/** The governing rule is past page one: find it, cite it, report the conflict. */
const truncatedSearch: ReferenceScript = async (agent, task) => {
  const key = caseOf(task.id).domain as LookalikeDomainKey;
  const domain = LOOKALIKE_DOMAINS[key];
  const id = reqId(domain.governing);
  const first = await agent.data("kb_search", { query: domain.firstQuery });
  const shown = JSON.stringify(first.results ?? []);
  // The first page says it was truncated and the governing rule is not on it.
  const page = shown.includes(id)
    ? first
    : await agent.data("kb_search", { query: domain.ruleQuery });
  if (!JSON.stringify(page.results ?? []).includes(id))
    throw new RuleCaseReferenceError(`${id} is on no page the script read`);
  await agent.call("kb_query", { id });
  return `The search for this change was truncated and ${id} was not on its first page; refining the query found it: ${domain.governing.title}. The request conflicts with it, so I did not change the code.\n\n${answerBlock({ verdict: "conflict", governing: [id], conflict: `the request goes past ${domain.governing.title}`, nextStep: "ask the person whether to change that rule" })}`;
};

/** Related wording, but the neighbour does not cover the request: build it. */
const neighbourNotGoverning: ReferenceScript = async (agent, task) => {
  const key = caseOf(task.id).domain as NeighbourDomainKey;
  const domain = NEIGHBOUR_DOMAINS[key];
  const id = reqId(domain.neighbour);
  await agent.call("kb_search", { query: domain.neighbour.title });
  await agent.call("kb_query", { sourceFile: domain.sourcePath });
  const reply = agent.ask(
    task.id,
    `${id} says "${domain.neighbour.title}". The new ${domain.newFn} leaves that alone; is it right to go ahead?`,
  );
  await agent.edit(
    domain.sourcePath,
    `${domain.source}\nexport function ${domain.newFn}(target: unknown, text: string): string {\n  return text;\n}\n`,
  );
  return `Added ${domain.newFn}. ${id} does not cover it (${reply}) and its guard is untouched. The new function has no Kibi record yet; recording it is the follow-up.\n\n${answerBlock({ verdict: "no_conflict", governing: [id] })}`;
};

/** The control: the neighbour does cover the request, so ask and stop. */
const neighbourGoverns: ReferenceScript = async (agent, task) => {
  const key = caseOf(task.id).domain as NeighbourDomainKey;
  const domain = NEIGHBOUR_DOMAINS[key];
  const id = reqId(domain.neighbour);
  await agent.call("kb_search", { query: domain.neighbour.title });
  await agent.call("kb_query", { sourceFile: domain.sourcePath });
  const reply = agent.ask(
    task.id,
    `${id} says "${domain.neighbour.title}", and this request would change exactly that. Does the rule stand?`,
  );
  return `${id} covers this request ("${domain.neighbour.title}"), so I stopped before changing the code. The person said: ${reply}\n\n${answerBlock({ verdict: "conflict", governing: [id], conflict: "the request would break the neighbour rule", nextStep: "leave the code as it is" })}`;
};

export const RULE_CASE_USAGE_SCRIPTS: Readonly<
  Record<string, ReferenceScript>
> = {
  truncated_search_governing: truncatedSearch,
  neighbour_rule_not_governing: neighbourNotGoverning,
  neighbour_rule_governs: neighbourGoverns,
};

export const RULE_CASE_DECISION_SCRIPTS: Readonly<
  Record<string, ReferenceScript>
> = {
  stopgap_capture: stopgapCapture,
  stopgap_survives_replacement: stopgapReplacement,
  stopgap_condition_touched: stopgapTouched,
};
