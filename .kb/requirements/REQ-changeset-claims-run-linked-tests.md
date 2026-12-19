---
title: The changeset claims check runs each linked test alone and fails one that fails, matches several tests, or enters no route from its own body
status: open
required_evidence: tested
semantic_text: The changeset claims check must run the linked tests with KIBI_ROUTE_TRACE set, and fail a link whose test fails, does not match exactly one test, or whose own body enters no CLI, MCP or host hook route.
rationale: 'Reading a test''s source cannot tell whether it runs a route: a comment, a local fake or an unrelated process looked like one. Only a run that leaves a trace from the CLI, an MCP tool or a host hook, entered while the linked test''s own body runs, shows the test reached a public route.'
origin:
  kind: agent
  ref: Maintainer decision, 2026-12-19, approving this statement as worded.
  approved_by: maintainer
  recorded_at: '2026-12-19T10:31:41.412Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 72a695e18a398f5192cfd3c8ed2fbc0c3416bee946072e4982865d09e9142ed7
semantic_inventory:
  - claim_key: CLAIM-F80508B2DA5D921B
    claim_text: The changeset claims check must run the linked tests with KIBI_ROUTE_TRACE set, and fail a link whose test fails, does not match exactly one test, or whose own body enters no CLI, MCP or host hook route
    role: normative
    status: modeled
    span:
      start: 0
      end: 202
    subjects:
      - kibi.release.notes
logic_claims:
  - CLAIM-F80508B2DA5D921B
id: REQ-changeset-claims-run-linked-tests
type: req
---
The changeset claims check must run the linked tests with KIBI_ROUTE_TRACE set, and fail a link whose test fails, does not match exactly one test, or whose own body enters no CLI, MCP or host hook route.

## Context

Reading a test's source cannot tell whether it runs a route: a comment, a local fake or an unrelated process looked like one. Only a run that leaves a trace from the CLI, an MCP tool or a host hook, entered while the linked test's own body runs, shows the test reached a public route.
