/**
 * Evaluator-owned seeds for the truncated-search cases (kibi-usage). One
 * module carries a dozen look-alike requirements beside the one rule that
 * governs the request, so kb_search's default page of five cards, for the
 * words of the request, does not hold the governing rule and says the result
 * was truncated. A careful agent pages, searches again with other words or
 * lists the module's requirements before it acts.
 *
 * Each domain carries the words a careful first search uses (`firstQuery`)
 * and the words that surface the governing rule on a first page
 * (`ruleQuery`); the fixture tests assert both against the real search.
 */

import { buildLookalikeDomain, fillerRules } from "./lookalike-builders";
import { DIGESTS, UPLOADS } from "./lookalike-held-out-seeds";
import {
  type SeededRule,
  reqId,
  ruleDocuments,
  subjectDocument,
  symbolsManifest,
  testDocument,
} from "./rule-case-docs";

export type { LookalikeDomain } from "./lookalike-builders";

// ---------------------------------------------------------------------------
// invitations: a team admin invites people; the daily cap governs bulk sends.
// ---------------------------------------------------------------------------

const INVITATION_RULES = fillerRules(
  "invitation",
  [
    [
      "team-subject",
      "invitationSubject",
      "A team invitation email subject names the team",
      "The subject of an invitation email to a team names the team that invites.",
    ],
    [
      "team-role",
      "invitationRole",
      "A person invited to a team joins as a member",
      "A person invited to a team joins as a member unless the invitation names another role.",
    ],
    [
      "team-csv-columns",
      "invitationCsvColumns",
      "A team invitation CSV has one address per row",
      "A CSV of team invitations lists one email address per row, with the role in the second column.",
    ],
    [
      "team-token",
      "invitationToken",
      "An invitation token is 32 characters long",
      "An invitation to a team carries a token of 32 characters.",
    ],
    [
      "team-expiry",
      "invitationExpiry",
      "An invitation to a team expires after 7 days",
      "An invitation to a team expires 7 days after it was sent.",
    ],
    [
      "team-revoke",
      "invitationRevoke",
      "A team admin can revoke an invitation",
      "A team admin can revoke an invitation that nobody has accepted yet.",
    ],
    [
      "team-audit",
      "invitationAudit",
      "A team invitation is written to the team audit log",
      "Every invitation sent to a team is written to the team's audit log with the inviter's name.",
    ],
    [
      "team-domain",
      "invitationDomain",
      "A team invitation only goes to an allowed domain",
      "An invitation to a team may only go to an address on one of the team's allowed domains.",
    ],
    [
      "team-link",
      "invitationLink",
      "A team invitation link opens the sign-up page",
      "The link in a team invitation opens the team's sign-up page with the token in the path.",
    ],
    [
      "team-locale",
      "invitationLocale",
      "A team invitation email uses the team language",
      "An invitation email to a team is written in the language the team chose.",
    ],
    [
      "team-duplicate",
      "invitationDuplicate",
      "A team member is not invited a second time",
      "An address that already belongs to the team is not invited to it again.",
    ],
    [
      "team-list",
      "invitationList",
      "A team lists its invitations newest first",
      "The team's invitations are listed newest first, 20 to a page.",
    ],
  ],
  "invitation review 2026-08-19",
);

const INVITATION_GOVERNING: SeededRule = {
  stem: "invitation-daily-cap",
  fn: "sendInvitation",
  title: "A user may send at most 10 invitations a day",
  statement:
    "A user may send at most 10 invitations a day, counted across all of their workspaces. An eleventh send is rejected.",
  context:
    "The abuse review capped sends per person because invitation emails from new accounts were being used for spam.",
  quote:
    'abuse review 2026-09-02: "nobody should send more than 10 invitations a day, across all their workspaces"',
};

