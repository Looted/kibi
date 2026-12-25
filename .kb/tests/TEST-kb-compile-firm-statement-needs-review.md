---
title: kb_compile_intent firm statement guard tests
status: passing
priority: should
tags:
  - planning
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-compile-intent-firm-guard-unit
      target: default
    - symbol_id: SYM-test-packed-plan-handle-by-hash
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-11T15:47:21.354Z'
id: TEST-kb-compile-firm-statement-needs-review
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-e09ec7997b1837b4a52a8e04
    test_id: TEST-kb-compile-firm-statement-needs-review
    scope: end_to_end
    outcome: passed
    code_snapshot: 584517195e20496dbf64acfe6ebc1129083328fc1ad25f00ece7407612d9bb5b
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-25T16:36:30.657Z'
    finished_at: '2026-12-25T17:41:38.376Z'
    artifact_digest: b4d87cf9c324903d77837648ba99d6d2ea257fb946e47be0f99c27ad647af1cf
    contract_hash: 32699f049e4cbdc642c1f283c586b3a56d2e21842d05fe7b4d9e67095bc1ce9b
    binding_hash: fde3f11a2a9628d11e06066218dc99e5cfee5960a98dffe8d48c6a8777892569
    fingerprint: 17d9bad635b87a317b65ff766907ee14c8870680e1e0ae13adcb7336bda7bb07
    fingerprint_components:
      contract: 32699f049e4cbdc642c1f283c586b3a56d2e21842d05fe7b4d9e67095bc1ce9b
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
      - symbol_id: SYM-test-compile-intent-firm-guard-unit
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-packed-plan-handle-by-hash
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Unit tests compile updates against a firm requirement (authored firm, firm by origin, statement read from its document): a changed statement returns needs_review with the firm_requirement_change reason and no nextActions, a conflict stays blocked, and an unchanged statement, a default or agent requirement and a closed requirement stay ready. A false pass would be a guard that returned needs_review for every update, so the unchanged and non-firm cases must stay ready.