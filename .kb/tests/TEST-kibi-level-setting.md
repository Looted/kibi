---
title: 'Kibi level setting: where the level is read, its values and default, and who writes it'
status: passing
verification_scope: end_to_end
verification_perspective: internal
tags:
  - levels
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-level-setting
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-25T09:48:04.255Z'
id: TEST-kibi-level-setting
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-97dad556b34542b9a10ec674
    test_id: TEST-kibi-level-setting
    scope: end_to_end
    outcome: passed
    code_snapshot: a06dde05a1880bf59d2c1510dcbd285f86f85bffc5fc6d78ec793beb355cedf7
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-18T18:23:31.646Z'
    finished_at: '2026-12-18T18:31:18.154Z'
    artifact_digest: 435eee4794170446e1a15a87ff97f73c36f8bdef106d5c009653d324b143ec2b
    contract_hash: 739d3185e4e31e090a423d667380c21d0acc819cd31dd7df4cfa4fb392a04568
    binding_hash: b8be9dd8ef630844cd406ea1d7d3f1bd0c84d83d08e88711cb5a20fa5728f141
    fingerprint: 4114682401ddbcd4ffb124aa359ceb94548a13cb44d6dd511f561ac0fb209383
    fingerprint_components:
      contract: 739d3185e4e31e090a423d667380c21d0acc819cd31dd7df4cfa4fb392a04568
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: 4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945
      producer: 3f1ef45ea6f7a150dff44ba43ea098e729d8dcd4e35f67bb455191a7f38609be
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv:
      - node
      - scripts/run-proof-producer.mjs
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-test-kibi-level-setting
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Automated verification lives in `packages/agent-core/tests/kibi-level.test.ts` and `packages/cli/tests/kibi-levels/level-setting.test.ts`. They check that the levels are remember and test with test the default, that kibi.level in the root package.json is read and .kb/setup.json is not read beside it, that .kb/setup.json is read without a root package.json, that a value that is not a level is reported and read as test, and that no MCP tool spec or CLI JSON route writes the level.
