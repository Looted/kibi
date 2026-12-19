---
title: One event script passes against every hook runner and both OpenCode entries
status: passing
tags:
  - hooks
origin:
  kind: agent
  recorded_at: '2026-12-17T16:18:16.982Z'
id: TEST-host-matrix-event-script
type: test
priority: must
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-host-matrix-event-script
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-3f71bd56d3519af6c4ab2d1d
    test_id: TEST-host-matrix-event-script
    scope: end_to_end
    outcome: passed
    code_snapshot: ed7f14a1903a1f90dc0e8c4d49d907e7ddf9eb45ab935477578cce39920baf19
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T00:08:58.806Z'
    finished_at: '2026-12-19T00:09:38.471Z'
    artifact_digest: 4551c8228714c428f282a73842648489665874f8709e6d3b208a55e48e1f698f
    contract_hash: 734e977cc0a2473dd1199d02045d110b68a23930d3c86b4617a6244fd5401717
    binding_hash: c5f07bb47b63cd9969ad221520fb7380a3860be5bcb58d37a81ce5fcdc9a353a
    fingerprint: 1118ff049511c49a82134c6fc43b638a269b4f2faf65fe19937d1e50fa519b7a
    fingerprint_components:
      contract: 734e977cc0a2473dd1199d02045d110b68a23930d3c86b4617a6244fd5401717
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
      - symbol_id: SYM-test-host-matrix-event-script
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs one event script against every hook runner and both OpenCode entries, reading host gaps from the capability table.
