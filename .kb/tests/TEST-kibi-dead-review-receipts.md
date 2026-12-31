---
title: Dead review receipts over real Git repositories
status: active
verification_scope: end_to_end
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-dead-review-receipts
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-30T23:06:05.810Z'
id: TEST-kibi-dead-review-receipts
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-6597265a488df8a59a2ce13d
    test_id: TEST-kibi-dead-review-receipts
    scope: end_to_end
    outcome: passed
    code_snapshot: 9e3063590737d7c11154fa27e38cfcace7f9b15f96abf202a79ef6ec80638b3a
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T23:31:50.403Z'
    finished_at: '2026-12-30T23:32:07.868Z'
    artifact_digest: 5019ed073c18adb8b8dd85f19728236e1967314255b0f25afb17fc95d451f1d6
    contract_hash: ab0d922c7a6dacc8ed3400dc22ab89aba85a721929324a7dd04d9b1ea8684a6d
    binding_hash: c8fed9ebc0f556cdde2bcbfecfc5dce74ac12632db0e414c70da689335313d95
    fingerprint: 15467f1a7c8e168ca1becfa51902095517e31b740f357856d64bb35d268f1657
    fingerprint_components:
      contract: ab0d922c7a6dacc8ed3400dc22ab89aba85a721929324a7dd04d9b1ea8684a6d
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
      - symbol_id: SYM-test-kibi-dead-review-receipts
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
packages/cli/tests/public/impact/dead-receipts.test.ts stages the removal of a symbol in temporary repositories and checks the command the staged check and the impact analysis give, running it, and the receipts they leave alone.
