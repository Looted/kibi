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
    receipt_id: PR-039060c4bd9ca22a7e231f81
    test_id: TEST-assumption-waits-before-merge
    scope: end_to_end
    outcome: passed
    code_snapshot: 3ee5753ae13fd2ad6bb1c4a8bc44457029dcf86e2b32028ad669a152f35dfd63
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T07:27:41.214Z'
    finished_at: '2027-01-01T07:29:46.228Z'
    artifact_digest: 35f45454fda21b3be966b6249b003021ed2c4ab39f242e07afd737a3d0a6bdfc
    contract_hash: 2f5d4683a93afe2db1a5ccd5b049b21676bdf249c3ed3d344b4c22864904a3c9
    binding_hash: 2eb17bc3d2089e0e5fab26746113c141bd4b6aae5e40eb0a7f28c84414440e0e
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