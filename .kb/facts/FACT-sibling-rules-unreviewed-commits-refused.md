---
title: No commit that links new code passes the gate with a sibling rule lacking a current verdict
status: active
fact_kind: property_value
subject_key: kibi.commit_gate.sibling_rules
property_key: unreviewed_sibling_commits_allowed
operator: eq
value_type: int
value_int: 0
origin:
  kind: agent
  recorded_at: '2026-12-18T15:32:09.096Z'
tags:
  - lane:strict
  - fact:property_value
text_ref: REQ-kibi-commit-gate-sibling-rules
claim_key: CLAIM-4A90E63B9E01857B
claim_text: When a commit links new code to a requirement, the commit gate lists the other current requirements on the same subject and refuses the commit until each is marked as holding for the new code, with a test, or as not applying, with a reason
id: FACT-sibling-rules-unreviewed-commits-refused
type: fact
---
