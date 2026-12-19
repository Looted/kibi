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
    receipt_id: PR-25e2f67de6b6ec7631dc80d7
    test_id: TEST-kibi-prove-selector-refusal
    scope: end_to_end
    outcome: passed
    code_snapshot: b30f98043690e2e23b5003be65ade4f207ce5925c222cec7830350383e41b64e
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T06:55:33.759Z'
    finished_at: '2026-12-19T06:55:43.187Z'
    artifact_digest: 4023cfa1353be73db4654041944f83a4b6dc5bb5ba7498797f9092cc6e1c4b7d
    contract_hash: 2f4ce7fcc80677ee34696ee61f9aca3cd2ff139b60dd2039f33894390c71c3e7
    binding_hash: 121cecee4a8aa860a017f397d2738d4d489fd612a6943bc4838c2e1195d8135a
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
