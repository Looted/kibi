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
    receipt_id: PR-aa33a93b578ca6aad0b15726
    test_id: TEST-kibi-sibling-rule-verdicts
    scope: end_to_end
    outcome: passed
    code_snapshot: 8c35ea44c0561d477dd8e2ed81e331adf0cad123d0dc611acfbaf5dbdbe73437
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-20T00:08:00.665Z'
    finished_at: '2026-12-20T00:24:56.630Z'
    artifact_digest: 01c74506eebf86c77f72aa2f9662264a77451946282268e36821cedd35062b6f
    contract_hash: d0bfa81493007bba8541bef48b37d8a7bf704963d0718bd1e94888275f3c8408
    binding_hash: e2d1ce6d5095684d435142309a98e17e127cef6d19bb2cfcba774f89d3187e59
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