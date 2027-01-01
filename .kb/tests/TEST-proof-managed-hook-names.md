---
title: A Kibi-managed git hook shall be post-checkout, post-merge, post-rewrite, pre-commit, pre-merge-commit or pre-push, by an exhaustive proof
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
    - symbol_id: SYM-proof-managed-hook-names
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-init-helpers-managed-hook-names
  proves:
    - CLAIM-4F9B9F095F103D8B
origin:
  kind: agent
  recorded_at: '2026-10-28T22:40:45.471Z'
id: TEST-proof-managed-hook-names
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-bdcd9ac25fa431cf06d3162c
    test_id: TEST-proof-managed-hook-names
    scope: unit
    outcome: passed
    code_snapshot: 95cf0ae8ed48a0ee9f562e34fa6741a5d9486ac236fdc198a0a6dfae99f3954b
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T09:51:05.185Z'
    finished_at: '2027-01-01T09:51:11.859Z'
    artifact_digest: d8d18164b85fb5c18b38b883318ece2826beb9215153978744fda53ff8972f27
    contract_hash: dfe154dec796f2ddac4947aac656718c46538f8c365f26885bff6acd2036593f
    binding_hash: 10a78edf914fa63bf35f554b18d92cbfd20a2410cb2fdd9287c18cfa46fd9b6c
    fingerprint: f901d1fec0e49a0a88f3f5fd7cab03212082bd2dbd813afbe5027053f7ee92a9
    fingerprint_components:
      contract: dfe154dec796f2ddac4947aac656718c46538f8c365f26885bff6acd2036593f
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
      - symbol_id: SYM-proof-managed-hook-names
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
      test_id: TEST-proof-managed-hook-names
      domain:
        symbol_id: SYM-init-helpers-managed-hook-names
        members:
          - post-checkout
          - post-merge
          - post-rewrite
          - pre-commit
          - pre-merge-commit
          - pre-push
      results:
        - member: post-checkout
          outcome: passed
        - member: post-merge
          outcome: passed
        - member: post-rewrite
          outcome: passed
        - member: pre-commit
          outcome: passed
        - member: pre-merge-commit
          outcome: passed
        - member: pre-push
          outcome: passed
    certificate_digest: 092d83f99d85b1dd2abcd642ccfa6378c69999345a5f7062f36c2dd9a58bef3a
    claim_bindings:
      - claim_key: CLAIM-4F9B9F095F103D8B
        requirement_id: REQ-git-hook-managed-names
        fact_id: FACT-managed-hook-names
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - post-checkout
            - post-merge
            - post-rewrite
            - pre-commit
            - pre-merge-commit
            - pre-push
---
Proves that a Kibi-managed git hook shall be post-checkout, post-merge, post-rewrite or pre-commit, against the code Kibi reads at ingest.