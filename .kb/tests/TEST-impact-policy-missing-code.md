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
    receipt_id: PR-8e95dd4f9d815556e24656df
    test_id: TEST-impact-policy-missing-code
    scope: end_to_end
    outcome: passed
    code_snapshot: 753fc495aa017041234da5394cee7987c50d5a3dd4738e2525c44f0004d4804a
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-18T15:57:48.049Z'
    finished_at: '2026-12-18T15:58:33.472Z'
    artifact_digest: 8acb77df1b3202069ce2df94de0e680a1bd8051a22657e1a0c280d74da55abe8
    contract_hash: eb170173f2ac86432fe6e491de5ff091975eafb660160b6cce708b63d636fcae
    binding_hash: 909560c42404fb72391b474c86ffec0ac10d8d5afdee691510cc7add38bb6ac2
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
