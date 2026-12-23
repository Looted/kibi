---
title: CI schedules every repository test suite without retry loops and verifies Node 22 and 24 across Linux and Windows
status: open
priority: must
required_evidence: tested
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer approval, 2026-12-21: wire all Prolog .plt suites without retries, add a zero-orphan-test CI check, and add Node 22/24 and Windows CI matrix legs.'
  recorded_at: '2026-12-21T19:02:30.386Z'
semantic_text: CI must schedule every repository unit, end-to-end, and Prolog test suite without retry loops and verify the packed runtime, daemon, MCP server, and host bundles under Node.js 22 and 24 on Linux and Windows.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: afc27fe2a6d50bea3945e1044d2d803771bc37bcd86cbbb0c1b761390cef570d
semantic_inventory:
  - claim_key: CLAIM-0F0D8D49E7F1DC43
    claim_text: CI must schedule every repository unit, end-to-end, and Prolog test suite without retry loops and verify the packed runtime, daemon, MCP server, and host bundles under Node.js 22 and 24 on Linux and Windows
    role: normative
    status: modeled
    span:
      start: 0
      end: 206
logic_claims:
  - CLAIM-0F0D8D49E7F1DC43
id: REQ-ci-zero-orphan-and-node-matrix
type: req
---
CI must schedule every repository unit, end-to-end, and Prolog test suite without retry loops and verify the packed runtime, daemon, MCP server, and host bundles under Node.js 22 and 24 on Linux and Windows.

## Context

Twenty-four of twenty-six Prolog .plt suites and twelve end-to-end suites previously lacked automatic pull-request CI owners, allowing stale schema and runner regressions to accumulate unnoticed while packed Node 22 and Windows execution paths went untested against the persistent engine daemon.

## Source

> Maintainer approval, 2026-12-21: wire all Prolog .plt suites without retries, add a zero-orphan-test CI check, and add Node 22/24 and Windows CI matrix legs.
