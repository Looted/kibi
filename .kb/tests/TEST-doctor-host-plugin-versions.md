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
    receipt_id: PR-6e383e12dd0eed4a9c63dca6
    test_id: TEST-doctor-host-plugin-versions
    scope: end_to_end
    outcome: passed
    code_snapshot: 841cc4cc53ebd04e30e00314e78eb8ad456ae37a1a1ca2348d6f8c74d394e79e
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T18:45:30.643Z'
    finished_at: '2026-12-25T18:45:34.520Z'
    artifact_digest: 41d33aa7f7c424502d1613d9262c965c6c249919c5249a027c18ad031d31ded4
    contract_hash: 64c6b044c198f8487a7a028a5fe0c2b2d8c6cb7a0f4150a66ab1e05d2e1c6598
    binding_hash: 0ed1511e93fdf26241afd95b74dab4bdc6f980eea6c8feb5e52fef97968062c1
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
