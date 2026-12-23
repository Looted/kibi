---
title: An external semantic classifier shall load only for kb_semantic_advisor, kb_compile_intent or kb_plan_bootstrap, by an exhaustive proof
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
    - symbol_id: SYM-proof-external-classifier-operations
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-cap-plugin-external-semantic-classifier-operations-2fb73e29
  proves:
    - CLAIM-AC26B2B8712572C7
origin:
  kind: agent
  recorded_at: '2026-10-29T10:31:22.047Z'
id: TEST-proof-external-classifier-operations
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-b2e0eaf07d9df78d14ce4a6c
    test_id: TEST-proof-external-classifier-operations
    scope: unit
    outcome: passed
    code_snapshot: 6a153b49ec3cf5c8a7243fe0bb724df12380cbb2e61b6d251f83d2144257476b
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-22T13:07:06.365Z'
    finished_at: '2026-12-22T13:07:06.564Z'
    artifact_digest: 4d0d7ad52160951ddec83c4008557c6126857881f39a2253fd6de46e287e0c14
    contract_hash: 1afa91981c1e1e55ac3ae7f3262f1f75dabcba7c58c352d609dcde60f1dce3ef
    binding_hash: e06c8ac0c6b4097357cf20b859e886964aa09358fb7acb73dddc1d3eb966d48d
    fingerprint: d09b2814bf04e337762f7d12beacb4aef7988a7fa46b8298d3d71fef1295dc7c
    fingerprint_components:
      contract: 1afa91981c1e1e55ac3ae7f3262f1f75dabcba7c58c352d609dcde60f1dce3ef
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
      - symbol_id: SYM-proof-external-classifier-operations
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
      test_id: TEST-proof-external-classifier-operations
      domain:
        symbol_id: SYM-cap-plugin-external-semantic-classifier-operations-2fb73e29
        members:
          - kb_semantic_advisor
          - kb_compile_intent
          - kb_plan_bootstrap
      results:
        - member: kb_semantic_advisor
          outcome: passed
        - member: kb_compile_intent
          outcome: passed
        - member: kb_plan_bootstrap
          outcome: passed
    certificate_digest: a133fba861c24a25d6711cef43486a1ca3960db9dce4d790a3d4af45d50bea97
    claim_bindings:
      - claim_key: CLAIM-AC26B2B8712572C7
        requirement_id: REQ-capability-plugin-vocabulary-v2
        fact_id: FACT-external-classifier-operations-v2
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - kb_compile_intent
            - kb_plan_bootstrap
            - kb_semantic_advisor
---
Proves that an external semantic classifier shall load only for kb_semantic_advisor or kb_compile_intent, against the code Kibi reads at ingest.