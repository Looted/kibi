---
title: No host hook skips an applied kb_supersede or counts a plan-only call or a dry run as a KB write
status: active
fact_kind: property_value
subject_key: kibi.agent_hooks.kb_write_count
property_key: supersede_write_counting_errors
operator: eq
value_type: int
value_int: 0
origin:
  kind: agent
  recorded_at: '2026-12-17T02:00:34.877Z'
tags:
  - lane:strict
  - fact:property_value
text_ref: REQ-every-agent-host-s-hooks-count
claim_key: CLAIM-661EDFA817B512B0
claim_text: Every agent host's hooks must count an applied kb_supersede (a call with approvedPlanHash, or kibi supersede) as a KB write that records a requirement, and must not count a plan-only call or a dry run
id: FACT-hooks-count-applied-supersede
type: fact
---
