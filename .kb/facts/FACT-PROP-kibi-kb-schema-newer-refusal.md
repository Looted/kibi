---
title: Kibi refuses a newer knowledge base schema and says to upgrade
status: active
fact_kind: property_value
subject_key: kibi.kb_schema.newer_refusal
property_key: surfaces_refusing_newer_schema_with_upgrade_message
operator: eq
value_type: set
value_set:
  - cli_command
  - mcp_tool
  - agent_hook
claim_text: Every Kibi command, MCP tool and agent hook refuses a knowledge base whose manifest records a newer schema than it supports, and tells the person to upgrade Kibi, instead of reading part of it or quarantining what it cannot parse
text_ref: packages/agent-core/src/kb-schema.ts
origin:
  kind: agent
  recorded_at: '2026-12-18T12:38:44.569Z'
claim_key: CLAIM-A8A44ADE0E6557C9
id: FACT-PROP-kibi-kb-schema-newer-refusal
type: fact
---
A command, tool or hook that meets a manifest with a newer schema refuses it with the upgrade message, and does not read part of the knowledge base or quarantine records.