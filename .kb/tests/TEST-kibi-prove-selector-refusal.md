---
title: kibi prove integration selector refusal tests
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - proof
  - cli
origin:
  kind: agent
  recorded_at: '2026-12-18T13:57:37.617Z'
id: TEST-kibi-prove-selector-refusal
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-prove-selector-refusal
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-055513231e610bdfe48349a8
    test_id: TEST-kibi-prove-selector-refusal
    scope: end_to_end
    outcome: passed
    code_snapshot: ce809a4090d730580f7362d55b6017a06a7b7edf127673f3b8f06e3995c8a308
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T16:50:57.701Z'
    finished_at: '2026-12-19T16:51:14.607Z'
    artifact_digest: 8e5a9ce82392e1aff70d071289a7d3765f9cfb82fb8cf05b57619e8502a58157
    contract_hash: 2f4ce7fcc80677ee34696ee61f9aca3cd2ff139b60dd2039f33894390c71c3e7
    binding_hash: 2c843bfb5c6580a04d1684a4cd32310f4db613e145a892a125f231d8d658cfed
    fingerprint: 68494ffe1c9445d84bab4a0f9a1ede5a46c70f7c6f2df990765174a10303f535
    fingerprint_components:
      contract: 2f4ce7fcc80677ee34696ee61f9aca3cd2ff139b60dd2039f33894390c71c3e7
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
      - symbol_id: SYM-test-kibi-prove-selector-refusal
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Checks that a blank item in --integration or --integration-except (packages/cli/tests/proof/evaluate.test.ts) and an --integration selector that matches no proof-bearing test (packages/cli/tests/proof/prove-command.test.ts) end in a VALIDATION_FAILED refusal that names the flag, and that a loaded test entity without an id keeps its own informative error (packages/cli/tests/commands/prove-remaining.coverage.test.ts).
