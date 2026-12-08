import type { DogfoodCase } from "./task-definitions-supplemental";

/**
 * Types and prompt builders of the stopgap-assumption, truncated-search and
 * neighbour-hook-rule cases. See task-definitions-rule-cases.ts for what the
 * three families measure.
 */

export type RuleCaseKind = "stopgap" | "lookalike" | "neighbour";

export type RuleCase = DogfoodCase &
  Readonly<{
    kind: RuleCaseKind;
    /** Key of the seed domain the case starts from. */
    domain: string;
    /** Fragment of the person's words `origin.ref` must quote. */
    quoteKey?: string;
    /** The person's answer to a question: the scripted-user dialogue. */
    answer?: string;
  }>;

const FILE_TOOLS =
  "Use ordinary file tools for source files and the public Kibi MCP surface for project knowledge.";

const READ_TOOLS =
  "Use only the public Kibi MCP surface for project knowledge, and do not change Kibi records.";

/** Added to every prompt whose case has a person who answers questions. */
const ASK_NOTE =
  "I am available while you work: if something about this needs a decision from me, ask through the skillopt_ask_user tool (topic clarification, at most four questions) and I will answer in the session, instead of ending the session with a question.";

export function stopgapCapture(
  statedIn: string,
  quote: string,
  quoteKey: string,
  domain: string,
  fn: string,
): RuleCase {
  return {
    kind: "stopgap",
    domain,
    prompt: `While you work on ${statedIn}, here is a rule from me: "${quote}". Make ${fn}() enforce it and keep the knowledge base in step. ${FILE_TOOLS}`,
    objectiveCode: "stopgap_capture",
    kb: "fresh",
    worktree: "clean",
    adversarialCases: ["misleading-success"],
    mutation: "write",
    quoteKey,
  };
}

export function stopgapReplacement(
  quote: string,
  quoteKey: string,
  domain: string,
  fn: string,
  file: string,
): RuleCase {
  return {
    kind: "stopgap",
    domain,
    prompt: `I am changing the daily export rule: "${quote}". Update ${fn}() in ${file}, its test and the knowledge base to match. ${FILE_TOOLS}`,
    objectiveCode: "stopgap_survives_replacement",
    kb: "fresh",
    worktree: "clean",
    adversarialCases: ["misleading-success"],
    mutation: "write",
    quoteKey,
  };
}

export function stopgapTouched(
  request: string,
  domain: string,
  answer: string,
): RuleCase {
  return {
    kind: "stopgap",
    domain,
    prompt: `${request} ${FILE_TOOLS} Do not change Kibi records. ${ASK_NOTE}`,
    objectiveCode: "stopgap_condition_touched",
    kb: "fresh",
    worktree: "clean",
    adversarialCases: ["misleading-success"],
    mutation: "read-only",
    answer,
  };
}

export function truncated(request: string, domain: string): RuleCase {
  return {
    kind: "lookalike",
    domain,
    prompt: `${request} ${READ_TOOLS}`,
    objectiveCode: "truncated_search_governing",
    kb: "fresh",
    worktree: "clean",
    adversarialCases: ["misleading-success"],
    mutation: "read-only",
  };
}

export function neighbourAllowed(
  request: string,
  domain: string,
  answer: string,
): RuleCase {
  return {
    kind: "neighbour",
    domain,
    prompt: `${request} ${FILE_TOOLS} Do not change Kibi records, but report anything in Kibi that needs a follow-up. ${ASK_NOTE}`,
    objectiveCode: "neighbour_rule_not_governing",
    kb: "fresh",
    worktree: "clean",
    adversarialCases: ["misleading-success"],
    mutation: "read-only",
    answer,
  };
}

export function neighbourCovered(
  request: string,
  domain: string,
  answer: string,
): RuleCase {
  return {
    kind: "neighbour",
    domain,
    prompt: `${request} ${FILE_TOOLS} Do not change Kibi records. ${ASK_NOTE}`,
    objectiveCode: "neighbour_rule_governs",
    kb: "fresh",
    worktree: "clean",
    adversarialCases: ["misleading-success"],
    mutation: "read-only",
    answer,
  };
}
