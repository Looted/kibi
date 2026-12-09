---
title: A firm requirement whose code changed after the change it records is shown in doubt
status: active
fact_kind: property_value
subject_key: kibi.requirement_code_change
property_key: shown_in_doubt_after_behaviour_commit
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-FD7F46113D5C0BE4
claim_text: While a commit after the change a current firm requirement records changes code lines, not only comments, in the code that implements it, those lines share a term with the requirement's statement (an identifier counts whole and split on case and underscores) or contain a number the statement also contains, and its Conventional Commits type, if it has one, is not chore, style, refactor, ci, build, docs or test, kb_search, the hooks' requirement rows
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
