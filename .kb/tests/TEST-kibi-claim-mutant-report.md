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
    receipt_id: PR-f3f6c813580ea15f8477d37d
    test_id: TEST-kibi-claim-mutant-report
    scope: end_to_end
    outcome: passed
    code_snapshot: 3b0bf816fcc0b6f93d2966bbe13d278f67947fb995dfe03e2a730649d4860958
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-24T19:27:29.679Z'
    finished_at: '2026-12-24T20:21:55.620Z'
    artifact_digest: 919c6d2c23cd39051bc05c68c6b88d68a820eaa5a04a94bc64291e1e5b4b2ecf
    contract_hash: 7d8ee4783173f927cb4282bac7ca5417f5ce459e998656a6ebf6e58654686208
    binding_hash: b0500d20ea60740b96e828edc2f34cb8372f0dcafa89076b47cada93501a439c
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
