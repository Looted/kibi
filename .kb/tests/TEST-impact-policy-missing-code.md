---
title: A missing impact policy answers IMPACT_POLICY_MISSING on the CLI JSON route and MCP
status: passing
priority: must
verification_scope: end_to_end
verification_perspective: consumer
tags:
  - impact-review
  - error-codes
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-impact-policy-missing-code
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-18T15:57:09.339Z'
id: TEST-impact-policy-missing-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d07dc3c54ab0b7a38f0223bd
    test_id: TEST-impact-policy-missing-code
    scope: end_to_end
    outcome: passed
    code_snapshot: f58b163f8fc1c0ed23f9eaab6e88a6ba4c8a7c71810fb75c409028ba82922ba7
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T11:22:03.068Z'
    finished_at: '2027-01-01T11:29:04.612Z'
    artifact_digest: 3b63c7ba3ef0165160687db23e0c952cf9e5487dbd090efdca373f42d829bacd
    contract_hash: eb170173f2ac86432fe6e491de5ff091975eafb660160b6cce708b63d636fcae
    binding_hash: dc08468727cdc4bc99a87a4ff585449210be5caea4661dda37b8f2dcdead69b7
    fingerprint: 2ba45738eaa26ed144f0b0e778521d3caace57bc79ce81531eb9d05a97ccf417
    fingerprint_components:
      contract: eb170173f2ac86432fe6e491de5ff091975eafb660160b6cce708b63d636fcae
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
      - symbol_id: SYM-test-impact-policy-missing-code
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs both impact review operations without a committed policy on the CLI JSON route and through MCP and asserts the code, retryable false and the file named; and checks that other rejections keep OPERATION_FAILED.
