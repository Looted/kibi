---
title: The changeset claims check runs each linked test alone and fails one that fails or enters no route
status: open
required_evidence: tested
semantic_text: The changeset claims check must run the linked tests with KIBI_ROUTE_TRACE set, and fail a link whose test fails, matches no test, or enters no CLI, MCP or host hook route.
rationale: 'Reading a test''s source cannot tell whether it runs a route: a comment, a local fake or an unrelated process looked like one. Only a run that leaves a trace from the CLI, an MCP tool or a host hook shows the test reached a public route.'
origin:
  kind: agent
  recorded_at: '2026-12-19T03:09:51.262Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 2eb7bdae596c57f09356557774eb3766570f4a25b2ad66c00babb6645f745015
semantic_inventory:
  - claim_key: CLAIM-0C4D2A3196E3E809
    claim_text: The changeset claims check must run the linked tests with KIBI_ROUTE_TRACE set, and fail a link whose test fails, matches no test, or enters no CLI, MCP or host hook route
    role: normative
    status: modeled
    span:
      start: 0
      end: 171
    subjects:
      - kibi.release.notes
logic_claims:
  - CLAIM-0C4D2A3196E3E809
id: REQ-changeset-claims-run-linked-tests
type: req
---
The changeset claims check must run the linked tests with KIBI_ROUTE_TRACE set, and fail a link whose test fails, matches no test, or enters no CLI, MCP or host hook route.

## Context

Reading a test's source cannot tell whether it runs a route: a comment, a local fake or an unrelated process looked like one. Only a run that leaves a trace from the CLI, an MCP tool or a host hook shows the test reached a public route.
