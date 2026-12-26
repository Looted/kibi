---
fact_kind: property_value
subject_key: kibi.openclaw.tool_guard
property_key: blocks_or_holds_other_calls
operator: eq
value_type: bool
value_bool: false
title: The OpenClaw plugin blocks and holds no call other than a contested pull request
status: active
origin:
  kind: agent
  recorded_at: '2026-12-26T04:44:24.793Z'
claim_key: CLAIM-148A4369D9ECBAFA
claim_text: The OpenClaw plugin must not block a tool call or ask for approval, except that it refuses a call that opens a pull request or marks one ready while an assumption is open
text_ref: REQ-openclaw-plugin-not-block-tool-call
id: FACT-openclaw-blocks-no-other-call
type: fact
---
The OpenClaw plugin blocks and holds no call other than a contested pull request.