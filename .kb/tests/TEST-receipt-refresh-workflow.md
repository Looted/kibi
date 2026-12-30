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
    receipt_id: PR-dd075a0389097352c09e45a1
    test_id: TEST-receipt-refresh-workflow
    scope: end_to_end
    outcome: passed
    code_snapshot: 85789cf8f3865195254440ec1290ba39828ecfde3a7fd0127db79693cec9b424
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T20:25:40.832Z'
    finished_at: '2026-12-30T21:18:49.284Z'
    artifact_digest: fd81ae2a2b1fce79629f4da219453d0e7bc593c2c32a73f0219aaef26b9bb650
    contract_hash: ea66a2b4658edcda8ecc582c6a013603e33b133166376c553f83cb581f12b4bf
    binding_hash: dad747ffa607891618f69abefc034d15834960d16fba381fd3ffc65951919df7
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
