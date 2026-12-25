---
title: The portable Agent Plugin starts the project's installed MCP server
status: open
priority: must
firmness: firm
required_evidence: tested
approved_by: maintainer
origin:
  kind: human
  ref: Maintainer decision, 2026-12-25 09:31 UTC, choosing "Approve as worded" on the question "Approve a new firm requirement for the portable plugin's MCP launcher?".
  approved_by: maintainer
  recorded_at: '2026-12-25T09:31:00.000Z'
rationale: Copilot CLI starts plugin MCP servers in the plugin's install folder, where `npx --no-install kibi-mcp` found no package and the model got no kb_* tools.
semantic_text: When a client starts the portable Agent Plugin's MCP server in the plugin's own folder for a Kibi workspace with @getkibi/mcp installed, the plugin must start that installed server without downloading a package.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 4437f41db86e91c4b118cf5462ff28666d528c0d2b48c066e5258a49261a597e
semantic_inventory:
  - claim_key: CLAIM-CDBE158A4A1D40C5
    claim_text: When a client starts the portable Agent Plugin's MCP server in the plugin's own folder for a Kibi workspace with @getkibi/mcp installed, the plugin must start that installed server without downloading a package
    role: condition
    status: modeled
    span:
      start: 0
      end: 210
    subjects:
      - cursor.kibi_plugin.agent_plugin
logic_claims:
  - CLAIM-CDBE158A4A1D40C5
id: REQ-agent-plugin-mcp-project-server
type: req
---
When a client starts the portable Agent Plugin's MCP server in the plugin's own folder for a Kibi workspace with @getkibi/mcp installed, the plugin must start that installed server without downloading a package.

## Context

Copilot CLI starts plugin MCP servers in the plugin's install folder, where `npx --no-install kibi-mcp` found no package and the model got no kb_* tools.

## Source

> Maintainer decision, 2026-12-25 09:31 UTC, choosing "Approve as worded" on the question "Approve a new firm requirement for the portable plugin's MCP launcher?".
