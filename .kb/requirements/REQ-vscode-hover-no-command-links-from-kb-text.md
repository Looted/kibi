---
title: A VS Code hover offers no command written into knowledge base text
status: open
priority: must
tags:
  - vscode
  - security
firmness: default
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-24, on the VS Code hover rule: "Approve the rule".'
  approved_by: maintainer
  recorded_at: '2026-12-24T15:24:42.772Z'
required_evidence: tested
semantic_text: The VS Code extension must not let knowledge base text create a command link in a hover.
rationale: Titles and tags come from repository files, so a trusted hover would run a command the repository author chose.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f1c32933984449b56bcf08033c5d2d148b2762efcf5baf12f46507fe22f0789d
semantic_inventory:
  - claim_key: CLAIM-8FC3767A388019DA
    claim_text: The VS Code extension must not let knowledge base text create a command link in a hover
    role: normative
    status: modeled
    span:
      start: 0
      end: 87
    subjects:
      - kibi.vscode.hover
logic_claims:
  - CLAIM-8FC3767A388019DA
id: REQ-vscode-hover-no-command-links-from-kb-text
type: req
approved_by: maintainer
---
The VS Code extension must not let knowledge base text create a command link in a hover.

## Context

Titles and tags come from repository files, so a trusted hover would run a command the repository author chose.
