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
    receipt_id: PR-e2f1d3007ef5190bae351373
    test_id: TEST-doctor-host-plugin-versions
    scope: end_to_end
    outcome: passed
    code_snapshot: 584517195e20496dbf64acfe6ebc1129083328fc1ad25f00ece7407612d9bb5b
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-25T16:36:30.657Z'
    finished_at: '2026-12-25T17:41:38.376Z'
    artifact_digest: b4d87cf9c324903d77837648ba99d6d2ea257fb946e47be0f99c27ad647af1cf
    contract_hash: 64c6b044c198f8487a7a028a5fe0c2b2d8c6cb7a0f4150a66ab1e05d2e1c6598
    binding_hash: fe8ef7eafd801644d076ebd1a6fcc99dce3a56dc4139adb688126784cafde867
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
