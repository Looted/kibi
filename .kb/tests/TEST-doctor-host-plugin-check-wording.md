---
title: doctor names the OpenCode plugin check and the hosts it does not version-check
status: pending
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-doctor-host-plugin-check
      target: default
    - symbol_id: SYM-test-doctor-mutation
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-17T00:06:30.816Z'
id: TEST-doctor-host-plugin-check-wording
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-be443485f3414fb999abb882
    test_id: TEST-doctor-host-plugin-check-wording
    scope: unit
    outcome: passed
    code_snapshot: 3967c66514170e4b4957b2c5bfadbee951ba7703c4cff012897f14bb9783ce16
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-25T19:10:57.818Z'
    finished_at: '2026-12-25T19:33:10.293Z'
    artifact_digest: 2677466ef08460bfe7771f601062046292ce0d17ffeb3e7c299391f1c293160a
    contract_hash: e3815f614ea0d0775fae0a0944caf120dfa8e039a5fa6eefff959c2caee11d84
    binding_hash: eda52c1c7f4c15fc10373be653eab7330c6e54fd9c53f0555dc669bb79199636
    fingerprint: dad9deaf4d6c41cabb6a2bb267265f92b664ead88b4ba252ab3ffcbd65348351
    fingerprint_components:
      contract: e3815f614ea0d0775fae0a0944caf120dfa8e039a5fa6eefff959c2caee11d84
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
      - symbol_id: SYM-test-doctor-host-plugin-check
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-doctor-mutation
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves the wording of the doctor host plugin check, which names the OpenCode plugin and says which hosts are not version-checked.