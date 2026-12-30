---
title: Consumer CLI blocks happy-path-only requirements until a rejection scenario or an approved waiver
status: passing
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  recorded_at: '2026-10-29T22:35:00.000Z'
id: TEST-kibi-happy-path-gap
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-kibi-happy-path-gap-verifier
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-1aced86b0c8f5c04344a2db4
    test_id: TEST-kibi-happy-path-gap
    scope: end_to_end
    outcome: passed
    code_snapshot: 90b93a2eaab00709d1cfd74e18b9569acae3f882bdaf72337239dbe0011e624c
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T11:03:14.918Z'
    finished_at: '2026-12-30T11:44:53.907Z'
    artifact_digest: 839f16cc917db79d90d6c6e67bb6d94d0ff81d620dfaa6c286de71e8370d2ad4
    contract_hash: 8dc71ad13b264eefe1a6e8b5c4068560eb04710ed63ccc716481fd2ee0e79245
    binding_hash: 0cb288c143346ad42faeff857248453bc308a1f86d92aef95d3dfbcd5e013d38
    fingerprint: d5996db2a13cf2eeca55c8e7a5458bf0558f21de0e3e145c144924142215c527
    fingerprint_components:
      contract: 8dc71ad13b264eefe1a6e8b5c4068560eb04710ed63ccc716481fd2ee0e79245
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
      - symbol_id: SYM-kibi-happy-path-gap-verifier
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Authors a quota requirement and its scenarios in a fresh workspace and checks through the built CLI that success scenarios alone leave the happy_path_only gap with a suggested opposing value, that a rejection scenario the requirements permit is reported by scenario-outcome-mismatch and does not count, that a rejection scenario assuming the forbidden value closes the gap, and that a failure-side waiver counts only once approved (packages/cli/tests/consumer/happy-path-gap.test.ts).