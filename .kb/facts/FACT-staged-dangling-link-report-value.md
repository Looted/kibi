---
title: kibi.staged_check.dangling_link_report missing_endpoint_links_unreported equals 0
status: active
fact_kind: property_value
subject_key: kibi.staged_check.dangling_link_report
property_key: missing_endpoint_links_unreported
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-25390C1013867E2D
claim_text: kibi check --staged must report a staged link with a missing endpoint as a no-dangling-refs finding
text_ref: REQ-kibi-staged-merge-judged
tags:
  - lane:strict
  - fact:property_value
  - check
  - staged
origin:
  kind: agent
  recorded_at: '2026-12-29T14:00:47.878Z'
id: FACT-staged-dangling-link-report-value
type: fact
---
The grounded claim of REQ-kibi-staged-merge-judged: kibi check --staged must report a staged link with a missing endpoint as a no-dangling-refs finding.