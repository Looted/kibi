---
title: Zero repository test files lack an automatic pull-request CI owner
status: active
fact_kind: property_value
subject_key: kibi.ci.suite_wiring
property_key: orphaned_repository_test_suites
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-0F0D8D49E7F1DC43
claim_text: CI must schedule every repository unit, end-to-end, and Prolog test suite without retry loops and verify the packed runtime, daemon, MCP server, and host bundles under Node.js 22 and 24 on Linux and Windows.
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer approval, 2026-12-21: wire all Prolog .plt suites without retries, add a zero-orphan-test CI check, and add Node 22/24 and Windows CI matrix legs.'
  recorded_at: '2026-12-21T18:59:38.094Z'
id: FACT-PROP-ci-suite-wiring-zero-orphans
type: fact
---
Every unit, end-to-end, and Prolog test file in the repository has at least one automatic pull-request or push CI owner.