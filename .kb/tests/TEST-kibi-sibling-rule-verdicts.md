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
    receipt_id: PR-675246091cfedcb8d159b155
    test_id: TEST-kibi-sibling-rule-verdicts
    scope: end_to_end
    outcome: passed
    code_snapshot: 7eaf833f32cb4c9c6502c8bb6bee7adb1dc6c30e22f282c78bcc3927b971b557
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2027-01-02T01:43:30.484Z'
    finished_at: '2027-01-02T02:04:30.756Z'
    artifact_digest: dee3dd19bbd5bf1baa354201cee810737d70777f28ebc31006b51e3a762f93d9
    contract_hash: d0bfa81493007bba8541bef48b37d8a7bf704963d0718bd1e94888275f3c8408
    binding_hash: ff19c4fe480abec4ead62fef92b8caaa3b89c5013562f9cdbe6c7e2d78e18edd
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