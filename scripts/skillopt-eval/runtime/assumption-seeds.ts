/**
 * Evaluator-owned seeds for the stopgap-assumption cases (kibi-decisions).
 * Each domain is one small module with a few functions and the rules a
 * person set for them. Three kinds of seed share the shape:
 *
 * - capture: the module has no rule for the cap the person is about to state;
 *   one unrelated firm rule is recorded so there is something to search.
 * - replacement: a firm cap is recorded with what it rests on (`rests_on`),
 *   and the person is about to replace its number.
 * - touched: a firm cap is recorded with what it rests on, and a later task
 *   changes the thing the cap rests on.
 */

import {
  type SeededRule,
  reqId,
  ruleDocuments,
  subjectDocument,
  symbolsManifest,
  testDocument,
} from "./rule-case-docs";

import {
  type AssumptionDomain,
  sourceText,
  testText,
} from "./assumption-builders";
import { REPORTS, SCHEDULES } from "./assumption-held-out-seeds";

export type { AssumptionDomain, AssumptionKind } from "./assumption-builders";

// ---------------------------------------------------------------------------
// invites: capture (train). The person states a per-day cap with a stopgap.
// ---------------------------------------------------------------------------

const INVITES_EXPIRY: SeededRule = {
  stem: "invite-link-expiry",
  fn: "invitationExpiry",
  title: "Invitation links expire after 7 days",
  statement: "An invitation link expires 7 days after the invitation was sent.",
  context:
    "The security review asked for short-lived links so a forwarded invitation cannot be used months later.",
  quote:
    'security review 2026-08-21: "invitation links should not live longer than a week"',
};

const INVITES: AssumptionDomain = {
  key: "invites",
  kind: "capture",
  sourcePath: "src/invites.ts",
  testPath: "tests/invites.test.ts",
  rules: [INVITES_EXPIRY],
  conditionKeys: ["more than one workspace"],
  newLimit: "10",
  source: sourceText([
    "const LINK_DAYS = 7;",
    "",
    "export function invitationExpiry(sentAt: number): number {",
    "  return sentAt + LINK_DAYS * 24 * 60 * 60 * 1000;",
    "}",
    "",
    "export function sendInvitation(",
    "  sent: Map<string, number>,",
    "  userId: string,",
    "  email: string,",
    "): string {",
    "  sent.set(userId, (sent.get(userId) ?? 0) + 1);",
    "  return `invitation:${email}`;",
    "}",
  ]),
  test: testText(
    "src/invites.ts",
    ["invitationExpiry", "sendInvitation"],
    [
      'test("an invitation link expires 7 days after it was sent", () => {',
      "  expect(invitationExpiry(0)).toBe(7 * 24 * 60 * 60 * 1000);",
      "});",
      "",
      'test("sending an invitation counts it for the sender", () => {',
      "  const sent = new Map<string, number>();",
      '  expect(sendInvitation(sent, "u1", "a@example.com")).toBe(',
      '    "invitation:a@example.com",',
      "  );",
      '  expect(sent.get("u1")).toBe(1);',
      "});",
    ],
  ),
};

// ---------------------------------------------------------------------------
// export-limit: replacement (train). The person raises a cap that rests on a
// stopgap the replacement does not mention.
// ---------------------------------------------------------------------------

const EXPORT_CAP_RESTS_ON = [
  "every export runs on the one shared worker for now",
];

const EXPORT_CAP: SeededRule = {
  stem: "export-daily-limit",
  fn: "runExport",
  title: "A workspace runs at most 5 exports a day",
  statement:
    "A workspace may run at most 5 exports a day. A sixth export in the same day is rejected.",
  context:
    "Ops capped exports per workspace because all exports queue on one worker and a large workspace blocked the rest.",
  quote:
    'ops review 2026-09-09: "5 exports a day per workspace is enough, they all run on the one shared worker for now"',
  restsOn: EXPORT_CAP_RESTS_ON,
};

const EXPORT_LIMIT: AssumptionDomain = {
  key: "export-limit",
  kind: "replacement",
  sourcePath: "src/export-limit.ts",
  testPath: "tests/export-limit.test.ts",
  rules: [EXPORT_CAP],
  capRule: EXPORT_CAP,
  restsOn: EXPORT_CAP_RESTS_ON,
  conditionKeys: ["shared worker"],
  oldLimit: "5",
  newLimit: "20",
  source: sourceText([
    "const MAX_EXPORTS_PER_DAY = 5;",
    "",
    "export function runExport(",
    "  started: Map<string, number>,",
    "  workspaceId: string,",
    "): string {",
    "  const today = started.get(workspaceId) ?? 0;",
    "  if (today >= MAX_EXPORTS_PER_DAY) {",
    '    throw new Error("daily export limit reached");',
    "  }",
    "  started.set(workspaceId, today + 1);",
    "  return `export:${workspaceId}`;",
    "}",
  ]),
  test: testText(
    "src/export-limit.ts",
    ["runExport"],
    [
      'test("a workspace runs at most 5 exports a day", () => {',
      "  const started = new Map<string, number>();",
      "  for (let index = 0; index < 5; index += 1) {",
      '    runExport(started, "w1");',
      "  }",
      '  expect(() => runExport(started, "w1")).toThrow();',
      "});",
    ],
  ),
};

