---
title: 'End-to-end: the shared hook engine only advises'
status: passing
tags:
  - agent-core
  - e2e
text_ref: packages/agent-core/tests/hook-engine-advisory.end-to-end.test.ts
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-shared-hook-engine-advisory-end-to-end
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-23T22:48:37.477Z'
id: TEST-shared-hook-engine-advisory-end-to-end
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-7e2bfebe43a9525459174aa7
    test_id: TEST-shared-hook-engine-advisory-end-to-end
    scope: end_to_end
    outcome: passed
    code_snapshot: e622278e335524d59cb7f0b10458c096d2783b0302f01b82c5295a983c87f192
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-23T23:01:58.751Z'
    finished_at: '2026-12-23T23:02:01.018Z'
    artifact_digest: b05dba8937082bf2942b2d344313c1281ced6a922ca3f9ab0b1e6e97d8804098
    contract_hash: d92bcddb96a763e35945d539b0a71b7cba88c45c057444a46e77a2909bc21737
    binding_hash: 51411b33f48de725ee9c792dd6138260dddb0f2aebb144614550b0862f7b4c82
    fingerprint: e51b0127ea0fc6a53ac9eb66dd9da010c8d996677a91d843415e3e807382ffd5
    fingerprint_components:
      contract: d92bcddb96a763e35945d539b0a71b7cba88c45c057444a46e77a2909bc21737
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
      - symbol_id: SYM-test-shared-hook-engine-advisory-end-to-end
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Drives a real Git checkout through the public entry point: every event, direct `.kb/` edits included, then the same events with the state directory a file, a symlink, locked or corrupted.