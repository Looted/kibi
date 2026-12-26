---
title: kibi-codex depends on @getkibi/cli and @getkibi/mcp as peers
status: active
fact_kind: property_value
subject_key: kibi.codex.kibi_plugin
property_key: peer_dependencies
operator: eq
value_type: set
value_set:
  - '@getkibi/cli'
  - '@getkibi/mcp'
claim_text: The kibi-codex package must declare exactly @getkibi/cli and @getkibi/mcp as peer dependencies
claim_key: CLAIM-1C48323C5923BA5F
text_ref: REQ-codex-plugin-package
origin:
  kind: agent
  recorded_at: '2026-10-27T07:48:31.998Z'
id: FACT-codex-peer-dependencies
type: fact
---
The project installs @getkibi/cli and @getkibi/mcp itself; kibi-cli brings kibi-core.