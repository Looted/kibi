---
title: The default Kibi MCP tool catalog shall hold 20 tools
status: open
firmness: firm
priority: must
origin:
  kind: human
  ref: 'Owner decision 2026-12-16T16:32:51Z: asked "Expose kb_supersede as an MCP tool, raising the default catalog from 19 to 20?", answered "Add it to MCP (20 tools)". Owner decision 2026-12-16T16:47:21Z: asked "Raise the MCP size ceiling so kb_supersede fits as tool 20?", answered "Raise ceilings by about 7k".'
  recorded_at: '2026-12-16T16:50:03.236Z'
tags: []
rationale: The owner asked to expose kb_supersede as an MCP tool, raising the default catalog from 19 to 20 tools, and to raise the size ceiling so it fits as tool 20. The tool registry (TOOLS and OPTIONAL_TOOL_NAMES in packages/mcp/src/tools-config.ts) fixes which tools the Kibi MCP server can expose. These claims were split from REQ-kibi-mcp-tool-consolidation so each is proved against the registry itself; how the composite tools answer and when the optional tools register stay there.
semantic_text: The default Kibi MCP tool catalog shall hold 20 tools. The optional Kibi MCP tools shall be kb_sparql_remote and kb_job_status.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 8e3bde4c52b156ea639fb50f8820271c173c3c7e5f9e9efae3c225ac33747a13
semantic_inventory:
  - claim_key: CLAIM-DB92EA3128DE49B0
    claim_text: The default Kibi MCP tool catalog shall hold 20 tools
    role: normative
    status: modeled
    span:
      start: 0
      end: 53
  - claim_key: CLAIM-86C95EB0D9054676
    claim_text: The optional Kibi MCP tools shall be kb_sparql_remote and kb_job_status
    role: normative
    status: modeled
    span:
      start: 55
      end: 126
logic_claims:
  - CLAIM-DB92EA3128DE49B0
  - CLAIM-86C95EB0D9054676
id: REQ-kibi-mcp-tool-catalog-v2
type: req
---
The default Kibi MCP tool catalog shall hold 20 tools. The optional Kibi MCP tools shall be kb_sparql_remote and kb_job_status.

## Why

The owner asked to expose kb_supersede as an MCP tool, raising the default catalog from 19 to 20 tools, and to raise the size ceiling so it fits as tool 20. The tool registry (TOOLS and OPTIONAL_TOOL_NAMES in packages/mcp/src/tools-config.ts) fixes which tools the Kibi MCP server can expose. These claims were split from REQ-kibi-mcp-tool-consolidation so each is proved against the registry itself; how the composite tools answer and when the optional tools register stay there.

## Source

> Owner decision 2026-12-16T16:32:51Z: asked "Expose kb_supersede as an MCP tool, raising the default catalog from 19 to 20?", answered "Add it to MCP (20 tools)". Owner decision 2026-12-16T16:47:21Z: asked "Raise the MCP size ceiling so kb_supersede fits as tool 20?", answered "Raise ceilings by about 7k".
