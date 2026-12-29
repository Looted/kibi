---
title: A write refuses a malformed fact key
status: active
fact_kind: property_value
subject_key: kibi.write.fact_key
property_key: malformed_refused
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-C895EDF0E49659F7
claim_text: A write must refuse a fact subject_key or property_key that is empty or holds whitespace, a control or format character, or an equals sign
text_ref: REQ-kibi-write-refuse-malformed-fact-key
origin:
  kind: agent
  ref: 'Proposed from a defect report on engine input handling: a subject_key holding name=password was accepted and quoted back in warnings. Approved by the owner on 2026-12-29: "Approve the rule".'
  approved_by: maintainer
  recorded_at: '2026-12-29T02:20:29.980Z'
id: FACT-kibi-write-fact-key-malformed-refused
type: fact
---
