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
    receipt_id: PR-bbd6ce9489cccbfc37b5b7be
    test_id: TEST-proof-external-classifier-operations
    scope: unit
    outcome: passed
    code_snapshot: 430d796303fa58ad89d82e63a1257241b4a2dfddba9d16a10a33efdb6bd16ac9
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T19:56:11.293Z'
    finished_at: '2026-12-30T19:56:11.410Z'
    artifact_digest: d877af471774c11e3460f118abd04d372b07b0dabd19420865eef1ec247af163
    contract_hash: 1afa91981c1e1e55ac3ae7f3262f1f75dabcba7c58c352d609dcde60f1dce3ef
    binding_hash: c6dd99b99504f2a822d4dd6fcc40364d90ca5ae65f55d1bf1e543d5586d67a8a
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