import type { Scenario } from "../../../scripts/differential/types.js";
import { newProject, outcome } from "../support.js";

const scenario: Scenario = {
  id: "gates-sync-subject-hierarchy",
  findings: [1],
  knownBugInRelease: true,
  summary:
    "kibi sync preserves subject fact part_of, kind_of, and distinct_from arrays in the compiled store",
  expect: {
    includes: [
      '"part_of":["billing.invoice"]',
      '"kind_of":["billing.adjustment"]',
      '"distinct_from":["billing.credit_note"]',
    ],
  },
  async run(context) {
    const project = await newProject(context);
    const { repo } = project;
    repo.write(
      ".kb/facts/billing-invoice.md",
      "---\nid: FACT-SUBJ-BILLING-INVOICE\ntitle: Billing invoice\ntype: fact\nstatus: active\nfact_kind: subject\nsubject_key: billing.invoice\n---\n\nAn issued customer invoice in the billing ledger.\n",
    );
    repo.write(
      ".kb/facts/billing-adjustment.md",
      "---\nid: FACT-SUBJ-BILLING-ADJUSTMENT\ntitle: Billing adjustment\ntype: fact\nstatus: active\nfact_kind: subject\nsubject_key: billing.adjustment\n---\n\nA post-issuance monetary adjustment against a billing document.\n",
    );
    repo.write(
      ".kb/facts/billing-credit.md",
      "---\nid: FACT-SUBJ-BILLING-CREDIT\ntitle: Billing credit note\ntype: fact\nstatus: active\nfact_kind: subject\nsubject_key: billing.credit_note\n---\n\nA standalone credit note for future invoices.\n",
    );
    repo.write(
      ".kb/facts/billing-refund.md",
      "---\nid: FACT-SUBJ-BILLING-REFUND\ntitle: Billing invoice refund\ntype: fact\nstatus: active\nfact_kind: subject\nsubject_key: billing.invoice.refund\npart_of:\n  - billing.invoice\nkind_of:\n  - billing.adjustment\ndistinct_from:\n  - billing.credit_note\n---\n\nA refund paid back against a settled line item of a billing invoice.\n",
    );
    repo.commitAll("seed subject facts");
    context.observe("kibi sync", outcome(await project.sync()));
    context.observe(
      "kb_query FACT-SUBJ-BILLING-REFUND",
      outcome(await project.route("query", { id: "FACT-SUBJ-BILLING-REFUND" })),
    );
  },
};

export default scenario;
