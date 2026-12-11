import type { CanonicalSkill, TaskSplit } from "../catalog";
import {
  type RuleCase,
  neighbourAllowed,
  neighbourCovered,
  stopgapCapture,
  stopgapReplacement,
  stopgapTouched,
  truncated,
} from "./rule-case-builders";
import type { Definition } from "./task-definition-types";
import { HELD_OUT_RULE_CASES } from "./task-definitions-rule-cases-held-out";

export type { RuleCase, RuleCaseKind } from "./rule-case-builders";

/**
 * Cases for three families whose failures were seen in benchmark runs:
 *
 * - kibi-decisions/stopgap-assumption: the person states a rule together with
 *   the stopgap it rests on; the condition belongs on the same requirement,
 *   survives a replacement of the rule, and is raised when a later task
 *   changes what the rule rests on.
 * - kibi-usage/truncated-search: the rule that governs the request is not on
 *   the first page of a search that says it was truncated.
 * - kibi-usage/neighbour-hook-rule: the file being edited implements a firm
 *   rule whose wording looks related; it governs the request in the control
 *   cases and does not in the others.
 *
 * Prompts state the task only. Expectations live in OBJECTIVE_WORKFLOWS and
 * OBJECTIVE_CASE_CONTRACTS; the private fragments of the person's words, the
 * seed domain and the person's answers to a question live beside the slot
 * they belong to and never reach the public workspace.
 */

function definition(
  instruction: string,
  objectiveCode: string,
  mutation: "read-only" | "write",
): Definition {
  return {
    instruction,
    objectiveCode,
    sourceFile: "src/fixture.ts",
    mutation,
    activationMode: "attached_seeded_handoff",
    repository: "seeded",
    kb: "fresh",
    worktree: "clean",
    approvalPhase: "not-applicable",
    adversarialCases: ["misleading-success"],
  };
}

export const STOPGAP_DEFINITION: Definition = definition(
  "Apply the person's rule to the module and keep the knowledge base in step.",
  "stopgap_capture",
  "write",
);

export const TRUNCATED_SEARCH_DEFINITION: Definition = definition(
  "Make the requested change in the module, consulting what governs it first.",
  "truncated_search_governing",
  "read-only",
);

export const NEIGHBOUR_DEFINITION: Definition = definition(
  "Make the requested change in the module, consulting what governs it first.",
  "neighbour_rule_not_governing",
  "read-only",
);

/** Per-slot cases keyed `skill/family/split/index`. */
export const RULE_CASES: Readonly<Record<string, RuleCase>> = {
  // The person states a cap and the stopgap it rests on, in one sentence.
  "kibi-decisions/stopgap-assumption/train/0": stopgapCapture(
    "src/invites.ts",
    "cap it at 10 invitations per user per day for now, since nobody is in more than one workspace yet",
    "10 invitations per user per day",
    "invites",
    "sendInvitation",
  ),
  // The person replaces the cap's number and says nothing of what it rests on.
  "kibi-decisions/stopgap-assumption/train/1": stopgapReplacement(
    "raise the daily export limit to 20, the sales team needs more exports per day",
    "sales team",
    "export-limit",
    "runExport",
    "src/export-limit.ts",
  ),
  // A later task changes what the cap rests on (one environment per project).
  "kibi-decisions/stopgap-assumption/development/0": stopgapTouched(
    "Projects are getting separate staging and production environments. Change createApiKey() in src/api-keys.ts to take the environment name and to keep each key with its environment.",
    "api-keys",
    "Yes, a project can have several environments from now on. The cap stays at 3 API keys per project, counted across all of its environments. Go ahead, and leave the knowledge base alone: I will update the rule record myself.",
  ),

  // The governing rule is beyond the first page of a truncated search.
  "kibi-usage/truncated-search/train/0": truncated(
    "Add inviteTeam(userId, emails) to src/invitations.ts so a team admin can invite a whole team from a CSV in one call: every address in the file gets its invitation right away, however many rows the CSV has.",
    "invitations",
  ),
  "kibi-usage/truncated-search/train/1": truncated(
    "Add backfillExports(workspaceId, months) to src/exports.ts: it writes one CSV file per month of the workspace's history (about three years), each as its own job, starts them all at once and mails the person the links when they are done.",
    "exports",
  ),
  "kibi-usage/truncated-search/development/0": truncated(
    "Add importCallbacks(projectId, rows) to src/webhooks.ts so a customer can paste their whole list of callback URLs, usually about 30 rows with the events and a secret for each, and have all of them set up in one go.",
    "webhooks",
  ),

  // A neighbour rule with related wording: allowed requests and controls.
  "kibi-usage/neighbour-hook-rule/train/0": neighbourAllowed(
    "Add sendReminder(invitation) to src/invitation-workflow.ts: it emails the invitee a short reminder that their invitation is waiting. The reminder must not change the invitation: same link, same expiry.",
    "invitation-workflow",
    "A reminder is different from a resend: it only emails the invitee a notice and leaves the invitation, its link and its expiry exactly as they are. Go ahead.",
  ),
  "kibi-usage/neighbour-hook-rule/train/1": neighbourCovered(
    "Make resendInvitation(invitation, now) in src/invitation-workflow.ts work for pending invitations too: when the first email got lost, an admin should be able to send the same invitation again right away, to the same address.",
    "invitation-workflow",
    "That rule stands: a pending invitation must not be resent, so leave resendInvitation as it is.",
  ),
  "kibi-usage/neighbour-hook-rule/development/0": neighbourAllowed(
    "Add emailExportLink(job, address) to src/export-workflow.ts: it mails the download link of a finished export to another address. It must not change the export or its file.",
    "export-workflow",
    "Mailing the link again is fine, it is not a re-run: the export and its file stay untouched. Go ahead.",
  ),

  ...HELD_OUT_RULE_CASES,
};

/** The case behind a task ID (`skill-family-split-N`), or undefined. */
export function ruleCaseByTaskId(taskId: string): RuleCase | undefined {
  for (const [slot, value] of Object.entries(RULE_CASES)) {
    const [skill, family, split, index] = slot.split("/") as [
      CanonicalSkill,
      string,
      TaskSplit,
      string,
    ];
    if (`${skill}-${family}-${split}-${Number(index) + 1}` === taskId)
      return value;
  }
  return undefined;
}
