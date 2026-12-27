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
      - kibi.cursor.kibi_plugin.agent_plugin
logic_claims:
  - CLAIM-CDBE158A4A1D40C5
id: REQ-agent-plugin-mcp-project-server
type: req
---
When a client starts the portable Agent Plugin's MCP server in the plugin's own folder for a Kibi workspace with @getkibi/mcp installed, the plugin must start that installed server without downloading a package.

## Context

Copilot CLI starts plugin MCP servers in the plugin's install folder, where `npx --no-install kibi-mcp` found no package and the model got no kb_* tools.

The bundled launcher finds the workspace in this order:

1. `KIBI_WORKSPACE`, `KIBI_PROJECT_ROOT` or `KIBI_ROOT`, when set, names it.
2. A working directory outside the plugin's folder is the client's own and is used as it is, whether or not it is a Kibi workspace. Variables a host left in the environment do not outrank it.
3. Only a server started inside the plugin's folder reads the folders hosts name (`CLAUDE_PROJECT_DIR`, `COPILOT_SESSION_CWD`, `ANTIGRAVITY_WORKSPACE`, `PLUGIN_WORKSPACE`, `WORKSPACE_FOLDER_PATHS`), or the shell's `PWD` when none is named. Each variable stands for the project of the first Kibi folder in its list, else of its first folder. It takes a project only when every such variable names the same one and it is a Kibi workspace; a host naming a project without Kibi is not overruled by another.
4. Otherwise, inside the plugin's folder, or from a working directory without a Kibi workspace, the launcher asks the client for its MCP roots; a client without them gets a server that runs each call in the workspace its `workspaceRoot` names. From the plugin's folder it never looks for a Kibi project around that folder.

It never guesses between two projects, so reads and writes do not reach another project's knowledge base.

## Source

> Maintainer decision, 2026-12-25 09:31 UTC, choosing "Approve as worded" on the question "Approve a new firm requirement for the portable plugin's MCP launcher?".
