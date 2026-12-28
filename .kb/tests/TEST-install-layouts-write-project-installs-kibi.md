---
title: The install layouts write an installable project per manager and layout
status: active
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-install-layouts-write-project-installs-kibi
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-18T16:17:39.485Z'
id: TEST-install-layouts-write-project-installs-kibi
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-8dc91bed29597a7e7ba29897
    test_id: TEST-install-layouts-write-project-installs-kibi
    scope: end_to_end
    outcome: passed
    code_snapshot: 24e867c476f8e5e74424820e14aadb416a530e404c214aa1fc4575126c37a357
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-28T04:47:34.393Z'
    finished_at: '2026-12-28T05:02:38.191Z'
    artifact_digest: dcfaed03a296c679bc940fa2d008e6525f2b75c6b58a6adb1712c9f0775f9c30
    contract_hash: ae7ce4e6dba2de83e8958c26aef3b225845f4cca13ad2ff72288e4fc430d64a8
    binding_hash: 267da12921acb52631cf23025fa8b8a64aea3bda02f87ba3613d54193d43783e
    fingerprint: 0bf171baaf445cbd94f27a4dd70ffac62e25be4aa8dfdbb65a29bb2a4691d7c4
    fingerprint_components:
      contract: ae7ce4e6dba2de83e8958c26aef3b225845f4cca13ad2ff72288e4fc430d64a8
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
      - symbol_id: SYM-test-install-layouts-write-project-installs-kibi
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the install-layouts tests: manifests per manager and layout, the install command and folder, the binary lookup, and an install through a stand-in package manager.
