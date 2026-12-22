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
    receipt_id: PR-c979ffef99cf8a268788bb9b
    test_id: TEST-kibi-case-witness-report
    scope: end_to_end
    outcome: passed
    code_snapshot: 9cb3947a5e1e5e785dc9ef3e2205c5bfea39cd934b875e1b9ff07dd03e046846
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-20T13:25:32.730Z'
    finished_at: '2026-12-20T13:34:58.402Z'
    artifact_digest: bb5438ff66c9c57a204c04b7ab530f966397eec7947473e3139275801e36ffb0
    contract_hash: 6f8ef40ebc25ddf4c1cd806be204b2ccf3875bcbff446f6c68602da2336b1354
    binding_hash: 54173b1bfbad9482dc94473323bed9b2ac17a32b73e3a43382230da3d5643044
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