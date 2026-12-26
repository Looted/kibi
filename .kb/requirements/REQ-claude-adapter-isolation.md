---
title: kibi-claude is optional, leaves core Kibi alone, and its hooks never call the CLI or deny a tool call
status: open
semantic_text: The kibi-claude package must remain optional. When kibi-claude is installed or enabled, it must not modify core Kibi runtime components. When a kibi-claude hook runs, it must not invoke the Kibi CLI or the Kibi engine. When a kibi-claude hook runs, it must not deny a tool call, except one that opens a pull request or marks one ready while an assumption is open.
semantic_clauses:
  - The kibi-claude package must remain optional.
  - When kibi-claude is installed or enabled, it must not modify core Kibi runtime components.
  - When a kibi-claude hook runs, it must not invoke the Kibi CLI or the Kibi engine.
  - When a kibi-claude hook runs, it must not deny a tool call, except one that opens a pull request or marks one ready while an assumption is open.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: bba907f485baa736cde3d2589b762149317de3e4a06967daba17247a85e86de1
semantic_inventory:
  - claim_key: CLAIM-94B3A133D10BFB98
    claim_text: The kibi-claude package must remain optional
    role: normative
    status: modeled
    span:
      start: 0
      end: 44
  - claim_key: CLAIM-33E4D5BB01AD55FF
    claim_text: When kibi-claude is installed or enabled, it must not modify core Kibi runtime components
    role: condition
    status: modeled
    span:
      start: 46
      end: 135
  - claim_key: CLAIM-7B062DA2D111C910
    claim_text: When a kibi-claude hook runs, it must not invoke the Kibi CLI or the Kibi engine
    role: condition
    status: modeled
    span:
      start: 137
      end: 217
  - claim_key: CLAIM-29B36662177E5189
    claim_text: When a kibi-claude hook runs, it must not deny a tool call, except one that opens a pull request or marks one ready while an assumption is open
    role: condition
    status: modeled
    span:
      start: 219
      end: 362
    subjects:
      - kibi.claude_adapter
logic_claims:
  - CLAIM-94B3A133D10BFB98
  - CLAIM-33E4D5BB01AD55FF
  - CLAIM-7B062DA2D111C910
  - CLAIM-29B36662177E5189
origin:
  kind: agent
  ref: Follows from the statement Piotr approved on "Approve both as worded", 2026-12-25T11:59:17Z (card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?"), recorded as REQ-assumption-on-contested-firm-requirement.
  recorded_at: '2026-12-25T13:39:54.385Z'
priority: must
firmness: default
required_evidence: tested
tags:
  - claude-code
  - plugin
  - hooks
  - progressive-disclosure
id: REQ-claude-adapter-isolation
type: req
---
The kibi-claude package must remain optional. When kibi-claude is installed or enabled, it must not modify core Kibi runtime components. When a kibi-claude hook runs, it must not invoke the Kibi CLI or the Kibi engine. When a kibi-claude hook runs, it must not deny a tool call, except one that opens a pull request or marks one ready while an assumption is open.

## Context

Hooks read the committed manifest directly, so they stay fast and never start the engine or deny a call.

What the kibi-claude package ships (its manifest, skills, MCP configuration and lifecycle hooks) is stated in REQ-claude-plugin-package, where each claim is proved from the package files. This requirement keeps the runtime behaviour of the hooks and the MCP endpoint.

## Source

> Maintainer decision, 2026-11-05, approving the behavior splits of broad requirements in the KB gold-standard review (split batch 4): "ok"

## Why this changed

Piotr approved that every host's hook refuses to open a pull request while an assumption the person has not answered is open.