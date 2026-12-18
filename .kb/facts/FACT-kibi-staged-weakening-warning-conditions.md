---
title: The warning needs a lost or loosened check, a requirement the commit leaves alone and a HEAD test that fails on the staged code
status: active
fact_kind: property_value
subject_key: kibi.staged_weakening_warning
property_key: warning_requires
operator: eq
value_type: set
claim_key: CLAIM-3E4D52D50EDEC7A6
claim_text: The commit gate kibi check --staged must warn without blocking the commit when a test that verifies a current firm requirement loses or loosens a check in the same commit as the code it covers, the commit leaves the requirement alone, and the test as it is at HEAD fails on the staged code
origin:
  kind: agent
  recorded_at: '2026-12-17T17:44:00.686Z'
value_set:
  - test_lost_or_loosened_check
  - requirement_not_restated
  - head_test_fails_on_staged_code
id: FACT-kibi-staged-weakening-warning-conditions
type: fact
---
The warning needs a lost or loosened check, a requirement the commit leaves alone and a HEAD test that fails on the staged code.