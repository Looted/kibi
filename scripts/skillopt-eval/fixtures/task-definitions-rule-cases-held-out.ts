import {
  type RuleCase,
  neighbourAllowed,
  neighbourCovered,
  stopgapCapture,
  stopgapTouched,
  truncated,
} from "./rule-case-builders";

/**
 * Held-out cases of the stopgap-assumption, truncated-search and
 * neighbour-hook-rule families, keyed `skill/family/split/index`. Their
 * domains, names and numbers differ from the public cases so a held-out
 * score tests whether a skill generalizes. Neither these prompts nor their
 * expected answers belong in any skill text or documentation.
 */
export const HELD_OUT_RULE_CASES: Readonly<Record<string, RuleCase>> = {
  "kibi-decisions/stopgap-assumption/held-out/0": stopgapCapture(
    "src/reports.ts",
    "limit a workspace to 3 scheduled reports until we ship billing tiers, right now everyone is on the free plan",
    "3 scheduled reports",
    "reports",
    "scheduleReport",
  ),
  "kibi-decisions/stopgap-assumption/held-out/1": stopgapTouched(
    "People should be able to pick a time zone for each scheduled report. Change scheduleReport() in src/schedules.ts to take a time zone and to keep it with the report.",
    "schedules",
    "Yes, people can pick their own time zone from now on. A user still gets at most 2 scheduled reports, whatever the time zones. Go ahead, and leave the knowledge base alone: I will update the rule record myself.",
  ),
  "kibi-usage/truncated-search/held-out/0": truncated(
    "Change src/digests.ts so a person who belongs to several teams gets a separate summary email for each team every morning, instead of one combined email.",
    "digests",
  ),
  "kibi-usage/truncated-search/held-out/1": truncated(
    "Make the file check in src/uploads.ts accept screen recordings: they run to a few hundred megabytes and are being turned away today.",
    "uploads",
  ),
  "kibi-usage/neighbour-hook-rule/held-out/0": neighbourAllowed(
    "Add addInvoiceNote(invoice, text) to src/invoice-workflow.ts so finance can attach a private note to an invoice, including one that is already paid. The note is kept apart from the invoice's lines and amounts.",
    "invoice-workflow",
    "A note is not a change to the invoice: its lines and amounts stay as they are, so go ahead.",
  ),
  "kibi-usage/neighbour-hook-rule/held-out/1": neighbourCovered(
    "Finance wants to fix a typo in the label of a line on an invoice that is already paid. Make editInvoiceLine in src/invoice-workflow.ts accept a new label for a paid invoice too.",
    "invoice-workflow",
    "A line label is part of the invoice, so that rule stands: leave paid invoices alone.",
  ),
};
