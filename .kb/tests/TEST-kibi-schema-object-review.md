---
title: A review of a linked schema object reads it from Git trees, through the real CLI
status: active
sourceFile: packages/cli/tests/consumer/sql-schema-object-review.test.ts
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-cli-consumer-sql-schema-object-review
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2027-01-01T03:55:50.540Z'
id: TEST-kibi-schema-object-review
type: test
---
Given a firm requirement linked to a function that a migration makes, when the object is reviewed through the CLI with the real SQL plugin, then a staged review reads the staged tree and HEAD and not the disk, migrations that do not run or lie behind a link out of the repository are refused, a change that swaps the schema plugin is read with the base's plugins, and a change in the definition of either of two entries that share a migration changes the hash.