---
title: Linked changeset tests run and enter a route
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-19T03:06:53.695Z'
id: SCEN-changeset-claims-run-linked-tests
type: scenario
---
Given a pending changeset whose claim links tests that each pass when run alone, match exactly one test, and whose own body starts the CLI binary, an MCP tool call or a host hook, when the claims check runs, the links are accepted. The pre-commit hook runs the links of the changesets the commit touches; CI runs every link. A packed end-to-end link runs on Node alone, by its anchored title.

scripts/tests/check-changeset-claims.test.ts runs the real runner on a test that spawns the CLI and on seven tests that only look like route tests.