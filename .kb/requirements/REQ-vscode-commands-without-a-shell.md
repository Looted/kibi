---
title: The VS Code extension runs its commands without a shell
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
semantic_text: The VS Code extension must run the commands it executes itself with an argument list and without a shell.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 6df90ccc85c6e883b1cef92fbc72df7595eb71096322c8044ca7eeeb8de726e5
semantic_inventory:
  - claim_key: CLAIM-8FFCFC662E0D3DB6
    claim_text: The VS Code extension must run the commands it executes itself with an argument list and without a shell
    role: normative
    status: missing
    span:
      start: 0
      end: 104
    subjects:
      - vscode.command_execution
logic_claims:
  - CLAIM-8FFCFC662E0D3DB6
id: REQ-vscode-commands-without-a-shell
type: req
---
The VS Code extension must run the commands it executes itself with an argument list and without a shell.

## Context

Symbol and entity ids come from workspace files, so a shell would execute any command written into an id.
