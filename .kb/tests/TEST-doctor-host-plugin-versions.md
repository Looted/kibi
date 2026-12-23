---
title: The Host plugins check reads Codex, Cursor and OpenCode plugin versions and names the hosts it cannot check
status: passing
tags:
  - hooks
origin:
  kind: agent
  recorded_at: '2026-12-17T16:18:15.370Z'
id: TEST-doctor-host-plugin-versions
type: test
priority: must
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-doctor-host-plugin-versions
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-908f010ca06530baad79df87
    test_id: TEST-doctor-host-plugin-versions
    scope: end_to_end
    outcome: passed
    code_snapshot: 43e8a9c0fdbbdc5e67736d4d878997c759b2d8a8b357d0476db241ada69f0c22
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T16:45:13.415Z'
    finished_at: '2026-12-21T16:57:37.558Z'
    artifact_digest: 437c83da1eae6c0d0d75e163fe7d0194f8b6ac70797acbbae9d6efabebdb13d0
    contract_hash: 64c6b044c198f8487a7a028a5fe0c2b2d8c6cb7a0f4150a66ab1e05d2e1c6598
    binding_hash: ea548f06b13298b8811c3e70b46a5a297e6cea29211c851807cf4d90976dfa2c
    fingerprint: 4c2347a78bf1dc789e61e7968571da18ddbbfb8057cbde2428dbcf5452bc8fee
    fingerprint_components:
      contract: 64c6b044c198f8487a7a028a5fe0c2b2d8c6cb7a0f4150a66ab1e05d2e1c6598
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
      - symbol_id: SYM-test-doctor-host-plugin-versions
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Covers the plugin version lookup for Codex, Cursor and OpenCode and the doctor message that names unchecked hosts.
