---
title: kibi-claude says pre-tool context again after a call that the host did not name
status: open
priority: must
required_evidence: tested
semantic_text: When a tool call's hook payload carries no tool_use_id, the kibi-claude hooks must repeat the context of the call's PreToolUse hook in its PostToolUse output. In a session with such a tool call, the kibi-claude Stop hook must give its reminder as a block decision. When every tool call carries a tool_use_id, the kibi-claude hooks must not give a block decision at stop and must not repeat PreToolUse context.
rationale: Factory Droid runs the plugin but does not give the model the context a PreToolUse or Stop hook returns, so requirement snippets and the stop reminder never arrived. Claude Code names every tool call, which keeps its behaviour unchanged without reading any host's environment.
origin:
  kind: agent
  ref: Maintainer go-ahead of 2026-12-25 to test and support Factory Droid and Kilo Code.
  recorded_at: '2026-12-25T01:41:38.672Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: d2cfa3fceadbf04bee662c6f276c706b5b92399fa27ca06379557dfd5bd36819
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
  - claim_key: CLAIM-6AB98FC908B1B293
    claim_text: When every tool call carries a tool_use_id, the kibi-claude hooks must not give a block decision at stop and must not repeat PreToolUse context
    role: condition
    status: modeled
    span:
      start: 265
      end: 408
    subjects:
      - kibi.claude_compatible_host
logic_claims:
  - CLAIM-F474629EAB9C71F3
  - CLAIM-D6736DFE807250A8
  - CLAIM-6AB98FC908B1B293
id: REQ-claude-unnamed-tool-call-context
type: req
---
When a tool call's hook payload carries no tool_use_id, the kibi-claude hooks must repeat the context of the call's PreToolUse hook in its PostToolUse output. In a session with such a tool call, the kibi-claude Stop hook must give its reminder as a block decision. When every tool call carries a tool_use_id, the kibi-claude hooks must not give a block decision at stop and must not repeat PreToolUse context.

## Context

Factory Droid runs the plugin but does not give the model the context a PreToolUse or Stop hook returns, so requirement snippets and the stop reminder never arrived. Claude Code names every tool call, which keeps its behaviour unchanged without reading any host's environment.

## Source

> Maintainer go-ahead of 2026-12-25 to test and support Factory Droid and Kilo Code.
