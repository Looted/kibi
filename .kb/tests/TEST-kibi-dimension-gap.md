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
    receipt_id: PR-4682faca452bd4c8fd1e7d54
    test_id: TEST-kibi-dimension-gap
    scope: end_to_end
    outcome: passed
    code_snapshot: ed6195e3bfe4370fa565153ab2285f45aee6866d063d54bf5cdb788035a52f9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T01:56:12.173Z'
    finished_at: '2026-12-31T02:30:13.720Z'
    artifact_digest: bbd2c39d31fe5bb47f4463977a8a2f4b8681d56cf10f8e58a0d9325ad41be4a5
    contract_hash: 3ad29640c07101467489089b206f98a16171170d013bc7327dfb3cc157258b0e
    binding_hash: 50a4dced12262380f847f7ad470c6244c2998e1aa896ef57d05d4ef030f731f6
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