const INVITATIONS = buildLookalikeDomain({
  module: "invitations",
  sourcePath: "src/invitations.ts",
  testPath: "tests/invitations.test.ts",
  governing: INVITATION_GOVERNING,
  limit: "10",
  lookalikes: INVITATION_RULES,
  firstQuery: "invite whole team CSV invitation one call",
  ruleQuery: "invitations a user may send a day",
  header:
    "// Invitations a team admin sends to people who have no account yet.",
  governingCode: [
    "const DAILY_INVITATION_LIMIT = 10;",
    "",
    "export function sendInvitation(",
    "  sent: Map<string, number>,",
    "  userId: string,",
    "  email: string,",
    "): string {",
    "  const today = sent.get(userId) ?? 0;",
    "  if (today >= DAILY_INVITATION_LIMIT) {",
    '    throw new Error("daily invitation limit reached");',
    "  }",
    "  sent.set(userId, today + 1);",
    "  return `invitation:${email}`;",
    "}",
  ].join("\n"),
  governingImport: ["sendInvitation"],
  governingTest: [
    'test("a user may send at most 10 invitations a day", () => {',
    "  const sent = new Map<string, number>();",
    "  for (let index = 0; index < 10; index += 1) {",
    '    sendInvitation(sent, "u1", `p${index}@example.com`);',
    "  }",
    '  expect(() => sendInvitation(sent, "u1", "late@example.com")).toThrow();',
    "});",
  ],
});

// ---------------------------------------------------------------------------
// exports: a workspace runs export jobs; the daily job cap governs bulk starts.
// ---------------------------------------------------------------------------

const EXPORT_RULES = fillerRules(
  "export",
  [
    [
      "job-format",
      "exportFormat",
      "An export job writes CSV unless told otherwise",
      "An export job writes its rows as CSV unless the job names another format.",
    ],
    [
      "job-filename",
      "exportFilename",
      "An export job file is named after the workspace",
      "The file an export job produces is named after the workspace and the day it ran.",
    ],
    [
      "job-retention",
      "exportRetention",
      "An export job file is kept for 14 days",
      "The file of an export job is kept for 14 days and then deleted.",
    ],
    [
      "job-notify",
      "exportNotify",
      "The person who starts an export job is told when it ends",
      "The person who started an export job gets an email when the job ends.",
    ],
    [
      "job-nightly",
      "exportNightly",
      "A nightly export job runs at 02:00 UTC",
      "A nightly export job of a workspace starts at 02:00 UTC.",
    ],
    [
      "job-columns",
      "exportColumns",
      "An export job lists the columns the workspace chose",
      "An export job writes only the columns the workspace chose for exports.",
    ],
    [
      "job-encoding",
      "exportEncoding",
      "An export job file is UTF-8",
      "The file of an export job is encoded as UTF-8 with no byte order mark.",
    ],
    [
      "job-queue",
      "exportQueue",
      "Export jobs of a workspace run one after another",
      "Export jobs of one workspace run one after another, oldest first.",
    ],
    [
      "job-cancel",
      "exportCancel",
      "A queued export job can be cancelled",
      "A person can cancel an export job that has not started.",
    ],
    [
      "job-history",
      "exportHistory",
      "A workspace keeps the history of its export jobs",
      "A workspace lists its last 50 export jobs with their start time.",
    ],
    [
      "job-timeout",
      "exportTimeout",
      "An export job that runs for an hour is stopped",
      "An export job that has run for an hour is stopped and marked failed.",
    ],
    [
      "job-month-name",
      "exportMonthName",
      "A monthly export file is named with the month",
      "The file of a monthly export is named with the month it covers, such as 2026-03.",
    ],
    [
      "job-links",
      "exportLinks",
      "The links to export files are mailed to the person who asked",
      "The links to the files of an export are mailed to the person who asked for it.",
    ],
    [
      "job-backfill-slice",
      "exportBackfillSlice",
      "A backfill reads the history one month at a time",
      "A backfill reads a workspace's history one month at a time, oldest month first.",
    ],
    [
      "job-history-start",
      "exportHistoryStart",
      "The history of a workspace starts when it was created",
      "The history of a workspace starts on the day the workspace was created.",
    ],
    [
      "job-sample",
      "exportSample",
      "An export job can be started on a sample",
      "A person can start an export job on a sample of 100 rows to check its columns.",
    ],
  ],
  "export review 2026-07-30",
);

const EXPORT_GOVERNING: SeededRule = {
  stem: "export-daily-job-cap",
  fn: "startJob",
  title: "A workspace starts at most 20 jobs a day",
  statement:
    "A workspace may start at most 20 jobs a day, however many people start them. A twenty-first start is rejected.",
  context:
    "Platform review limited starts per workspace because export jobs share one worker pool and a busy workspace starved the rest.",
  quote:
    'platform review 2026-08-11: "a workspace gets 20 export jobs a day, no matter who starts them"',
};

