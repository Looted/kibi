---
title: Claim-bound proofs through kibi prove with the packed CLI
status: passing
tags:
  - proof
  - certificate
  - e2e
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-packed-claim-bound-proofs
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-10-25T18:21:47.435Z'
id: TEST-kibi-claim-bound-proofs
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-451273d0acd379fa16c56bc9
    test_id: TEST-kibi-claim-bound-proofs
    scope: end_to_end
    outcome: passed
    code_snapshot: 29b4b520f3df41e3b21fec85ad1e1cc8f653bf2cbc2c302ca73fc27550bb4447
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-18T17:23:51.683Z'
    finished_at: '2026-12-18T17:25:39.388Z'
    artifact_digest: bad3bc5250980291d59903792191ef1a1cdb0f93cfbf34dff1705ac644660860
    contract_hash: 6050cd455db24a896f0fde16796170752eb9e11716e75f5e94fc262b4126be38
    binding_hash: 1c64167550e67768a720dba3c227b307946a81e0a5531ef33c66d60d620a2f2c
    fingerprint: 3aaec151dd9939d667900f2219880079ad655f5b34d6b67d3c3da840c36b593e
    fingerprint_components:
      contract: 6050cd455db24a896f0fde16796170752eb9e11716e75f5e94fc262b4126be38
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
      - symbol_id: SYM-e2e-packed-claim-bound-proofs
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the installed packed CLI on a sandbox repository where the semantic advisor models "Palette colors must be one of red, green or blue" as a set fact, and exhaustive tests name that claim in proof_contract.proves. After kibi prove --all, the test over a domain that is exactly the set gets a derived claim binding and kibi prove prints it; a domain missing a member and an unknown claim key get rejected bindings with the reason; kibi check --rules proof-contract-claims reports those contracts and the one without proves; and kibi proof explain lists the claim with its bindings. A requirement with two claims, only one named by a certificate and the other's failure side covered, is tested end to end, yet kibi coverage reports its evidence level as tested rather than proved and lists the uncertified claim as unproved.
