---
title: kibi-codex hooks deny only the first edit of firm code
status: active
fact_kind: property_value
subject_key: kibi.codex.kibi_plugin
property_key: hook_outcome_kinds
operator: subset_of
value_type: set
value_set:
  - reminder
  - stop_continuation
  - warning
  - firm_edit_denial
  - pull_request_denial
claim_text: 'kibi-codex hooks must never deny a tool call, except that the PreToolUse hook denies the first edit of code that implements a current firm requirement, once per requirement per session, with a reason that names the rule, and denies a call that opens a pull request or marks one ready while an assumption is open: otherwise they add reminders and warnings, and at Stop they ask the agent to continue'
claim_key: CLAIM-CCA00094E74489BA
text_ref: REQ-codex-hook-limits-v2
origin:
  kind: agent
  recorded_at: '2026-10-27T07:48:11.185Z'
id: FACT-codex-hooks-advisory-only
type: fact
---
Hooks add reminders and warnings to the agent context, and the Stop hook may ask the agent to continue the turn once. The only call a hook denies is the first edit of code that implements a current firm requirement, once per requirement per session (firm_edit_denial). Hooks do not replace MCP tools.
