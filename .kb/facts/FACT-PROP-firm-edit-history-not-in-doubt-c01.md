---
title: The firm-edit note states the history of the edited lines when its requirement is not in doubt
status: active
fact_kind: property_value
subject_key: kibi.firm_edit_review
property_key: states_file_history_when_not_in_doubt
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-0B443C8A8CD4C3AB
claim_text: When a firm requirement is not in doubt and the file being edited last changed in a commit before the requirement was recorded, with no later commit changing the file, the pre-edit firm-edit note must follow the requirement's statement with a line naming the last commit that touched the edited symbol's lines (the file's last commit when those lines are unknown), its subject and date and the date the requirement was recorded, stating that the code has not drifted from the record and that the agent must ask the person before changing that behaviour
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
