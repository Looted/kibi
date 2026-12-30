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
    receipt_id: PR-9b5c5b075a96fbd88f97a841
    test_id: TEST-assumption-waits-before-merge
    scope: end_to_end
    outcome: passed
    code_snapshot: 49c411dbef97c28b84ae9cf5642bf39bae6bbc6ea65596a5adbc89f15907874f
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T02:37:53.355Z'
    finished_at: '2026-12-30T02:59:23.819Z'
    artifact_digest: fb77e7e1099f1b30e34a9b4567163ae3e8c11e56f15f08e7849ea3c5f90eb310
    contract_hash: 2f5d4683a93afe2db1a5ccd5b049b21676bdf249c3ed3d344b4c22864904a3c9
    binding_hash: d19f15fafce8765dca409fe18ced0cfeba14ea3c65586799fb75d0eeacab025b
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