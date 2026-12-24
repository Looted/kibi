---
title: Consumer CLI blocks a quantified claim grounded on a boolean until a count grounds it or a waiver is approved
status: passing
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  recorded_at: '2026-10-30T12:10:00.000Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-kibi-dimension-gap-verifier
      target: default
  success_policy: all_required_first_attempt
id: TEST-kibi-dimension-gap
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-2e7522713d390ed7da115e31
    test_id: TEST-kibi-dimension-gap
    scope: end_to_end
    outcome: passed
    code_snapshot: 3b0bf816fcc0b6f93d2966bbe13d278f67947fb995dfe03e2a730649d4860958
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-24T19:27:29.679Z'
    finished_at: '2026-12-24T20:21:55.620Z'
    artifact_digest: 919c6d2c23cd39051bc05c68c6b88d68a820eaa5a04a94bc64291e1e5b4b2ecf
    contract_hash: 3ad29640c07101467489089b206f98a16171170d013bc7327dfb3cc157258b0e
    binding_hash: 708bde1452e4710b95838354ac634ec14b5e49d5c2cdd1b16abef7c554e53dbb
    fingerprint: 63972b5ffc419da7cdc154867f99b7da37ab79a0e9d49101d684489a788da719
    fingerprint_components:
      contract: 3ad29640c07101467489089b206f98a16171170d013bc7327dfb3cc157258b0e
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
      - symbol_id: SYM-kibi-dimension-gap-verifier
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Authors a loader requirement whose claim ranges over every loaded file in a fresh workspace and checks through the built CLI that the semantic advisor marks the clause with its dimension, that a boolean grounding leaves the dimension_unrepresented gap and proof explain names the typed rewrites, that an integer count grounding closes it, and that a dimension waiver counts only once approved (packages/cli/tests/consumer/dimension-gap.test.ts).
