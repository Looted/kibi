---
title: 'Rule selection by Kibi level: the knowledge layer runs at every level, the verification layer only at test'
status: passing
verification_scope: end_to_end
verification_perspective: internal
tags:
  - check
  - rules
  - levels
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-check-rule-selection-by-level
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-25T09:44:49.525Z'
id: TEST-kibi-check-rule-selection-by-level
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-5f84af43695a9e506b18e94f
    test_id: TEST-kibi-check-rule-selection-by-level
    scope: end_to_end
    outcome: passed
    code_snapshot: 25cfb7aa28100bdcb05bfad58cec9d8a120dfa710b7bf950cd632a8a7eb02c28
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T10:45:31.898Z'
    finished_at: '2026-12-30T11:29:35.430Z'
    artifact_digest: 19291ef84817058709de4888b2e0a992ff2d2c3215efeb41a96bf4f8b07e24bd
    contract_hash: 5e471140d8bc139a620d6a8cbd4e3e37aeb056b4af234d5251d8cb8c2dc186a6
    binding_hash: 8b1c0fb4580cde78696e53d54903fd3e678b5d5922672036dba8c9f927ff4930
    fingerprint: 2fec89b1b9318e56b2ceeceb9ae895361345b8888a3b673e22ef9b25f81cf6ec
    fingerprint_components:
      contract: 5e471140d8bc139a620d6a8cbd4e3e37aeb056b4af234d5251d8cb8c2dc186a6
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
      - symbol_id: SYM-test-kibi-check-rule-selection-by-level
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Automated verification lives in `packages/cli/tests/kibi-levels/rule-selection.test.ts`. It checks that the knowledge layer runs at every level and the verification layer only at test, that a plain check at test runs every canonical and advisory rule and at remember only the knowledge rules, that resolveCheckRules follows the level while an explicit selection runs as asked, that a full run is reported as a count, and that the staged gate runs the requirement-scoped verification rule only at test.
