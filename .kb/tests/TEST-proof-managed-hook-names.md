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
    receipt_id: PR-eed3f58c6adfcb92aaab0fc4
    test_id: TEST-proof-managed-hook-names
    scope: unit
    outcome: passed
    code_snapshot: efff91d483253856adb79cff64ded835013ea4975677bfffddc8a0f2356a5147
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T19:32:40.755Z'
    finished_at: '2026-12-25T19:33:06.415Z'
    artifact_digest: 811233dfae9a9231e49752a349aef3a8fa7b6193614dc991a4adf3a947affe15
    contract_hash: dfe154dec796f2ddac4947aac656718c46538f8c365f26885bff6acd2036593f
    binding_hash: 682fb92056c811058976f34d6ad24b75db5f7e3c9ca421845a6eed4e29991c45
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