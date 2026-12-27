---
title: kibi-codex hooks must never deny a tool call, except that the PreToolUse hook denies the first…
status: open
firmness: firm
priority: must
origin:
  kind: human
  ref: 'Maintainer''s answer on 2026-12-17 to the question "Let Kibi''s Codex hook actually hold an edit to firm code?": chose "Yes, deny the edit before it applies" (Supersede firm REQ-codex-hook-limits so Codex''s PreToolUse can deny a firm-code edit once with a reason, like the hold on other hosts).'
  recorded_at: '2026-12-17T22:49:36.169Z'
tags:
  - kibi
  - codex
  - plugin
  - mcp
rationale: The maintainer decided that Codex's PreToolUse hook should deny the first edit of firm code before it applies, because Codex shows hook context only after the edit has already been made. Hooks only advise, and their session state lives outside the knowledge base. kibi-codex integrates Kibi with Codex through a plugin manifest, bundled skills, advisory hooks and an MCP launcher. What the package publishes is stated in REQ-codex-plugin-package, where each claim is proved from the package files. This requirement keeps the adapter's runtime behaviour.
semantic_text: 'kibi-codex hooks must never deny a tool call, except that the PreToolUse hook denies the first edit of code that implements a current firm requirement, once per requirement per session, with a reason that names the rule: otherwise they add reminders and warnings, and at Stop they ask the agent to continue. kibi-codex hooks must not write to the .kb directory.'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 9d64d7349740dbef305f49e37ca6d5fe87f4496ad7cf660de241e87d76017b50
semantic_inventory:
  - claim_key: CLAIM-4C955200791BBAC3
    claim_text: 'kibi-codex hooks must never deny a tool call, except that the PreToolUse hook denies the first edit of code that implements a current firm requirement, once per requirement per session, with a reason that names the rule: otherwise they add reminders and warnings, and at Stop they ask the agent to continue'
    role: exception
    status: modeled
    span:
      start: 0
      end: 306
    subjects:
      - kibi.codex.kibi_plugin
  - claim_key: CLAIM-7A8F343AFD3A94F0
    claim_text: kibi-codex hooks must not write to the .kb directory
    role: normative
    status: modeled
    span:
      start: 308
      end: 360
logic_claims:
  - CLAIM-4C955200791BBAC3
  - CLAIM-7A8F343AFD3A94F0
id: REQ-codex-hook-limits-v2
type: req
semantic_clauses:
  - 'kibi-codex hooks must never deny a tool call, except that the PreToolUse hook denies the first edit of code that implements a current firm requirement, once per requirement per session, with a reason that names the rule: otherwise they add reminders and warnings, and at Stop they ask the agent to continue.'
  - kibi-codex hooks must not write to the .kb directory.
---
kibi-codex hooks must never deny a tool call, except that the PreToolUse hook denies the first edit of code that implements a current firm requirement, once per requirement per session, with a reason that names the rule: otherwise they add reminders and warnings, and at Stop they ask the agent to continue. kibi-codex hooks must not write to the .kb directory.

## Why this changed

The maintainer decided that Codex's PreToolUse hook should deny the first edit of firm code before it applies, because Codex shows hook context only after the edit has already been made. Hooks only advise, and their session state lives outside the knowledge base. kibi-codex integrates Kibi with Codex through a plugin manifest, bundled skills, advisory hooks and an MCP launcher. What the package publishes is stated in REQ-codex-plugin-package, where each claim is proved from the package files. This requirement keeps the adapter's runtime behaviour.

## Context

The maintainer decided that Codex's PreToolUse hook should deny the first edit of firm code before it applies, because Codex shows hook context only after the edit has already been made. Hooks only advise, and their session state lives outside the knowledge base. kibi-codex integrates Kibi with Codex through a plugin manifest, bundled skills, advisory hooks and an MCP launcher. What the package publishes is stated in REQ-codex-plugin-package, where each claim is proved from the package files. This requirement keeps the adapter's runtime behaviour.

## Source

> Maintainer's answer on 2026-12-17 to the question "Let Kibi's Codex hook actually hold an edit to firm code?": chose "Yes, deny the edit before it applies" (Supersede firm REQ-codex-hook-limits so Codex's PreToolUse can deny a firm-code edit once with a reason, like the hold on other hosts).
