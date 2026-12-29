---
title: Staged check refuses a drifted symbols manifest and Kibi writers keep it canonical
status: active
origin:
  kind: agent
  recorded_at: '2026-12-29T04:59:19.923Z'
id: TEST-kibi-staged-manifest-layout
type: test
priority: should
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-staged-manifest-layout
      target: default
  success_policy: all_required_first_attempt
---
Spawns kibi check --staged on a staged .kb/symbols.yaml out of the canonical layout and asserts exit 1 with symbols-manifest-layout; runs kibi upsert and kibi merge-driver and asserts the manifest they write passes the generated-manifest check.

Files: packages/cli/tests/commands/check-staged-gate-cli.test.ts, packages/cli/tests/commands/symbols-manifest-writers.test.ts.