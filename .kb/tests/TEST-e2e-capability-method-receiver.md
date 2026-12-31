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
    receipt_id: PR-82501be197f67f419e6d24ac
    test_id: TEST-e2e-capability-method-receiver
    scope: end_to_end
    outcome: passed
    code_snapshot: 1f9f3f1b851e9e39c43f2339d14b0283060e14a838ec7fdfa7ab61db8d52ba2f
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T08:25:15.290Z'
    finished_at: '2026-12-31T08:35:19.092Z'
    artifact_digest: b4f95c919f3f69bc9364332c620da78e60cf15918d042305bb1e0b7ff0d897f4
    contract_hash: 5e40e3cb98d8589edaa204e3435fddc49a40f77299abaab96b53133f6b504858
    binding_hash: 4eb3ef2bf5501c211e2d918c3872dcf8d036bd6e55daf63d7a516326f42e58f0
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