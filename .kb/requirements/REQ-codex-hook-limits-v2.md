---
title: "kibi-codex hooks must never deny a tool call, except that the PreToolUse hook denies the first edit of code that implements a current firm requirement, once per requirement per session, with a reason that names the rule, and denies a call that opens a pull request or marks one ready while an assumption is open: otherwise they add reminders and warnings, and at Stop they ask the agent to continue. kibi-codex hooks must not write to the .kb directory"
status: open
firmness: firm
priority: must
origin:
  kind: human
  approved_by: Piotr
  ref: 'Piotr approved on "Approve both as worded", 2026-12-25T11:59:17Z (card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?"): "every host''s hook that sees a command or tool call that opens a pull request or marks one ready for review must refuse it". The Codex exception added here applies those words to this rule; this exact sentence was not shown to him separately.'
  recorded_at: '2026-12-25T13:38:49.483Z'
tags:
  - kibi
  - codex
  - plugin
  - mcp
rationale: The maintainer decided that Codex's PreToolUse hook should deny the first edit of firm code before it applies, because Codex shows hook context only after the edit has already been made. Hooks only advise, and their session state lives outside the knowledge base. kibi-codex integrates Kibi with Codex through a plugin manifest, bundled skills, advisory hooks and an MCP launcher. What the package publishes is stated in REQ-codex-plugin-package, where each claim is proved from the package files. This requirement keeps the adapter's runtime behaviour.
semantic_text: 'kibi-codex hooks must never deny a tool call, except that the PreToolUse hook denies the first edit of code that implements a current firm requirement, once per requirement per session, with a reason that names the rule, and denies a call that opens a pull request or marks one ready while an assumption is open: otherwise they add reminders and warnings, and at Stop they ask the agent to continue. kibi-codex hooks must not write to the .kb directory.'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 402020816d4ec1dac5d32a775e357e52c4ec2607b5cd3a612e29adf403fcd481
semantic_inventory:
  - claim_key: CLAIM-CCA00094E74489BA
    claim_text: 'kibi-codex hooks must never deny a tool call, except that the PreToolUse hook denies the first edit of code that implements a current firm requirement, once per requirement per session, with a reason that names the rule, and denies a call that opens a pull request or marks one ready while an assumption is open: otherwise they add reminders and warnings, and at Stop they ask the agent to continue'
    role: exception
    status: modeled
    span:
      start: 0
      end: 398
    subjects:
      - kibi.codex.kibi_plugin
  - claim_key: CLAIM-7A8F343AFD3A94F0
    claim_text: kibi-codex hooks must not write to the .kb directory
    role: normative
    status: modeled
    span:
      start: 400
      end: 452
logic_claims:
  - CLAIM-CCA00094E74489BA
  - CLAIM-7A8F343AFD3A94F0
id: REQ-codex-hook-limits-v2
type: req
semantic_clauses:
  - 'kibi-codex hooks must never deny a tool call, except that the PreToolUse hook denies the first edit of code that implements a current firm requirement, once per requirement per session, with a reason that names the rule, and denies a call that opens a pull request or marks one ready while an assumption is open: otherwise they add reminders and warnings, and at Stop they ask the agent to continue.'
  - kibi-codex hooks must not write to the .kb directory.
---
kibi-codex hooks must never deny a tool call, except that the PreToolUse hook denies the first edit of code that implements a current firm requirement, once per requirement per session, with a reason that names the rule, and denies a call that opens a pull request or marks one ready while an assumption is open: otherwise they add reminders and warnings, and at Stop they ask the agent to continue. kibi-codex hooks must not write to the .kb directory.

## Context

The maintainer decided that Codex's PreToolUse hook should deny the first edit of firm code before it applies, because Codex shows hook context only after the edit has already been made. Hooks only advise, and their session state lives outside the knowledge base. kibi-codex integrates Kibi with Codex through a plugin manifest, bundled skills, advisory hooks and an MCP launcher. What the package publishes is stated in REQ-codex-plugin-package, where each claim is proved from the package files. This requirement keeps the adapter's runtime behaviour.

## Source

> Maintainer's answer on 2026-12-17 to the question "Let Kibi's Codex hook actually hold an edit to firm code?": chose "Yes, deny the edit before it applies" (Supersede firm REQ-codex-hook-limits so Codex's PreToolUse can deny a firm-code edit once with a reason, like the hold on other hosts).

## Why this changed

Piotr approved that every host's hook refuses to open a pull request while an assumption the person has not answered is open.