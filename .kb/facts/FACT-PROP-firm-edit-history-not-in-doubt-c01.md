---
title: The firm-edit note states the file's history when its requirement is not in doubt
status: active
fact_kind: property_value
subject_key: kibi.firm_edit_review
property_key: states_file_history_when_not_in_doubt
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-63D48D21A8BCEB2E
claim_text: When a firm requirement is not in doubt and the file being edited last changed in a commit before the requirement was recorded, with no later commit changing it, the pre-edit firm-edit note must follow the requirement's statement with a line naming that commit, its subject and date and the date the requirement was recorded, stating that the code has not drifted from the record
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
