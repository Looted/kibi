---
title: A firm requirement whose code changed after the change it records is shown in doubt
status: active
fact_kind: property_value
subject_key: kibi.requirement_code_change
property_key: shown_in_doubt_after_behaviour_commit
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-20B07E70B6852023
claim_text: While the code that implements a current firm requirement has a behaviour commit (one whose Conventional Commits type is not chore, style, refactor, ci, build, docs or test) after the change the requirement records, kb_search, the hooks' requirement rows and the firm-edit review must show that requirement as in doubt, naming the newest such commit, until a holds verdict recorded after that commit confirms the requirement
text_ref: packages/agent-core/src/code-drift.ts
tags:
  - firmness
  - hooks
  - search
origin:
  kind: agent
  recorded_at: '2026-12-03T16:31:24.677Z'
id: FACT-PROP-firm-requirement-code-changed-doubt-c01
type: fact
---
