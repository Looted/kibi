---
title: ZCode MCP configuration resolves local MCP
status: active
tags:
  - zcode
  - strict-modeling
fact_kind: property_value
claim_key: CLAIM-EBB199E9155E693A
claim_text: The kibi-zcode MCP configuration must resolve the project-local kibi-mcp binary
claim_span_start: 811
claim_span_end: 887
subject_key: kibi.zcode.kibi_adapter
property_key: mcp_configuration_resolver
canonical_key: kibi_zcode_adapter:mcp_configuration_resolver:eq:project_local_kibi_mcp_binary
operator: eq
value_type: string
value_string: project_local_kibi_mcp_binary
id: FACT-PROP-ZCODE-MCP-RESOLVER
type: fact
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
text_ref: REQ-zcode-adapter-package
---
The exposed MCP configuration must resolve the project-local kibi-mcp binary