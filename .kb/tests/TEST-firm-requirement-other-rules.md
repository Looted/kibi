---
title: A result that shows a firm requirement lists the other requirements on its code path
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - firmness
  - search
  - hooks
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-firm-requirement-other-rules
      target: default
    - symbol_id: SYM-test-firm-requirement-other-rules-ranking
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-10T16:27:55.467Z'
id: TEST-firm-requirement-other-rules
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f68e08bd872c8052ba3ab9da
    test_id: TEST-firm-requirement-other-rules
    scope: end_to_end
    outcome: passed
    code_snapshot: dc9630b3a32837f5c8b4a7c8d0a7c7609238dabdb2cef493e58366942aff62c1
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-16T16:14:31.242Z'
    finished_at: '2026-12-16T16:29:25.476Z'
    artifact_digest: e5f985b96ff39e8bf432d8c3fe2c960f714804c651fa6e5caf7c8bd2c20f4593
    contract_hash: 964c27f550bfbb4db9edab94d47837a189b6795c3b1bcf5d7d0f3b786416ce0b
    binding_hash: b8fcdb86566211bcf18f75bedde7d93645cb150e05645eabe189e3025243f759
    fingerprint: a2f7a16d7b09c3fec92b253c85fba9d0a3bbcb77c5e55eb9fa3f7a9ea9f0e6e8
    fingerprint_components:
      contract: 964c27f550bfbb4db9edab94d47837a189b6795c3b1bcf5d7d0f3b786416ce0b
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
      - symbol_id: SYM-test-firm-requirement-other-rules
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-firm-requirement-other-rules-ranking
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-firm-requirement-other-rules-on-code-path in two layers. The ranking suite builds the code path from a symbol index: requirements of the same file, requirements of a symbol the firm requirement's code calls (and of a setting it reads), retired ones left out, at most five, firm ones first, a row that does not fit the character budget shortened and then dropped, a requirement with no recorded reason saying so. The result suite runs kb_query, kb_search and kb_review_firm_edit over a throwaway workspace: a firm requirement with others carries the listing, the structured otherRules and the one ask_person next action; one with none, or a first result that is not firm, carries nothing; eight others give five; long statements and reasons stay in the budget.

Assumes the knowledge index is read from .kb/symbols.yaml and the requirement documents from .kb/requirements, as the hooks read them. A false pass would be a listing built from the wrong file or one that includes the firm requirement itself.
