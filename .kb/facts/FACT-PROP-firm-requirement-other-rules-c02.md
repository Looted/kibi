---
title: A result that shows a firm requirement lists, for each other current requirement on its code path, its statement and its reason, unless the search abstained
status: active
fact_kind: property_value
subject_key: kibi.firm_requirement_result
property_key: fields_listed_for_each_other_requirement
operator: eq
value_type: set
value_set:
  - id
  - statement
  - reason
claim_key: CLAIM-4EED4D8CF87146C0
claim_text: When kb_query, kb_review_firm_edit or the first result of a kb_search that did not abstain shows a firm requirement, the result must also list the other current requirements linked to the same code path, each with its reason, and ask that a question to the person name every one the change touches
text_ref: packages/agent-core/src/read-context.ts
tags:
  - firmness
  - search
  - hooks
origin:
  kind: agent
  recorded_at: '2027-01-01T16:12:43.284Z'
id: FACT-PROP-firm-requirement-other-rules-c02
type: fact
---
