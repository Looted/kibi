---
title: 'Consumer test: An assumption commits and the merge waits for the person'
status: active
verification_scope: end_to_end
origin:
  kind: agent
  recorded_at: '2026-12-25T13:43:01.481Z'
id: TEST-assumption-waits-before-merge
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-assumption-flow
      target: default
    - symbol_id: SYM-test-assumption-inprocess
      target: default
    - symbol_id: SYM-test-assumption-guard
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f22c234beffef60a9178c5ef
    test_id: TEST-assumption-waits-before-merge
    scope: end_to_end
    outcome: passed
    code_snapshot: 3909f58f6f6df43228d7f509a9a854a2ed662f289379da94626630a9f6890f09
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-28T08:55:46.217Z'
    finished_at: '2026-12-28T09:02:11.608Z'
    artifact_digest: a7351e60aad6c48e2bfbf447ad92b30eda8203cf538b1104ec8b7bfcf9744054
    contract_hash: 2f5d4683a93afe2db1a5ccd5b049b21676bdf249c3ed3d344b4c22864904a3c9
    binding_hash: ea237bb5b67d56980f290e6485211174d69fadd355f9b22ab654783499b88b38
    fingerprint: df5d2f1eb89831127a59ad5b92f6d7ffc9cede874a31573dec4b69251f2ab3cf
    fingerprint_components:
      contract: 2f5d4683a93afe2db1a5ccd5b049b21676bdf249c3ed3d344b4c22864904a3c9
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
      - symbol_id: SYM-test-assumption-flow
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-assumption-inprocess
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-assumption-guard
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs packages/cli/tests/consumer/assumption-flow.test.ts, which records a firm requirement over older code and drives the CLI JSON routes, the gate, the hooks' refusal functions and signoff. It would pass falsely if no assumption were recorded and nothing refused.