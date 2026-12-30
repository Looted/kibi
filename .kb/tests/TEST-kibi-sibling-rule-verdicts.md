---
title: The route records sibling rule verdicts as files that go stale
status: active
priority: must
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  recorded_at: '2026-12-18T16:36:26.613Z'
tags:
  - commit-gate
  - sibling-rules
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-sibling-rule-verdicts
      target: default
  success_policy: all_required_first_attempt
id: TEST-kibi-sibling-rule-verdicts
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-35b2e783fb12470ef08c88b5
    test_id: TEST-kibi-sibling-rule-verdicts
    scope: end_to_end
    outcome: passed
    code_snapshot: 85789cf8f3865195254440ec1290ba39828ecfde3a7fd0127db79693cec9b424
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T20:25:15.669Z'
    finished_at: '2026-12-30T21:04:47.766Z'
    artifact_digest: eb3b80791a715b0d3a52465531d7dfc1bbdc9336d26b60a26481bd5f983a92cc
    contract_hash: d0bfa81493007bba8541bef48b37d8a7bf704963d0718bd1e94888275f3c8408
    binding_hash: b770533cccb60e32e33e749824e9cfa7c5db71f2ff3771ff5f248ed58a574435
    fingerprint: f9d7199b8f64cb428bf91f65acb6a50df55d651796741d369742ab93d8ef8ad3
    fingerprint_components:
      contract: d0bfa81493007bba8541bef48b37d8a7bf704963d0718bd1e94888275f3c8408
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
      - symbol_id: SYM-test-kibi-sibling-rule-verdicts
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
The route tests call kb_review_firm_edit with sibling_holds and sibling_not_applicable entries against a fixture knowledge base: each verdict writes one file bound to the sibling's statement hash and the symbol's code hash, a dry run writes nothing, and a requirement that is not a sibling, an unlinked symbol, a test that does not cover the symbol, a reason of fewer than six words and a duplicate entry are refused together with nothing written. The impact tests cover the staleness states (missing, statement changed, code changed, test not covering). A false pass would accept a verdict for other code or for an earlier statement.