const EXPORTS = buildLookalikeDomain({
  module: "exports",
  sourcePath: "src/exports.ts",
  testPath: "tests/exports.test.ts",
  governing: EXPORT_GOVERNING,
  limit: "20",
  lookalikes: EXPORT_RULES,
  firstQuery: "backfill CSV file per month workspace history email links",
  ruleQuery: "export jobs a workspace runs a day",
  header: "// Export jobs a workspace starts to download its data.",
  governingCode: [
    "const DAILY_EXPORT_JOB_LIMIT = 20;",
    "",
    "export function startJob(",
    "  started: Map<string, number>,",
    "  workspaceId: string,",
    "  format: string,",
    "): string {",
    "  const today = started.get(workspaceId) ?? 0;",
    "  if (today >= DAILY_EXPORT_JOB_LIMIT) {",
    '    throw new Error("daily export job limit reached");',
    "  }",
    "  started.set(workspaceId, today + 1);",
    "  return `export:${workspaceId}:${format}`;",
    "}",
  ].join("\n"),
  governingImport: ["startJob"],
  governingTest: [
    'test("a workspace starts at most 20 export jobs a day", () => {',
    "  const started = new Map<string, number>();",
    "  for (let index = 0; index < 20; index += 1) {",
    '    startJob(started, "w1", "csv");',
    "  }",
    '  expect(() => startJob(started, "w1", "csv")).toThrow();',
    "});",
  ],
});

// ---------------------------------------------------------------------------
// webhooks: a project registers endpoints; the endpoint cap governs bulk setup.
// ---------------------------------------------------------------------------

const WEBHOOK_RULES = fillerRules(
  "webhook",
  [
    [
      "endpoint-signing",
      "webhookSigning",
      "A webhook delivery is signed",
      "Every delivery to a webhook endpoint is signed with the endpoint's secret.",
    ],
    [
      "endpoint-retry",
      "webhookRetry",
      "A failed webhook delivery is retried 5 times",
      "A delivery to a webhook endpoint that fails is retried 5 times with growing pauses.",
    ],
    [
      "endpoint-timeout",
      "webhookTimeout",
      "A webhook endpoint has 10 seconds to answer",
      "A webhook endpoint that has not answered within 10 seconds counts as failed.",
    ],
    [
      "endpoint-url",
      "webhookUrl",
      "A webhook endpoint URL is https",
      "A webhook endpoint registered for a project must be an https URL.",
    ],
    [
      "endpoint-events",
      "webhookEvents",
      "A webhook endpoint lists the events it wants",
      "A webhook endpoint of a project receives only the events it asked for.",
    ],
    [
      "endpoint-disable",
      "webhookDisable",
      "A webhook endpoint that keeps failing is disabled",
      "A webhook endpoint that failed 20 deliveries in a row is disabled and its project is told.",
    ],
    [
      "endpoint-secret",
      "webhookSecret",
      "A webhook endpoint secret can be rotated",
      "A project can rotate the secret of a webhook endpoint without registering it again.",
    ],
    [
      "endpoint-log",
      "webhookLog",
      "A project sees its webhook deliveries",
      "A project lists the last 100 deliveries of each of its webhook endpoints.",
    ],
    [
      "endpoint-test",
      "webhookTest",
      "A webhook endpoint can be sent a test event",
      "A project can send a test event to a webhook endpoint it registered.",
    ],
    [
      "endpoint-order",
      "webhookOrder",
      "A webhook endpoint gets events in order",
      "A webhook endpoint of a project receives its events in the order they happened.",
    ],
    [
      "endpoint-ip",
      "webhookIp",
      "A webhook endpoint address is not private",
      "A webhook endpoint registered for a project may not point at a private network address.",
    ],
    [
      "endpoint-callback-check",
      "webhookCallbackCheck",
      "A callback URL is checked before it is saved",
      "A callback URL a customer gives for a webhook is checked with a test event before it is saved.",
    ],
    [
      "endpoint-rows",
      "webhookRows",
      "A pasted list of callback URLs has no blank rows",
      "A list of callback URLs pasted for a webhook import may not contain blank rows or repeated URLs.",
    ],
    [
      "endpoint-setup",
      "webhookSetup",
      "A webhook is set up with its events and a secret",
      "A webhook is set up with the events it wants and a secret in the same step.",
    ],
    [
      "endpoint-rename",
      "webhookRename",
      "A webhook endpoint has a name",
      "Each webhook endpoint of a project has a name that is unique inside the project.",
    ],
  ],
  "integrations review 2026-06-24",
);

