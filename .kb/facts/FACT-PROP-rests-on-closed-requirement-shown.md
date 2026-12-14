---
title: Search, query and hooks show what a closed predecessor still rested on
status: active
fact_kind: property_value
subject_key: kibi.requirement.rests_on
property_key: closed_requirement_assumptions_not_shown
operator: eq
value_type: int
value_int: 0
origin:
  kind: agent
  recorded_at: '2026-12-13T09:08:14.979Z'
claim_text: When kb_query, kb_search or a read hook shows a current requirement that supersedes a closed one, it must also show each item the closed requirement rested on that the current one's rests_on does not hold, naming the closed requirement
text_ref: packages/agent-core/src/assumption-text.ts
claim_key: CLAIM-3A42D7261ABF19AB
id: FACT-PROP-rests-on-closed-requirement-shown
type: fact
---
