---
title: 'Consumer test: schema object links through the real CLI'
status: active
sourceFile: packages/cli/tests/consumer/sql-schema-object-links.test.ts
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-cli-consumer-sql-schema-object-links
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-31T10:09:01.999Z'
id: TEST-kibi-schema-object-link
type: test
---
Given migrations that create a policy, when the agent links a requirement to that policy by name, then the link is recorded on the migration that last changed it, and a misspelled name is refused with the nearest names.