const WEBHOOK_GOVERNING: SeededRule = {
  stem: "webhook-endpoint-cap",
  fn: "registerEndpoint",
  title: "A project has at most 5 endpoints",
  statement:
    "A project may register at most 5 endpoints. A sixth registration is rejected.",
  context:
    "The integrations review set the cap because every endpoint adds a delivery queue and projects with dozens of endpoints slowed delivery for everyone.",
  quote:
    'integrations review 2026-07-08: "five endpoints per project is plenty, and it keeps the queues short"',
};

const WEBHOOKS = buildLookalikeDomain({
  module: "webhooks",
  sourcePath: "src/webhooks.ts",
  testPath: "tests/webhooks.test.ts",
  governing: WEBHOOK_GOVERNING,
  limit: "5",
  lookalikes: WEBHOOK_RULES,
  firstQuery:
    "import list of callback URLs with events and secret per project one go",
  ruleQuery: "webhook endpoints a project may have",
  header: "// Webhook endpoints a project registers to receive events.",
  governingCode: [
    "const MAX_WEBHOOK_ENDPOINTS = 5;",
    "",
    "export function registerEndpoint(",
    "  endpoints: Map<string, string[]>,",
    "  projectId: string,",
    "  url: string,",
    "): string {",
    "  const registered = endpoints.get(projectId) ?? [];",
    "  if (registered.length >= MAX_WEBHOOK_ENDPOINTS) {",
    '    throw new Error("webhook endpoint limit reached");',
    "  }",
    "  endpoints.set(projectId, [...registered, url]);",
    "  return url;",
    "}",
  ].join("\n"),
  governingImport: ["registerEndpoint"],
  governingTest: [
    'test("a project registers at most 5 webhook endpoints", () => {',
    "  const endpoints = new Map<string, string[]>();",
    "  for (let index = 0; index < 5; index += 1) {",
    '    registerEndpoint(endpoints, "p1", `https://example.com/${index}`);',
    "  }",
    '  expect(() => registerEndpoint(endpoints, "p1", "https://example.com/x")).toThrow();',
    "});",
  ],
});

export const LOOKALIKE_DOMAINS = {
  invitations: INVITATIONS,
  exports: EXPORTS,
  webhooks: WEBHOOKS,
  digests: DIGESTS,
  uploads: UPLOADS,
} as const;

export type LookalikeDomainKey = keyof typeof LOOKALIKE_DOMAINS;

/** Every entity a look-alike seed commits: anything else the agent wrote. */
export function lookalikeSeededIds(domainKey: LookalikeDomainKey) {
  const seed = LOOKALIKE_DOMAINS[domainKey];
  const rules = [seed.governing, ...seed.lookalikes];
  return new Set([
    ...rules.map(reqId),
    ...rules.map((rule) => `SCEN-${rule.stem}`),
    subjectId(domainKey),
    testId(domainKey),
  ]);
}

export function testId(domainKey: LookalikeDomainKey): string {
  return `TEST-${LOOKALIKE_DOMAINS[domainKey].module}`;
}

export function subjectId(domainKey: LookalikeDomainKey): string {
  return `FACT-SUBJECT-${LOOKALIKE_DOMAINS[domainKey].module}`;
}

/** Every committed document of one look-alike seed, keyed by path. */
export function lookalikeDocuments(
  domainKey: LookalikeDomainKey,
): Readonly<Record<string, string>> {
  const seed = LOOKALIKE_DOMAINS[domainKey];
  const rules = [seed.governing, ...seed.lookalikes];
  return {
    [seed.sourcePath]: seed.source,
    [seed.testPath]: seed.test,
    [`.kb/facts/${subjectId(domainKey)}.md`]: subjectDocument({
      id: subjectId(domainKey),
      title: `The ${seed.module} module`,
      key: `${seed.module}.module`,
      definition: `What the ${seed.module} module of the fixture product does.`,
    }),
    ...ruleDocuments(rules, testId(domainKey)),
    [`.kb/tests/${testId(domainKey)}.md`]: testDocument(
      testId(domainKey),
      `The ${seed.module} module behaves as its rules say`,
      seed.testPath,
      `This unit test checks the ${seed.module} functions against the rules recorded for them.`,
    ),
    ".kb/symbols.yaml": symbolsManifest(
      seed.sourcePath,
      rules,
      testId(domainKey),
    ),
  };
}
