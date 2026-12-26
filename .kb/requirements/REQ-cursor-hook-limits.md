---
title: kibi-cursor hooks only remind and warn, and never write to .kb
status: open
semantic_text: kibi-cursor hooks must only emit reminders and warnings, except that they refuse a call that opens a pull request or marks one ready while an assumption is open. kibi-cursor hooks must not write to the .kb directory.
semantic_clauses:
  - kibi-cursor hooks must only emit reminders and warnings, except that they refuse a call that opens a pull request or marks one ready while an assumption is open.
  - kibi-cursor hooks must not write to the .kb directory.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 824528dda7eecc26085a414080fec139981b34443d6e03e40402d0663ca6cfa9
semantic_inventory:
  - claim_key: CLAIM-C003663EF589ABC2
    claim_text: kibi-cursor hooks must only emit reminders and warnings, except that they refuse a call that opens a pull request or marks one ready while an assumption is open
    role: exception
    status: modeled
    span:
      start: 0
      end: 160
    subjects:
      - cursor.kibi_plugin
  - claim_key: CLAIM-E5CB2AA3485D7A30
    claim_text: kibi-cursor hooks must not write to the .kb directory
    role: normative
    status: modeled
    span:
      start: 162
      end: 215
logic_claims:
  - CLAIM-C003663EF589ABC2
  - CLAIM-E5CB2AA3485D7A30
origin:
  kind: agent
  ref: Follows from the statement Piotr approved on "Approve both as worded", 2026-12-25T11:59:17Z (card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?"), recorded as REQ-assumption-on-contested-firm-requirement.
  recorded_at: '2026-12-25T13:40:29.806Z'
priority: must
firmness: default
required_evidence: tested
tags:
  - kibi
  - cursor
  - plugin
  - mcp
owner: cursor-team
id: REQ-cursor-hook-limits
type: req
---
kibi-cursor hooks must only emit reminders and warnings, except that they refuse a call that opens a pull request or marks one ready while an assumption is open. kibi-cursor hooks must not write to the .kb directory.

## Context

Hooks only advise, and their session state lives outside the knowledge base.

kibi-cursor integrates Kibi with Cursor through a plugin manifest, rules, skills, commands, advisory hooks and an MCP launcher. What the package publishes is stated in REQ-cursor-plugin-package, where each claim is proved from the package files. This requirement keeps the adapter's runtime behaviour.

## Source

> Maintainer decision, 2026-11-05, approving the behavior splits of broad requirements in the KB gold-standard review (split batch 4): "ok"

## Why this changed

Piotr approved that every host's hook refuses to open a pull request while an assumption the person has not answered is open.