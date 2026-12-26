---
title: The portable hooks decide no tool call
status: active
fact_kind: property_value
subject_key: kibi.cursor.kibi_plugin.portable_hooks
property_key: decides_tool_calls
operator: eq
value_type: bool
value_bool: false
origin:
  kind: agent
  recorded_at: '2026-12-25T01:34:21.415Z'
id: FACT-agent-plugin-portable-hooks-never-decide
type: fact
claim_key: CLAIM-967B693331E1AF7C
claim_text: In a Kibi workspace, the portable Agent Plugin hooks must give the agent the session brief, the rule note, the requirements behind the code a tool call read or changed, and one reminder before it stops, without approving or denying a tool call
text_ref: REQ-agent-plugin-portable-hooks
---
The portable hooks never answer allow or deny for a tool call.