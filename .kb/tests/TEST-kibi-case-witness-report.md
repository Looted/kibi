---
title: Consumer CLI reports which tests observed each edge case and claim mutant
status: passing
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-kibi-case-witness-verifier
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-17T15:52:59.281Z'
id: TEST-kibi-case-witness-report
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-e5e6094925be506b509ab1d7
    test_id: TEST-kibi-case-witness-report
    scope: end_to_end
    outcome: passed
    code_snapshot: 3b0bf816fcc0b6f93d2966bbe13d278f67947fb995dfe03e2a730649d4860958
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-24T19:27:29.679Z'
    finished_at: '2026-12-24T20:21:55.620Z'
    artifact_digest: 919c6d2c23cd39051bc05c68c6b88d68a820eaa5a04a94bc64291e1e5b4b2ecf
    contract_hash: 6f8ef40ebc25ddf4c1cd806be204b2ccf3875bcbff446f6c68602da2336b1354
    binding_hash: 4880a3926bbd2632b828652e32ec766064e554552943fc92bffa92c051e8dc79
    fingerprint: cfdf9c67917ae0ce58e43b8037672d1042fb71fa28e6ba55a953d6adc820e6a3
    fingerprint_components:
      contract: 6f8ef40ebc25ddf4c1cd806be204b2ccf3875bcbff446f6c68602da2336b1354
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
      - symbol_id: SYM-kibi-case-witness-verifier
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Drives the built kibi binary in a fresh consumer workspace. A requirement bounds an upload batch at five files and is specified by a scenario that refuses six files; two proof-bearing tests validate it and run under kibi prove through a command integration. One test records its observations with recordCaseWitness from the public proof-certificates export, the other appends plain JSON lines. The test asserts the receipts store case_witnesses, kibi proof explain and kibi coverage --cases print which tests observed the case past the bound and each surviving claim mutant, a test that observed success on a rejected value is reported as a contradicting witness, malformed, foreign and stale-receipt observations do not count and do not fail the proof, and no stage status moves.

It exists so that case witnesses are checked end to end through the public CLI, from the file a test writes to the line explain prints.