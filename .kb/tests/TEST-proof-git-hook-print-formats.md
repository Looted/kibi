---
title: A Kibi hook command print format shall be shell, lefthook, husky or pre-commit, by an exhaustive proof
status: passing
tags:
  - proof
  - certificate
  - exhaustive
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-git-hook-print-formats
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  proves:
    - CLAIM-325D4EB22241A28E
  domain_source:
    symbol_id: SYM-hook-managers-hook-snippet-formats
    export: HOOK_SNIPPET_FORMATS
origin:
  kind: agent
  recorded_at: '2026-10-30T19:39:45.304Z'
id: TEST-proof-git-hook-print-formats
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-c8b426f64d3fd8fe97458a1f
    test_id: TEST-proof-git-hook-print-formats
    scope: unit
    outcome: passed
    code_snapshot: b13117e1c9656d58f72b093f8767c50fe39cab125a708151a23fc4aec807aaa9
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-02T01:32:49.588Z'
    finished_at: '2027-01-02T02:39:35.473Z'
    artifact_digest: 24dcd89ace650cce9ccb97d55f93105f231bd1a9a2feb2f1a1228b7c1cd9355d
    contract_hash: e51bd39aba74818e59eae3a406224020633ba9a30955297d66569e9410127117
    binding_hash: 8aa94e3b3cd41218f5202507d27f5ed355de13c5231fa28d65225268fc64561e
    fingerprint: 15a98b7f15a22ac57dfc914092d24a22b3979396c0ee8b86bde92da2ba486fbb
    fingerprint_components:
      contract: e51bd39aba74818e59eae3a406224020633ba9a30955297d66569e9410127117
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
      - symbol_id: SYM-proof-git-hook-print-formats
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: exhaustive
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: exhaustive
      test_id: TEST-proof-git-hook-print-formats
      domain:
        symbol_id: SYM-hook-managers-hook-snippet-formats
        members:
          - shell
          - lefthook
          - husky
          - pre-commit
      results:
        - member: shell
          outcome: passed
        - member: lefthook
          outcome: passed
        - member: husky
          outcome: passed
        - member: pre-commit
          outcome: passed
    certificate_digest: c31b3f83873c279a0b844511bef69075a7e3b012bf437a163a0812f6801e1464
    claim_bindings:
      - claim_key: CLAIM-325D4EB22241A28E
        requirement_id: REQ-git-hook-print-formats
        fact_id: FACT-git-hook-print-formats
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - husky
            - lefthook
            - pre-commit
            - shell
---
Proves that a Kibi hook command print format shall be shell, lefthook, husky or pre-commit, against the code Kibi reads at ingest.