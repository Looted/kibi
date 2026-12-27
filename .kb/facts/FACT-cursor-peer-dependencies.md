---
title: kibi-cursor depends on @getkibi/cli and @getkibi/mcp as peers
status: active
fact_kind: property_value
subject_key: kibi.cursor.kibi_plugin
property_key: peer_dependencies
operator: eq
value_type: set
value_set:
  - '@getkibi/cli'
  - '@getkibi/mcp'
claim_text: The kibi-cursor package must declare exactly @getkibi/cli and @getkibi/mcp as peer dependencies
claim_key: CLAIM-9D84E433B4B4CC28
text_ref: REQ-cursor-plugin-package
origin:
  kind: agent
  recorded_at: '2026-10-27T07:52:14.841Z'
id: FACT-cursor-peer-dependencies
type: fact
---
The project installs @getkibi/cli and @getkibi/mcp itself; kibi-cli brings kibi-core.