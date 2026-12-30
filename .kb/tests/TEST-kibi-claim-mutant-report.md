---
title: Consumer CLI reports the claim mutants a scenario kills and the ones that survive
status: passing
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  recorded_at: '2026-12-08T18:18:15.856Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-kibi-claim-mutant-verifier
      target: default
  success_policy: all_required_first_attempt
id: TEST-kibi-claim-mutant-report
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-c8dbf150a5af25c9523f0090
    test_id: TEST-kibi-claim-mutant-report
    scope: end_to_end
    outcome: passed
    code_snapshot: fc4cb69a4101f572b605bdcb1351522b1a52e9b2cfbff5fa6620df974f6584fa
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T17:34:41.261Z'
    finished_at: '2026-12-30T18:05:55.610Z'
    artifact_digest: d7d30f1dfb9a7c038dfab77cd9e38f0c839b955575c22c1d8e16613a0a92b951
    contract_hash: 7d8ee4783173f927cb4282bac7ca5417f5ce459e998656a6ebf6e58654686208
    binding_hash: 954342e6238d8d17d266f92412bbb45d2627844236f3374be6fc67edf5334470
    fingerprint: e5559ec1ca3ae51aa0bc9b2fc193384b46fe96ec7261268f1d15084965865c4c
    fingerprint_components:
      contract: 7d8ee4783173f927cb4282bac7ca5417f5ce459e998656a6ebf6e58654686208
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
      - symbol_id: SYM-kibi-claim-mutant-verifier
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Drives the built kibi binary in a fresh consumer workspace. A requirement bounds an upload batch at five files and is specified by a scenario that refuses six files: kibi coverage reports six claim mutants, four killed by that scenario and two survived, each survivor with the assumption and expected outcome a scenario would need, and kibi coverage --cases prints them. Adding scenarios that accept five and four files kills the rest. The cases stage passes throughout, since the report never changes a status.

It exists so that the claim mutant report is checked end to end through the public CLI, the same way the edge-case stage it extends is.
