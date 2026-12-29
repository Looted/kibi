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
    receipt_id: PR-39ffc465f10f1108d5aac287
    test_id: TEST-sync-names-untracked-source
    scope: end_to_end
    outcome: passed
    code_snapshot: e5ac908dd572427141d932aba8ecc96f01ed5ca5863978db35e2b47e32f356d0
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T18:41:24.345Z'
    finished_at: '2026-12-29T19:03:22.235Z'
    artifact_digest: fd79094cfb26ea3ec38ca232734a657e6fdb92993a566bf8c4db37ae0d09221e
    contract_hash: 09a1f7c9d3aef85184a4610f3b52dc5b7f590752ebc2b198dce138ae3ab3d03a
    binding_hash: 38e75ce259e6876484dbed92afb1e8b2bb144dcf35b1f63068ded6573c6bdba7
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