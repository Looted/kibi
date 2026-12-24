---
title: An MCP refusal says how to resend
status: retired
priority: should
origin:
  kind: agent
  recorded_at: '2026-12-24T08:53:40.256Z'
firmness: default
rationale: Hosts show a refusal's text and not its structured content, so a retry that only had to be sent was never seen.
semantic_text: A refusal over MCP must state in its text how to send the retry when sending the retry is all the caller has to do.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: de50c05571ea1c4bffe44bd71334d7a6aa826b08cdc9df1352a55a39a84ca5ba
semantic_inventory:
  - claim_key: CLAIM-AF553737C2F20CD4
    claim_text: A refusal over MCP must state in its text how to send the retry when sending the retry is all the caller has to do
    role: normative
    status: modeled
    span:
      start: 0
      end: 114
    subjects:
      - kibi.mcp_refusal_text
logic_claims:
  - CLAIM-AF553737C2F20CD4
id: REQ-mcp-refusal-text-carries-retry
type: req
required_evidence: tested
retired_reason: 'The resend line it required was removed before release: it appeared on very few refusals, following it did not succeed, and it could turn a preview into a write.'
---
A refusal over MCP must state in its text how to send the retry when sending the retry is all the caller has to do.

## Context

Hosts show a refusal's text and not its structured content, so a retry that only had to be sent was never seen.
