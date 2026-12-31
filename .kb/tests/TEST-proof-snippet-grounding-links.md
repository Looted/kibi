---
title: A snippet grounding link shall be constrains, requires_property, requires_predicate or requires_rule, by an exhaustive proof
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
    - symbol_id: SYM-proof-snippet-grounding-links
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-agent-core-snippets-grounding-link-types
  proves:
    - CLAIM-128DF93CAB36C7E3
origin:
  kind: agent
  recorded_at: '2026-10-29T16:31:58.361Z'
id: TEST-proof-snippet-grounding-links
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-e67a42e380e1c0f194ca777a
    test_id: TEST-proof-snippet-grounding-links
    scope: unit
    outcome: passed
    code_snapshot: 4b14ec9098f7ee345c693d525016ffea86677d9635a53e2fbf207bbd7457c187
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T15:18:11.732Z'
    finished_at: '2026-12-31T15:18:11.851Z'
    artifact_digest: 6e2744c9e166da3ca399f272548b12af066743ae98315612f4b37bf215a918ca
    contract_hash: 3f70b58bfdecdd161d8adff9dbb74b9cf977927e87342eed5cd8d4940b945435
    binding_hash: 6c58822c617667213efeec348ffb946308d19934f58f116d9486f1ef6b34a198
    fingerprint: 158c5bb34296e1de5b63eb46823d4cf85ba3b6a734007c51f4f0ea8b37b3bcba
    fingerprint_components:
      contract: 3f70b58bfdecdd161d8adff9dbb74b9cf977927e87342eed5cd8d4940b945435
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
      - symbol_id: SYM-proof-snippet-grounding-links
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
      test_id: TEST-proof-snippet-grounding-links
      domain:
        symbol_id: SYM-agent-core-snippets-grounding-link-types
        members:
          - constrains
          - requires_property
          - requires_predicate
          - requires_rule
      results:
        - member: constrains
          outcome: passed
        - member: requires_property
          outcome: passed
        - member: requires_predicate
          outcome: passed
        - member: requires_rule
          outcome: passed
    certificate_digest: e07a9fe64c2639541fae98fa8a3be16d67020a978923a5710526ac5f70517041
    claim_bindings:
      - claim_key: CLAIM-128DF93CAB36C7E3
        requirement_id: REQ-agent-core-hook-limits
        fact_id: FACT-snippet-grounding-links
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - constrains
            - requires_predicate
            - requires_property
            - requires_rule
---
Proves that a snippet grounding link shall be constrains, requires_property, requires_predicate or requires_rule, against the code Kibi reads at ingest.