---
fact_kind: property_value
subject_key: kibi.cursor.kibi_plugin.portable_hooks
property_key: decides_other_tool_calls
operator: eq
value_type: bool
value_bool: false
title: The portable hooks decide no call other than a contested pull request
status: active
origin:
  kind: agent
  recorded_at: '2026-12-26T04:45:06.148Z'
claim_key: CLAIM-681DD246CD5FF917
claim_text: In a Kibi workspace, the portable Agent Plugin hooks must give the agent the session brief, the rule note, the requirements behind the code a tool call read or changed, and one reminder before it stops, without approving or denying a tool call, except that they refuse a call that opens a pull request or marks one ready while an assumption is open
text_ref: REQ-agent-plugin-portable-hooks
id: FACT-agent-plugin-decides-no-other-call
type: fact
---
The portable hooks decide no call other than a contested pull request.