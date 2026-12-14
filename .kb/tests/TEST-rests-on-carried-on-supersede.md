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
    receipt_id: PR-c6d3c648a13c8bb99d60fe55
    test_id: TEST-rests-on-carried-on-supersede
    scope: end_to_end
    outcome: passed
    code_snapshot: 454e65da07f6babdb1d5c7c5b42e8de9558ac9a0ee8023c61bca43bff0b7b44e
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-13T08:57:42.278Z'
    finished_at: '2026-12-13T09:04:22.367Z'
    artifact_digest: 838097d302f180d5ca971e0082a5224d5bf9a81dbcfd389f6b1f8d9e860bdee4
    contract_hash: 2524adb6f2461d4499607ba7a329c1ca5c90b6574369ff3ecf31ecb9cd183383
    binding_hash: 34d32ca66f0a7dd52e09877910f2c3c6b9c9e8d1546564c6c5d7a934e0a9962c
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