---
title: The VS Code extension uses a shell only for the kibi.cmd shim with plain identifiers
status: open
priority: must
tags:
  - vscode
  - security
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-24T13:35:58.564Z'
rationale: Symbol and entity ids come from workspace files, so a shell would execute any command written into an id.
semantic_text: The VS Code extension must run the commands it executes itself with an argument list, and through a shell only on Windows for the kibi.cmd shim when every argument is a plain identifier.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 54f5cb4df913639c6af5cb9dcd5fe9a9e57c440da8d58999943ce7b4e8530fc3
semantic_inventory:
  - claim_key: CLAIM-37BB1742DD632174
    claim_text: The VS Code extension must run the commands it executes itself with an argument list, and through a shell only on Windows for the kibi.cmd shim when every argument is a plain identifier
    role: normative
    status: missing
    span:
      start: 0
      end: 185
    subjects:
      - vscode.command_execution
logic_claims:
  - CLAIM-37BB1742DD632174
id: REQ-vscode-commands-without-a-shell
type: req
---
The VS Code extension must run the commands it executes itself with an argument list, and through a shell only on Windows for the kibi.cmd shim when every argument is a plain identifier.

## Context

The Code Lens and hover queries built shell command strings holding a symbol or entity id. The rule comes from fixing that, while keeping npm installs on Windows working, where only the kibi.cmd shim exists.
