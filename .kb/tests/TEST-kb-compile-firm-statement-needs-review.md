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
    receipt_id: PR-d8bc8aff161c977325e2ee57
    test_id: TEST-kb-compile-firm-statement-needs-review
    scope: end_to_end
    outcome: passed
    code_snapshot: 64a062107979b17e36965dc907f9940d433b62428f04561a2ea9bbd5fce16089
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-24T04:45:34.271Z'
    finished_at: '2026-12-24T05:05:38.551Z'
    artifact_digest: 6dcae24450e9309c059eab966fba271a767424beae93207a08cd95f623c82cde
    contract_hash: 32699f049e4cbdc642c1f283c586b3a56d2e21842d05fe7b4d9e67095bc1ce9b
    binding_hash: 0e6a21b4e45e40e8541ce95dacc598781493af7ce1eec52536793f8600bbc03e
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