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
    receipt_id: PR-b90521d2fcb0185618d373b4
    test_id: TEST-doctor-host-plugin-versions
    scope: end_to_end
    outcome: passed
    code_snapshot: 4cd350792df71c5e27b907468067ba1e117891a610916cb99a55b45d0db24cfb
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T18:05:33.936Z'
    finished_at: '2027-01-01T18:19:43.572Z'
    artifact_digest: 983aa1b6a26468bbe79c8c1778d4edf2235fcc90e78c0aeda1ce1e52a9f70789
    contract_hash: 64c6b044c198f8487a7a028a5fe0c2b2d8c6cb7a0f4150a66ab1e05d2e1c6598
    binding_hash: 3ace83d24f3bbff51006ee8d15b8adcf3a9efe63214f92110467172a2711b6b9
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
