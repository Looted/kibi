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
  ref: 'Maintainer decision, 2026-12-24, on the new VS Code rule for running commands: "Approve the rule".'
  approved_by: maintainer
  recorded_at: '2026-12-24T14:37:10.608Z'
approved_by: maintainer
required_evidence: tested
semantic_text: The VS Code extension must run its own commands with an argument list, using a shell only for the Windows kibi.cmd shim when every argument is a plain identifier.
rationale: Symbol and entity ids come from workspace files, so a shell would execute any command written into an id.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: b57172a23842eb015fc766b0e4b75165ce17f10b72f4612bd00e29fa42ae2e8a
semantic_inventory:
  - claim_key: CLAIM-DD94D00B845E04E6
    claim_text: The VS Code extension must run its own commands with an argument list, using a shell only for the Windows kibi.cmd shim when every argument is a plain identifier
    role: normative
    status: modeled
    span:
      start: 0
      end: 161
    subjects:
      - kibi.vscode.command_execution
logic_claims:
  - CLAIM-DD94D00B845E04E6
id: REQ-vscode-commands-without-a-shell
type: req
---
The VS Code extension must run its own commands with an argument list, using a shell only for the Windows kibi.cmd shim when every argument is a plain identifier.

## Context

Symbol and entity ids come from workspace files, so a shell would execute any command written into an id.

## Source

> Maintainer decision, 2026-12-24, on the new VS Code rule for running commands: "Approve the rule".
