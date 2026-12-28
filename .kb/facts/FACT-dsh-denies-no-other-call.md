---
fact_kind: property_value
subject_key: kibi.dsh_plugin
property_key: denies_other_calls
operator: eq
value_type: bool
value_bool: false
title: The dsh plugin denies no call other than a contested pull request
status: active
origin:
  kind: agent
  recorded_at: '2026-12-26T04:44:46.069Z'
claim_key: CLAIM-71872CFCDF2F89A9
claim_text: The dsh plugin must never deny a tool call or reject a step, except that it refuses a call that opens a pull request or marks one ready while an assumption is open
text_ref: REQ-dsh-hooks-advise-only
id: FACT-dsh-denies-no-other-call
type: fact
---
The dsh plugin denies no call other than a contested pull request.