---
title: A verdict made before the statement or the code changed is not accepted
status: active
fact_kind: property_value
subject_key: kibi.sibling_rules.verdicts
property_key: stale_verdicts_accepted
operator: eq
value_type: int
value_int: 0
origin:
  kind: agent
  recorded_at: '2026-12-18T16:35:57.762Z'
tags:
  - lane:strict
  - fact:property_value
text_ref: REQ-kibi-sibling-rule-verdicts
claim_key: CLAIM-F725750BA8EFF350
claim_text: Kibi records a verdict on a sibling rule of new code through kb_review_firm_edit, as a file bound to the sibling's statement and to the new code, and a later edit to either makes the verdict stale and asks again
id: FACT-sibling-rule-verdicts-stale-refused
type: fact
---
