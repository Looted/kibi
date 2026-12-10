---
title: A holds verdict needs the person's reply to a question that names the commit behind the code
status: active
fact_kind: property_value
subject_key: kibi.firm_edit_review
property_key: holds_needs_answer_after_conflict
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-3893C3BD0793F0C7
claim_text: When a firm requirement is not in doubt and the code implementing it last changed in a commit before the requirement was recorded, with no later commit changing the file, kb_review_firm_edit must refuse a holds verdict for it unless conflictQuestion carries the exact question put to the person, naming that commit, and requestQuote carries their reply, which is neither that question nor part of it
text_ref: packages/cli/src/public/operations/firm-edit-review.ts
tags:
  - firmness
  - check
origin:
  kind: agent
  recorded_at: '2026-12-09T22:05:52.541Z'
id: FACT-PROP-holds-needs-answer-after-conflict-c01
type: fact
---
