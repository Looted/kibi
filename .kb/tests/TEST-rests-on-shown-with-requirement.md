---
title: Cards, answers and hook rows show what a requirement rests on
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - capture
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-rests-on-shown-with-requirement
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-08T17:24:18.580Z'
id: TEST-rests-on-shown-with-requirement
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-732dbd07ef7d678295a80766
    test_id: TEST-rests-on-shown-with-requirement
    scope: end_to_end
    outcome: passed
    code_snapshot: 5c7fb107db84cea6481f8e1b4bdd34b15ab962dc9f5992a5c9312461db51a92a
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-14T17:01:36.989Z'
    finished_at: '2026-12-14T17:01:37.295Z'
    artifact_digest: 992583eb541cea0753b7fa4eac38fc87b77479205c8381ca6cbca0909b1bce29
    contract_hash: 84adbad28ccd6cf886f557694f16074db9dc027d66f991cafd7eedf6fd90c000
    binding_hash: 6346f48cf97ff9e112bac0d41183731982f14c55ceac70f5f7cb22a11ad07fa8
    fingerprint: a314a7a117e46643901ebc556cfdab7804fd8411498d74dafce14419cff80e6b
    fingerprint_components:
      contract: 84adbad28ccd6cf886f557694f16074db9dc027d66f991cafd7eedf6fd90c000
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
      - symbol_id: SYM-test-rests-on-shown-with-requirement
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-rests-on-shown-with-requirement: the retrieval card adds a rests on line for a current requirement only, the summary reads rests_on as a block or flow list and the hook row names two assumptions and counts the rest, and the kb_search answer reads rests_on with each governing requirement.