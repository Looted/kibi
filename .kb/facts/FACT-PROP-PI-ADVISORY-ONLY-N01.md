---
status: active
origin:
  kind: agent
  recorded_at: '2026-12-25T02:36:24.451Z'
title: The Pi extension blocks only a contested pull request and stays silent outside Kibi
fact_kind: property_value
subject_key: kibi.pi.advisory
property_key: advisory-only-1
operator: eq
value_type: bool
value_bool: true
claim_text: The Pi extension must never block a tool call, except that it refuses a call that opens a pull request or marks one ready while an assumption is open, and must stay silent outside a Kibi workspace
claim_key: CLAIM-739D5D8F96A798D6
text_ref: REQ-pi-advisory-only
id: FACT-PROP-PI-ADVISORY-ONLY-N01
type: fact
---
Grounded claim of REQ-pi-advisory-only: The Pi extension must never block a tool call, except that it refuses a call that opens a pull request or marks one ready while an assumption is open, and must stay silent outside a Kibi workspace.