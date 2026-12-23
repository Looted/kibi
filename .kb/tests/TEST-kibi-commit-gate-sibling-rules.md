---
title: The commit gate asks a verdict on each sibling rule of new code
status: active
priority: must
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  recorded_at: '2026-12-18T15:01:56.895Z'
tags:
  - commit-gate
  - sibling-rules
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-commit-gate-sibling-rules
      target: default
  success_policy: all_required_first_attempt
id: TEST-kibi-commit-gate-sibling-rules
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-c7851ab5b2f0432d13ecbec1
    test_id: TEST-kibi-commit-gate-sibling-rules
    scope: end_to_end
    outcome: passed
    code_snapshot: 16828587773ef8258bd1f98f96a43b8d8396ced635fcf25c4500463293bbec1b
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-23T18:44:43.743Z'
    finished_at: '2026-12-23T18:54:51.893Z'
    artifact_digest: 8c53a5d8786cda1bbd7ad262bf6709d6fe8b07f0eb979cf9300fb29804fb279f
    contract_hash: b1c2ff3e4b57e5d0990c255c4a4c7f09681f87cc1f80417e6a6cabe530fc22ca
    binding_hash: aea3244332bd1d409f8ecb18dd00c13fe2fe4987d3ce414a60f4639de311d661
    fingerprint: e4346279f41ecea5106bdab465549cf79f4c1ab9bcc1faa729f33b6f289702f6
    fingerprint_components:
      contract: b1c2ff3e4b57e5d0990c255c4a4c7f09681f87cc1f80417e6a6cabe530fc22ca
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
      - symbol_id: SYM-test-kibi-commit-gate-sibling-rules
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
The consumer test stages a change in a fresh repository that links a new symbol to a requirement while two other requirements share its subject, and runs kibi check --staged: it must report sibling_rule_unreviewed with both siblings and the exact kb_review_firm_edit input, refuse a reason of fewer than six words and a test that does not cover the symbol, accept sibling_holds and sibling_not_applicable verdicts, and report the verdicts stale once the symbol's source changes. It also judges a symbol added with a retired status, and one a later change revives, at the staged and the range level. The unit tests cover the subject rule (narrow and broad subjects, closed requirements still listed, retired and superseded ones not), the staleness states and the pull request range check. A false pass would let a verdict for other source, or one recorded before the requirement changed, clear the gate.