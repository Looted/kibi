---
title: The firm-edit note cites the commit behind the edited lines when its requirement is not in doubt
status: active
fact_kind: property_value
subject_key: kibi.firm_edit_review
property_key: note_states_file_history
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-A82A1ECE93967A55
claim_text: When a firm requirement is not in doubt and the file being edited last changed in a commit before the requirement was recorded that is not missing from origin's default branch, with no later commit changing the file, the pre-edit firm-edit note must follow the requirement's statement with a line naming the commit that introduced the current behaviour of the edited symbol's lines (the file's when those lines are unknown), its subject and date and the date the requirement was recorded, stating that the code has not drifted from the record, that only the person can say which holds, and that the agent goes on with the side it recommends as a recorded assumption and asks at the end, and also naming the last commit that touched those lines when it is a different one
text_ref: packages/agent-core/src/decision-guard.ts
tags:
  - firmness
  - hooks
origin:
  kind: agent
  recorded_at: '2026-12-09T19:30:56.592Z'
id: FACT-PROP-firm-edit-history-not-in-doubt-c01
type: fact
---
