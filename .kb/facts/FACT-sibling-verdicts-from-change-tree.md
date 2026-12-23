---
title: Verdicts are judged from the change's own tree
status: active
fact_kind: property_value
subject_key: kibi.sibling_rules.verdict_source
property_key: verdicts_judged_from_other_tree
operator: eq
value_type: int
value_int: 0
origin:
  kind: agent
  recorded_at: '2026-12-19T06:22:06.943Z'
tags:
  - lane:strict
  - fact:property_value
text_ref: REQ-kibi-sibling-verdicts-from-change-tree
claim_key: CLAIM-12407015E6516072
claim_text: The commit gate and the range check find sibling verdicts in the change's own tree, so a verdict the change adds, moves or leaves stale is judged as it leaves it
id: FACT-sibling-verdicts-from-change-tree
type: fact
---
