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
    receipt_id: PR-c1c278302aa5990948bedfe0
    test_id: TEST-doctor-host-plugin-versions
    scope: end_to_end
    outcome: passed
    code_snapshot: 49c411dbef97c28b84ae9cf5642bf39bae6bbc6ea65596a5adbc89f15907874f
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T02:37:50.490Z'
    finished_at: '2026-12-30T03:04:44.379Z'
    artifact_digest: cd74d225c0654d16e67b51e4739c2f141d56324c806c6c00ae4f4e8f49741a21
    contract_hash: 64c6b044c198f8487a7a028a5fe0c2b2d8c6cb7a0f4150a66ab1e05d2e1c6598
    binding_hash: 6beb4d83f00ca21ac310ba345335f263bb1e0abf853795e4130b5098ce9897c9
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
