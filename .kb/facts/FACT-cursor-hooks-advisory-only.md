---
title: kibi-cursor hooks only remind and warn
status: active
fact_kind: property_value
subject_key: kibi.cursor.kibi_plugin
property_key: hook_output_kinds
operator: subset_of
value_type: set
value_set:
  - reminder
  - warning
  - pull_request_denial
claim_text: kibi-cursor hooks must only emit reminders and warnings, except that they refuse a call that opens a pull request or marks one ready while an assumption is open
claim_key: CLAIM-C003663EF589ABC2
text_ref: REQ-cursor-hook-limits
origin:
  kind: agent
  recorded_at: '2026-10-27T07:51:47.558Z'
id: FACT-cursor-hooks-advisory-only
type: fact
---
Hooks add reminders and warnings to the agent context; they do not replace MCP tools.