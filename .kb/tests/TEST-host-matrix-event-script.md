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
    receipt_id: PR-9128f0a418732f5298b98467
    test_id: TEST-host-matrix-event-script
    scope: end_to_end
    outcome: passed
    code_snapshot: 6232ec16650549f2cd88cafea13b6a0d7a9d5fcfa52506769cbafb0f0bdc35dd
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-17T17:16:21.435Z'
    finished_at: '2026-12-17T17:16:48.369Z'
    artifact_digest: 92d5825be09cb245b2bd4a62f0ad77fe84c7299fbf27bbe47f510f43e27878fa
    contract_hash: 734e977cc0a2473dd1199d02045d110b68a23930d3c86b4617a6244fd5401717
    binding_hash: 4d5085405369e74fe84dc53d0d5f38af2258b5bd33a326ec5af45fd0a7d0c963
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
