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
    receipt_id: PR-90e4fc45d26fa785034043f8
    test_id: TEST-kibi-prove-selector-refusal
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:20:55.814Z'
    finished_at: '2026-12-31T21:48:22.097Z'
    artifact_digest: 29d88580a5e1875bdf4078c9fb24dd4fe53f5fdb1ab17936ce6c61cde01d4b99
    contract_hash: 2f4ce7fcc80677ee34696ee61f9aca3cd2ff139b60dd2039f33894390c71c3e7
    binding_hash: c3ea8aafb6315bf47c51215bd1cc4e5f23b7e559dbb7e499d0103cabb7dbe823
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
