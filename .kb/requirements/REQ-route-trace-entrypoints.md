---
title: With KIBI_ROUTE_TRACE set the CLI, MCP tools and every host hook record the route they entered
status: open
required_evidence: tested
semantic_text: With KIBI_ROUTE_TRACE set to a directory, the CLI binary, an MCP tool call, a host hook runner and the OpenCode plugin's hooks must append a line naming their route to a file there, and with it unset must write nothing.
rationale: 'The claims check needs a fact a test cannot fake: which public entrypoint a run entered. The entrypoints themselves are the only place to record it, and tracing must cost nothing when it is off.'
origin:
  kind: agent
  ref: Maintainer decision, 2026-12-19, approving this statement as worded.
  approved_by: maintainer
  recorded_at: '2026-12-19T10:31:52.079Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 85fd91520f6278b0ece7cee70328fda93decf0b403994f96b80c4e7a4b757a38
semantic_inventory:
  - claim_key: CLAIM-0F363B2FE39888F8
    claim_text: With KIBI_ROUTE_TRACE set to a directory, the CLI binary, an MCP tool call, a host hook runner and the OpenCode plugin's hooks must append a line naming their route to a file there, and with it unset must write nothing
    role: normative
    status: modeled
    span:
      start: 0
      end: 218
    subjects:
      - kibi.route.trace
logic_claims:
  - CLAIM-0F363B2FE39888F8
id: REQ-route-trace-entrypoints
type: req
---
With KIBI_ROUTE_TRACE set to a directory, the CLI binary, an MCP tool call, a host hook runner and the OpenCode plugin's hooks must append a line naming their route to a file there, and with it unset must write nothing.

## Context

The claims check needs a fact a test cannot fake: which public entrypoint a run entered. The entrypoints themselves are the only place to record it, and tracing must cost nothing when it is off.
