---
title: The OpenClaw plugin must add the Kibi project of the session's last tool call that named one as workspaceRoot to a Kibi MCP call that carries none
status: open
firmness: default
origin:
  kind: agent
  ref: 'Maintainer approved the statement as worded on 2026-12-25: "Approved"'
  approved_by: maintainer
  recorded_at: '2026-12-25T01:43:10.312Z'
rationale: One OpenClaw Gateway serves an agent that works across many repositories and one Kibi MCP server, so a call has to say which project it is about.
semantic_text: The OpenClaw plugin must add the Kibi project of the session's last tool call that named one as workspaceRoot to a Kibi MCP call that carries none.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 6b845b475358ce14fd4f49d257523bdf430fec5c822af71bf82377fb9a45ee4d
semantic_inventory:
  - claim_key: CLAIM-E120000343772CFA
    claim_text: The OpenClaw plugin must add the Kibi project of the session's last tool call that named one as workspaceRoot to a Kibi MCP call that carries none
    role: normative
    status: modeled
    span:
      start: 0
      end: 146
    subjects:
      - kibi.openclaw.project_routing
logic_claims:
  - CLAIM-E120000343772CFA
id: REQ-openclaw-plugin-add-kibi-project-session
type: req
required_evidence: tested
---
The OpenClaw plugin must add the Kibi project of the session's last tool call that named one as workspaceRoot to a Kibi MCP call that carries none.

## Context

One OpenClaw Gateway serves an agent that works across many repositories and one Kibi MCP server, so a call has to say which project it is about.
