---
title: A develop push reuses the merged train's proof only for the train's files
status: passing
priority: should
tags:
  - ci
  - proof
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-ci-proof-reuse-train-merge
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-17T11:50:13.649Z'
id: TEST-ci-proof-reuse-train-merge
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-197e03b974662e5726564c6c
    test_id: TEST-ci-proof-reuse-train-merge
    scope: end_to_end
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:08:00.753Z'
    finished_at: '2026-12-30T23:03:26.112Z'
    artifact_digest: ef24549fe00f1899dc82cf57f6b971af39e990a87b66fec4ef718d0a69d94190
    contract_hash: 3aa3d7f2b18df7067fdd59cb2ae907931e7296096129560d39161e7aafaab86a
    binding_hash: 2cffb6be241cad39a7200524bae2edbba633576df56d70d43cf30a2be3fc2deb
    fingerprint: 4ce0ce915e17aed7f68ce75b29917dfce5b10ad4df28a886caef76e563567db0
    fingerprint_components:
      contract: 3aa3d7f2b18df7067fdd59cb2ae907931e7296096129560d39161e7aafaab86a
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
      - symbol_id: SYM-test-ci-proof-reuse-train-merge
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs ci-proof-reuse.ts against real git repositories and a fake gh: a merge train pull request run attests its head and base, a develop push that merges the train reuses its proof and records which run it came from, and the push runs the full proof when the commit is not a train merge, no unique successful train run exists, the run's provenance or attestation does not match, or the snapshots differ.