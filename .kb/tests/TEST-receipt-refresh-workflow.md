---
title: The receipt refresh workflow proposes only refreshed receipts
status: active
priority: should
tags:
  - ci
  - proof
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-receipt-refresh-workflow
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-09T13:52:37.998Z'
id: TEST-receipt-refresh-workflow
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-3f50fc10411ef9fb30057f56
    test_id: TEST-receipt-refresh-workflow
    scope: end_to_end
    outcome: passed
    code_snapshot: 54ebe14f0895752bbf9acd484f17174c3a6a1a550658b6aa356a075d5986d4b0
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-21T04:45:54.978Z'
    finished_at: '2026-12-21T04:46:51.545Z'
    artifact_digest: 4cc725af871895c7ef4faa94f440e9e0b95d11c46d2a84cc0bcb3125e027e1bb
    contract_hash: ea66a2b4658edcda8ecc582c6a013603e33b133166376c553f83cb581f12b4bf
    binding_hash: ffa1bde944230b51a23a25c358742b49196f1e84d277781239628e40fab85546
    fingerprint: 1695ff7e0fa06d8496585e9216888ef186328a5169bf06df3fab39b1cf87b18f
    fingerprint_components:
      contract: ea66a2b4658edcda8ecc582c6a013603e33b133166376c553f83cb581f12b4bf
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
      - symbol_id: SYM-test-receipt-refresh-workflow
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Checks the decision script (an open refresh pull request is detected, changed paths are split into receipt files and anything else, anything else fails the run, the pull request body lists the refreshed tests and the commit identity is the token owner's) and parses the workflow file: it runs daily and on demand on develop, stops before committing when the prove step fails, and pushes and opens the pull request only with the merge token. A false pass would be a workflow that stages everything or uses the default token.
