---
title: kibi-claude says pre-tool context again after a call that the host did not name
status: open
priority: must
required_evidence: tested
semantic_text: When a tool call's hook payload carries no tool_use_id, the kibi-claude hooks must repeat the context of the call's PreToolUse hook in its PostToolUse output. In a session with such a tool call, the kibi-claude Stop hook must give its reminder as a block decision. When the tool calls of a session carry a tool_use_id, the kibi-claude hooks must not give a block decision at stop and must not repeat PreToolUse context.
rationale: Factory Droid runs the plugin but does not give the model the context a PreToolUse or Stop hook returns, so requirement snippets and the stop reminder never arrived. Claude Code names every tool call, which keeps its behaviour unchanged without reading any host's environment.
origin:
  kind: agent
  ref: Maintainer go-ahead of 2026-12-25 to test and support Factory Droid and Kilo Code. Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".
  approved_by: maintainer
  recorded_at: '2026-12-25T04:45:26.864Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: c38e989e5140cfefe793830cbaff40e7abca8c1a1e2d0fd12f3cef87dcc0db46
semantic_inventory:
  - claim_key: CLAIM-F474629EAB9C71F3
    claim_text: When a tool call's hook payload carries no tool_use_id, the kibi-claude hooks must repeat the context of the call's PreToolUse hook in its PostToolUse output
    role: condition
    status: modeled
    span:
      start: 0
      end: 157
    subjects:
      - kibi.claude_compatible_host
  - claim_key: CLAIM-D6736DFE807250A8
    claim_text: In a session with such a tool call, the kibi-claude Stop hook must give its reminder as a block decision
    role: normative
    status: modeled
    span:
      start: 159
      end: 263
    subjects:
      - kibi.claude_compatible_host
  - claim_key: CLAIM-3A5EC783101D51AC
    claim_text: When the tool calls of a session carry a tool_use_id, the kibi-claude hooks must not give a block decision at stop and must not repeat PreToolUse context
    role: condition
    status: modeled
    span:
      start: 265
      end: 418
    subjects:
      - kibi.claude_compatible_host
logic_claims:
  - CLAIM-F474629EAB9C71F3
  - CLAIM-D6736DFE807250A8
  - CLAIM-3A5EC783101D51AC
id: REQ-claude-unnamed-tool-call-context
type: req
approved_by: maintainer
---
When a tool call's hook payload carries no tool_use_id, the kibi-claude hooks must repeat the context of the call's PreToolUse hook in its PostToolUse output. In a session with such a tool call, the kibi-claude Stop hook must give its reminder as a block decision. When the tool calls of a session carry a tool_use_id, the kibi-claude hooks must not give a block decision at stop and must not repeat PreToolUse context.

## Context

Factory Droid runs the plugin but does not give the model the context a PreToolUse or Stop hook returns, so requirement snippets and the stop reminder never arrived. Claude Code names every tool call, which keeps its behaviour unchanged without reading any host's environment.

## Source

> Maintainer go-ahead of 2026-12-25 to test and support Factory Droid and Kilo Code. Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".
