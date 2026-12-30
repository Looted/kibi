---
title: 'kibi init and the Kibi level: asked at a terminal, --level or test without one, and the bootstrap skill asks'
status: passing
verification_scope: end_to_end
verification_perspective: internal
tags:
  - levels
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-init-level-choice
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-25T09:49:39.903Z'
id: TEST-kibi-init-level-choice
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-05f54594a6df79c36d384ee7
    test_id: TEST-kibi-init-level-choice
    scope: end_to_end
    outcome: passed
    code_snapshot: 57e27edd64edd18c9c5379e4567c51e3f12fe98b74ba2922578e7909ade4b69c
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T07:34:05.034Z'
    finished_at: '2026-12-30T07:59:34.327Z'
    artifact_digest: 0f047cd48409cbe85a88a6baa474b860b04678f546a83c2e5c1e94fcb809492f
    contract_hash: 97439db4aefdc9648d68e99c82780fc3dbaa5e78e9f1ad7e3c49e9c4146d146c
    binding_hash: 0552337140613a12cf3bd87ea4562091c3c0bbb65dc573f28cd764009b28762c
    fingerprint: 6709c82b970a6b98cc14d81ebad32c1e57d9cde4b171150e87358704f81a8ea3
    fingerprint_components:
      contract: 97439db4aefdc9648d68e99c82780fc3dbaa5e78e9f1ad7e3c49e9c4146d146c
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
      - symbol_id: SYM-test-kibi-init-level-choice
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Automated verification lives in `packages/cli/tests/kibi-levels/init-level.test.ts`. It checks the question offers test as recommended, that a terminal answer is recorded and a non-level answer asked again, that without a terminal --level or test is recorded and nobody is asked, that a recorded level is kept, that the level goes to package.json or .kb/setup.json, that init asks only at a terminal outside CI, and that the bootstrap skill tells the agent to ask the person and pass --level.
