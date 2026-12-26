---
title: The portable hooks.json registers five events
status: active
fact_kind: property_value
subject_key: kibi.cursor.kibi_plugin
property_key: hook_events
operator: eq
value_type: set
value_set:
  - PostToolUse
  - PreToolUse
  - SessionStart
  - Stop
  - UserPromptSubmit
claim_key: CLAIM-85FAC420FAF88C84
claim_text: The hooks.json of the kibi-cursor portable Agent Plugin artifact must register exactly the SessionStart, UserPromptSubmit, PreToolUse, PostToolUse and Stop events
text_ref: REQ-cursor-agent-plugin-package-v2
origin:
  kind: agent
  recorded_at: '2026-12-25T01:29:41.279Z'
id: FACT-agent-plugin-hook-events
type: fact
---
The hooks.json of the kibi-cursor portable Agent Plugin artifact must register exactly the SessionStart, UserPromptSubmit, PreToolUse, PostToolUse and Stop events.