---
title: Kibi Firm Edit Review Plan
status: active
text_ref: mcp://kibi/model-requirement
tags:
  - strict-modeling
  - confidence:0.80
  - confidence-band:medium
  - provenance:mcp-kibi-model-requirement
  - lane:strict
  - fact:subject
  - vocabulary:new-subject
fact_kind: subject
subject_key: kibi.firm_edit_review.plan
canonical_key: kibi.firm_edit_review.plan
claim_key: CLAIM-3C9D5638F92C0636
claim_text: kb_check with changed must return one kb_review_firm_edit input for every unreviewed firm edit and none for a firm edit a review recorded as changing the rule, leave its note and statementVersion blank, and never cut it to the size budget.
origin:
  kind: agent
  recorded_at: '2026-12-16T13:33:34.095Z'
id: FACT-SUBJECT-B98BFEA7EFAA740D
type: fact
---
The firmEditReviewPlan of kb_check with changed: the one kb_review_firm_edit input the result carries for the firm edits that no review covers. It includes the entries of every firm_edit_unreviewed finding; it excludes firm_edit_breaks_rule findings and the per-requirement reviewInput inside each finding's evidence.