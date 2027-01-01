---
title: A schema read from a Git tree agrees with the disk read of the real SQL plugin
status: active
sourceFile: packages/cli/tests/schema-objects/tree-plugin.test.ts
verification_scope: integration
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-cli-schema-objects-tree-plugin
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2027-01-01T01:17:08.309Z'
id: TEST-kibi-schema-tree-read
type: test
---
A repository is committed and its tree is read through the real SQL plugin. The objects must be those the disk read of the same files gives: files an entry takes that are not named .sql, links through linked folders and files that do not run are read and refused alike, and a submodule an entry can reach is refused. The other two files check the copy of a tree and the entries, plugins and hashes of a comparison.
