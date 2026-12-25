---
title: 'CLI: a links-only update on a class symbol is refused with its granular members, and symbol-coverage names the missing verified_by'
status: passing
priority: must
tags:
  - cli
  - symbol
  - e2e
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-cli-symbol-link-guidance
      target: default
  success_policy: all_required_first_attempt
proof_bindings:
  - symbol_id: SYM-test-cli-symbol-link-guidance
    target: default
    native_id: packages/cli/tests/commands/symbol-link-guidance.test.ts::symbol link guidance::a coarse link is refused when it is written, an invalid dry run is an error, and symbol-coverage names the missing test link
    source_file: packages/cli/tests/commands/symbol-link-guidance.test.ts
    line: 69
origin:
  kind: agent
  recorded_at: '2026-10-15T15:56:21.012Z'
id: TEST-cli-symbol-link-guidance
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-897b463caa0cd2bce10bb8e1
    test_id: TEST-cli-symbol-link-guidance
    scope: end_to_end
    outcome: passed
    code_snapshot: 1f37a82b8a4349ef2eb9e2263b28e65dc2a7dc1e156b7998125d04ef2274b8a2
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-25T04:59:56.858Z'
    finished_at: '2026-12-25T05:51:05.187Z'
    artifact_digest: f4db2cd01cc1daa0e0b2e74aaed66f1dd9bbf9b368eddb8d963553b7cf9c1126
    contract_hash: 6275b3ccb28b642baa89fcb063f0d71098589b043560cbbf7b9db871979b42da
    binding_hash: 253a2b9db978b9e4b43c0d8b16a70f28205a4af5b9c1133143558184c21dc66a
    fingerprint: 5502a0aa11157ec3f912a723b84f319f9d16b14a233ce4a2c120283d194903be
    fingerprint_components:
      contract: 6275b3ccb28b642baa89fcb063f0d71098589b043560cbbf7b9db871979b42da
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: bb381efcbad96028d1f0c5924d933bd7eb11be4e82fb83e5a12d645c861adf4c
      producer: 3f1ef45ea6f7a150dff44ba43ea098e729d8dcd4e35f67bb455191a7f38609be
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv:
      - node
      - scripts/run-proof-producer.mjs
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-test-cli-symbol-link-guidance
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the CLI on a fresh KB with a class whose public methods are behavioral symbols. It asserts that adding links to the stored class symbol is refused with the granular candidates, also when the payload is only validated, that `kibi check` `symbol-coverage` on a method symbol whose test does not verify the scenario names `verified_by(SCEN-…, TEST-…)`, and that an invalid test status lists only the test values.
