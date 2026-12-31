---
title: A .h header is read as C unless its code shows C++ or Objective-C, and is never left ambiguous
status: passing
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-header-language-tests
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-30T20:16:08.152Z'
id: TEST-header-language-by-content
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-31bf1f7b9932c1f9434f6881
    test_id: TEST-header-language-by-content
    scope: unit
    outcome: passed
    code_snapshot: 7dd1b747330362078a1a048f52c49fd31ea289822437a2c84bf50e7130752c0f
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T21:06:22.751Z'
    finished_at: '2026-12-30T21:07:47.916Z'
    artifact_digest: 86565f42269034a5d7352052dfdc041a4a1c420aac4f6ea0586d34ebea4e8e9f
    contract_hash: bf4c169e2428ac519edb0c62e57793b60fbf6003f3987c6ff3f0b7557fc1cc50
    binding_hash: 78c2006805b6acb74de26ecce2c1e4763c5c166b04918b2b5f1c47b6ca7dcb7a
    fingerprint: 1a37ca3fc6a3f2914d121a02927bdf9bf1621db8f214474bcbe98fa1cc8460ee
    fingerprint_components:
      contract: bf4c169e2428ac519edb0c62e57793b60fbf6003f3987c6ff3f0b7557fc1cc50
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
      - symbol_id: SYM-header-language-tests
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
## Context

Classifies plain, C++, Objective-C and Objective-C++ header text with no language named, and checks that no .h header comes back as ambiguous.