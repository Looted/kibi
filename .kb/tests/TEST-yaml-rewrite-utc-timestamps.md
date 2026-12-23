---
title: A coordinate refresh writes YAML timestamps back in UTC with a Z
status: passing
verification_scope: end_to_end
text_ref: packages/cli/tests/consumer/yaml-rewrite.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-22T21:09:52.544Z'
id: TEST-yaml-rewrite-utc-timestamps
type: test
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-yaml-rewrite-utc-timestamps
      target: default
  success_policy: all_required_first_attempt
---
Runs kibi sync --refresh-symbol-coordinates on a manifest with unquoted UTC and offset timestamps and reads the rewritten file.
