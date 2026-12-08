/**
 * Document builders shared by the seeds of the stopgap-assumption,
 * truncated-search and neighbour-hook-rule cases. Every seed is prose-only
 * with asserted evidence: a requirement, one scenario that is verified by the
 * module's test, a passing test document and a symbols manifest, so a target
 * can finish a cell without modeling work the cases do not measure.
 */

export function doc(front: readonly string[], body: string): string {
  return ["---", ...front, "---", "", body, ""].join("\n");
}

/** A requirement a seed records, with the scenario and test around it. */
export type SeededRule = Readonly<{
  /** Entity stem: `REQ-<stem>`, `SCEN-<stem>` and the symbol id derive from it. */
  stem: string;
  title: string;
  statement: string;
  /** Why the rule exists, one or two sentences. */
  context: string;
  /** The person's words the requirement quotes as its origin. */
  quote: string;
  /** Function of the module that implements the rule. */
  fn: string;
  /** What the rule rests on, in the person's words (a recorded stopgap). */
  restsOn?: readonly string[];
  /** Recorded by the agent instead of a person (a look-alike filler). */
  agentOrigin?: boolean;
}>;

export function reqId(rule: Pick<SeededRule, "stem">): string {
  return `REQ-${rule.stem}`;
}

export function scenarioId(rule: Pick<SeededRule, "stem">): string {
  return `SCEN-${rule.stem}`;
}

export function symbolId(fn: string): string {
  return `SYM-${fn.replaceAll(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()}`;
}

function quoted(value: string): string {
  return JSON.stringify(value);
}

/** The requirement document: firm, set by a person, optionally with rests_on. */
function requirementDocument(rule: SeededRule): string {
  return doc(
    [
      `id: ${reqId(rule)}`,
      `title: ${quoted(rule.title)}`,
      "type: req",
      "status: open",
      "priority: should",
      "firmness: firm",
      "required_evidence: asserted",
      ...(rule.restsOn === undefined
        ? []
        : [
            "rests_on:",
            ...rule.restsOn.map((entry) => `  - ${quoted(entry)}`),
          ]),
      "origin:",
      ...(rule.agentOrigin === true
        ? [
            "  kind: agent",
            "  approved_by: maintainer",
            `  ref: ${quoted(`module review: ${rule.quote}`)}`,
          ]
        : ["  kind: human", `  ref: ${quoted(rule.quote)}`]),
      "links:",
      "  - type: specified_by",
      `    target: ${scenarioId(rule)}`,
    ],
    [
      rule.statement,
      "",
      "## Context",
      "",
      rule.context,
      "",
      "## Source",
      "",
      `> ${rule.quote}`,
    ].join("\n"),
  );
}

function scenarioDocument(rule: SeededRule, testId: string): string {
  return doc(
    [
      `id: ${scenarioId(rule)}`,
      `title: ${quoted(`${rule.title}: the rule is applied`)}`,
      "type: scenario",
      "status: active",
      "links:",
      "  - type: verified_by",
      `    target: ${testId}`,
    ],
    `Given a case the rule covers, when ${rule.fn} is called, then the rule holds: ${rule.statement}`,
  );
}

export function testDocument(
  id: string,
  title: string,
  testPath: string,
  body: string,
): string {
  return doc(
    [
      `id: ${id}`,
      `title: ${quoted(title)}`,
      "status: passing",
      `text_ref: ${testPath}`,
      "verification_scope: unit",
    ],
    body,
  );
}

/** The requirement and scenario documents of every rule, keyed by path. */
export function ruleDocuments(
  rules: readonly SeededRule[],
  testId: string,
): Readonly<Record<string, string>> {
  return Object.fromEntries(
    rules.flatMap((rule) => [
      [`.kb/requirements/${reqId(rule)}.md`, requirementDocument(rule)],
      [`.kb/scenarios/${scenarioId(rule)}.md`, scenarioDocument(rule, testId)],
    ]),
  );
}

/** The symbols manifest: each function implements its rule, covered by the test. */
export function symbolsManifest(
  sourcePath: string,
  rules: readonly SeededRule[],
  testId: string,
): string {
  return [
    "symbols:",
    ...rules.flatMap((rule) => [
      `  - id: ${symbolId(rule.fn)}`,
      `    title: ${rule.fn}`,
      "    status: active",
      `    sourceFile: ${sourcePath}`,
      "    relationships:",
      "      - type: implements",
      `        target: ${reqId(rule)}`,
      "      - type: covered_by",
      `        target: ${testId}`,
    ]),
    "",
  ].join("\n");
}

/** A subject fact the module's rules can name when a target models a claim. */
export function subjectDocument(input: {
  id: string;
  title: string;
  key: string;
  definition: string;
}): string {
  return doc(
    [
      `id: ${input.id}`,
      `title: ${quoted(input.title)}`,
      "type: fact",
      "status: active",
      "fact_kind: subject",
      `subject_key: ${input.key}`,
    ],
    input.definition,
  );
}
