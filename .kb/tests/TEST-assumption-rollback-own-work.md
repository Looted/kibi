---
title: 'Consumer test: what an assumption is accepted on and how it is undone'
status: active
verification_scope: end_to_end
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-assumption-rollback-flow
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-30T07:37:04.655Z'
id: TEST-assumption-rollback-own-work
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-04618a2a120e81710fabec95
    test_id: TEST-assumption-rollback-own-work
    scope: end_to_end
    outcome: passed
    code_snapshot: 52efcf47fd30d0a5e60caff953bcfc80de24cb5046ba2620b784c59fa7853f85
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T22:05:34.362Z'
    finished_at: '2026-12-31T22:13:51.216Z'
    artifact_digest: b8eb98ac1e184760ac577226540e147c8e424b28a6d197eebb77e4d5371f6b0c
    contract_hash: b040e1eb90bcdeacf6fc0983961c2cb491d9df106efaf77262fc60885d75cdb4
    binding_hash: c87dc6155e8befb08ff3d70c4f8c5af59eda34e141ba7b38fb4aa5dda9297082
    fingerprint: 79544b8dd8536d2cd5bcda9c30a08730ff6449143171ecc46d70dfbe15faf877
    fingerprint_components:
      contract: b040e1eb90bcdeacf6fc0983961c2cb491d9df106efaf77262fc60885d75cdb4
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
      - symbol_id: SYM-test-assumption-rollback-flow
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs packages/cli/tests/consumer/assumption-rollback-flow.test.ts, which drives kb_review_firm_edit, kibi check, kb_search and the Claude edit hook in temporary repositories and runs the roll-back commands they print. It would pass falsely if no assumption were recorded.