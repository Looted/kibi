---
title: A class-instance capability loaded from a project plugin package reads its own state
status: passing
priority: must
tags:
  - plugins
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-capability-class-instance
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-22T23:33:35.252Z'
id: TEST-e2e-capability-method-receiver
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-cb4d5a84581ef7e9d125f4b4
    test_id: TEST-e2e-capability-method-receiver
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:20:55.814Z'
    finished_at: '2026-12-31T21:48:22.097Z'
    artifact_digest: 29d88580a5e1875bdf4078c9fb24dd4fe53f5fdb1ab17936ce6c61cde01d4b99
    contract_hash: 5e40e3cb98d8589edaa204e3435fddc49a40f77299abaab96b53133f6b504858
    binding_hash: 3f03400203c7f8deb8d7934fa984b1a84f65ed651f726d5b1158a6e32ef02c0a
    fingerprint: 225ab630e46fce29ac18dc84da0d7e3593f2d0edd2cef3d09512f8ef2017e2e9
    fingerprint_components:
      contract: 5e40e3cb98d8589edaa204e3435fddc49a40f77299abaab96b53133f6b504858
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
      - symbol_id: SYM-e2e-capability-class-instance
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
documentation/tests/e2e/capability-class-instance.e2e.ts installs a plugin package into a temporary project, loads it, and calls the validated capability methods without their object.