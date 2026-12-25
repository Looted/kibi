---
title: The OpenClaw plugin must not block a tool call or ask for approval
status: open
firmness: default
origin:
  kind: agent
  ref: 'Maintainer approved the statement as worded on 2026-12-25: "Approved"'
  approved_by: maintainer
  recorded_at: '2026-12-25T01:44:05.673Z'
rationale: During work Kibi only warns the agent; the commit gate is what blocks.
semantic_text: The OpenClaw plugin must not block a tool call or ask for approval.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 53af2da3d9a8224b197f84a831904c922d42c23ea7f66adcefdb7c50ebe0364b
semantic_inventory:
  - claim_key: CLAIM-DAB7A2653D5AB26A
    claim_text: The OpenClaw plugin must not block a tool call or ask for approval
    role: normative
    status: modeled
    span:
      start: 0
      end: 66
    subjects:
      - kibi.openclaw.tool_guard
logic_claims:
  - CLAIM-DAB7A2653D5AB26A
id: REQ-openclaw-plugin-not-block-tool-call
type: req
required_evidence: tested
---
The OpenClaw plugin must not block a tool call or ask for approval.

## Context

During work Kibi only warns the agent; the commit gate is what blocks.
