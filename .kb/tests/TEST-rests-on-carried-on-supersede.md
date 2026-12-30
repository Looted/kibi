---
title: A replacing requirement keeps what the old one rested on; a stopgap reason is pointed at rests_on
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - capture
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-rests-on-carried-on-supersede
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-08T17:24:08.659Z'
id: TEST-rests-on-carried-on-supersede
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-b30f6cd4ba82284ed37046d4
    test_id: TEST-rests-on-carried-on-supersede
    scope: end_to_end
    outcome: passed
    code_snapshot: fc4cb69a4101f572b605bdcb1351522b1a52e9b2cfbff5fa6620df974f6584fa
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T17:35:01.592Z'
    finished_at: '2026-12-30T18:13:51.784Z'
    artifact_digest: 45083b732642e093a95484dc6b9a066aefa67c066ae0e45e7781df7617de3564
    contract_hash: 2524adb6f2461d4499607ba7a329c1ca5c90b6574369ff3ecf31ecb9cd183383
    binding_hash: 1296dbb97fd97fd65d6c526a6afa4f3c0f39c842b5d32da3c225ea69c3ceb804
    fingerprint: 59c540318c4941558b93a67aa72ebdfe78616b0789809aeee0ad56fabc879810
    fingerprint_components:
      contract: 2524adb6f2461d4499607ba7a329c1ca5c90b6574369ff3ecf31ecb9cd183383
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
      - symbol_id: SYM-test-rests-on-carried-on-supersede
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-rests-on-carried-on-supersede and REQ-stopgap-reason-rests-on-note through kb_upsert on a throwaway knowledge base: a superseding write without rests_on keeps the old assumptions and says so, one that leaves an assumption out is warned, and a stopgap reason with nothing in rests_on is pointed at it until rests_on is set.