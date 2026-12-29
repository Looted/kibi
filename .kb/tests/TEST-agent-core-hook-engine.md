---
title: The shared hook engine only advises, reminds once about unchecked edits, keeps private state and ignores nested checkouts
status: passing
text_ref: packages/agent-core/tests/hook-engine-and-state-store.test.ts
verification_scope: integration
verification_perspective: internal
tags:
  - hooks
  - agent-core
origin:
  kind: agent
  recorded_at: '2026-12-23T00:15:14.922Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-unit-test-agent-core-hook-engine
      target: default
  success_policy: all_required_first_attempt
id: TEST-agent-core-hook-engine
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-182459cb4bed6f1e44508efc
    test_id: TEST-agent-core-hook-engine
    scope: integration
    outcome: passed
    code_snapshot: e5ac908dd572427141d932aba8ecc96f01ed5ca5863978db35e2b47e32f356d0
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T18:41:50.092Z'
    finished_at: '2026-12-29T19:15:46.741Z'
    artifact_digest: 085fc58c180a23b21d83e7fd4c9fdcca5594041cc3478e176901286107ce7535
    contract_hash: bd94db38c560bb9020669898f8d54d3f740bce84b11e0bb027ce2bbcfb12ac23
    binding_hash: 93c2ff804772be7326efbda465feb5bdf494b8d2be5d17edc1ff596dbca73b8c
    fingerprint: d1ed0a6cf261edbe1958c9462185c209d396f44a2ba0b87196501da288303aee
    fingerprint_components:
      contract: bd94db38c560bb9020669898f8d54d3f740bce84b11e0bb027ce2bbcfb12ac23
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
      - symbol_id: SYM-unit-test-agent-core-hook-engine
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Unit checks of the engine host adapters can share: it only advises, counts edit-tool and in-place shell edits, reminds once, keeps its state private to the user and leaves nested checkouts alone.
