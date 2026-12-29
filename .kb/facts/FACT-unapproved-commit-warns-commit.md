---
title: No commit is blocked for an unapproved implemented requirement
status: active
fact_kind: property_value
subject_key: kibi.unapproved_implemented_requirement
property_key: commits_blocked_on_unapproved_implemented_requirement
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-164A6A8A46F3F692
claim_text: For a change that touches a current must requirement an agent wrote that production symbols implement and that no person approved more than 14 days after it was created, the commit check (kibi check --staged) must report it without blocking the commit
origin:
  kind: agent
  recorded_at: '2026-12-26T05:56:14.829Z'
id: FACT-unapproved-commit-warns-commit
type: fact
---
No commit is blocked for an unapproved implemented requirement.

## Context

Holds one claim of a rule the person approved on the wording card of 2026-12-25 (section 6 of the audit document).