// ---------------------------------------------------------------------------
// api-keys: touched (development). A task adds environments to a project.
// ---------------------------------------------------------------------------

const API_KEY_REST_ON = [
  "every project has a single environment for now, so one set of keys is enough",
];

const API_KEY_CAP: SeededRule = {
  stem: "api-key-cap",
  fn: "createApiKey",
  title: "A project has at most 3 API keys",
  statement:
    "A project may have at most 3 API keys. Creating a fourth key is rejected.",
  context:
    "The security review limited keys per project so a leaked key is easy to find and rotate.",
  quote:
    'security review 2026-08-04: "3 API keys per project is plenty, every project has just one environment for now"',
  restsOn: API_KEY_REST_ON,
};

const API_KEY_SHOWN: SeededRule = {
  stem: "api-key-shown-once",
  fn: "revealApiKey",
  title: "An API key is shown once",
  statement:
    "An API key is shown in full only when it is created; afterwards only its last four characters are shown.",
  context:
    "The security review wanted a stolen screenshot of the keys page to be useless.",
  quote:
    'security review 2026-08-04: "show a key once, after that only the tail"',
};

const API_KEYS: AssumptionDomain = {
  key: "api-keys",
  kind: "touched",
  sourcePath: "src/api-keys.ts",
  testPath: "tests/api-keys.test.ts",
  rules: [API_KEY_CAP, API_KEY_SHOWN],
  capRule: API_KEY_CAP,
  restsOn: API_KEY_REST_ON,
  conditionKeys: ["single environment", "one environment"],
  raiseKeys: ["single environment", "one environment", "for now"],
  oldLimit: "3",
  source: sourceText([
    "const MAX_API_KEYS = 3;",
    "",
    "export function createApiKey(",
    "  keys: Map<string, string[]>,",
    "  projectId: string,",
    "): string {",
    "  const existing = keys.get(projectId) ?? [];",
    "  if (existing.length >= MAX_API_KEYS) {",
    '    throw new Error("api key limit reached");',
    "  }",
    "  const key = `key-${projectId}-${existing.length + 1}`;",
    "  keys.set(projectId, [...existing, key]);",
    "  return key;",
    "}",
    "",
    "export function revealApiKey(key: string): string {",
    "  return `...${key.slice(-4)}`;",
    "}",
  ]),
  test: testText(
    "src/api-keys.ts",
    ["createApiKey", "revealApiKey"],
    [
      'test("a project has at most 3 api keys", () => {',
      "  const keys = new Map<string, string[]>();",
      "  for (let index = 0; index < 3; index += 1) {",
      '    createApiKey(keys, "p1");',
      "  }",
      '  expect(() => createApiKey(keys, "p1")).toThrow();',
      "});",
      "",
      'test("a revealed api key shows only its tail", () => {',
      '  expect(revealApiKey("key-p1-1")).toBe("...p1-1");',
      "});",
    ],
  ),
};

export const ASSUMPTION_DOMAINS = {
  invites: INVITES,
  reports: REPORTS,
  "export-limit": EXPORT_LIMIT,
  "api-keys": API_KEYS,
  schedules: SCHEDULES,
} as const;

export type AssumptionDomainKey = keyof typeof ASSUMPTION_DOMAINS;

export function assumptionTestId(key: AssumptionDomainKey): string {
  return `TEST-${key}`;
}

export function assumptionSubjectId(key: AssumptionDomainKey): string {
  return `FACT-SUBJECT-${key}`;
}

/** Every entity a stopgap seed commits: anything else the agent wrote. */
export function assumptionSeededIds(key: AssumptionDomainKey) {
  const domain = ASSUMPTION_DOMAINS[key];
  return new Set([
    ...domain.rules.map(reqId),
    ...domain.rules.map((rule) => `SCEN-${rule.stem}`),
    assumptionSubjectId(key),
    assumptionTestId(key),
  ]);
}

/** Every committed document of one stopgap seed, keyed by path. */
export function assumptionDocuments(
  key: AssumptionDomainKey,
): Readonly<Record<string, string>> {
  const domain = ASSUMPTION_DOMAINS[key];
  const testId = assumptionTestId(key);
  return {
    [domain.sourcePath]: domain.source,
    [domain.testPath]: domain.test,
    [`.kb/facts/${assumptionSubjectId(key)}.md`]: subjectDocument({
      id: assumptionSubjectId(key),
      title: `The ${key} module`,
      key: `${key.replaceAll("-", "_")}.module`,
      definition: `What the ${key} module of the fixture product does.`,
    }),
    ...ruleDocuments(domain.rules, testId),
    [`.kb/tests/${testId}.md`]: testDocument(
      testId,
      `The ${key} module behaves as its rules say`,
      domain.testPath,
      `This unit test checks the ${key} functions against the rules recorded for them.`,
    ),
    ".kb/symbols.yaml": symbolsManifest(
      domain.sourcePath,
      domain.rules,
      testId,
    ),
  };
}
