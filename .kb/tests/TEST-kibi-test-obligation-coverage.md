---
title: Test obligations are covered only by scenarios that exercise them
status: passing
verification_scope: integration
verification_perspective: internal
text_ref: packages/core/tests/test_obligations.plt; packages/cli/tests/prolog/rpc-transport.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-23T02:28:22.876Z'
id: TEST-kibi-test-obligation-coverage
type: test
---
`packages/core/tests/test_obligations.plt` derives obligations from fixture requirements through `requirement_test_obligations/3` and the `derive_obligations` RPC method: MC/DC flips, string classes, arrow members and order pairs are each covered only by a scenario that assumes their values, and obligations no fact can state are unspecified.