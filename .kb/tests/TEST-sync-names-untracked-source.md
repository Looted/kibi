---
title: sync, status and kb_search name an authored source git does not track
status: pending
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-untracked-authored-sources
      target: default
    - symbol_id: SYM-test-kibi-source-quarantine-unit
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-17T00:05:06.505Z'
id: TEST-sync-names-untracked-source
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-40f39e79613c25f653faa455
    test_id: TEST-sync-names-untracked-source
    scope: end_to_end
    outcome: passed
    code_snapshot: 5d42a3c4bdb0de68fa92f6754d0e7bcb0a1e40a02287ab00bdb793faff07188c
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-17T03:14:54.367Z'
    finished_at: '2026-12-17T03:14:59.902Z'
    artifact_digest: aa1d00b4cf6acc2abf46ad271954db5d80d410d63f539b4e9ac11a3650a90b2c
    contract_hash: 09a1f7c9d3aef85184a4610f3b52dc5b7f590752ebc2b198dce138ae3ab3d03a
    binding_hash: dd5c845b74fc8e9d4abcbe14e8f2044508ce55583132d6d18d9c555ef77d5e84
    fingerprint: 8944ce27dee2b8889440dcfa820d81e9cf89ace687e22c429fa02c73a8c94c48
    fingerprint_components:
      contract: 09a1f7c9d3aef85184a4610f3b52dc5b7f590752ebc2b198dce138ae3ab3d03a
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
      - symbol_id: SYM-test-untracked-authored-sources
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-kibi-source-quarantine-unit
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves that an authored source git does not track is named by sync, status and kb_search with the git add remedy.