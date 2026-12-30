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
    receipt_id: PR-a4ba3251039aa29ab1e21703
    test_id: TEST-impact-policy-missing-code
    scope: end_to_end
    outcome: passed
    code_snapshot: 9bb901fd9e457c965d04a7b562195b7e88b9c945b907cd5684e71b77443fd332
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T13:46:20.652Z'
    finished_at: '2026-12-30T14:03:54.633Z'
    artifact_digest: 4659d85066438e544a5b83740c99afe26d6aa9beed08ceaf79d2d2767445f20f
    contract_hash: eb170173f2ac86432fe6e491de5ff091975eafb660160b6cce708b63d636fcae
    binding_hash: d92a2aad8b63bd8068adcfdc2adc407e71011fde69d1df131a624fb03cfbd3e0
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
