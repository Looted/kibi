---
title: A replacement carries or drops the reason of what it replaces
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - reason
  - supersede
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-supersede-reason-carried-or-dropped
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-15T16:34:06.917Z'
id: TEST-supersede-reason-carried-or-dropped
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-ed07e434675391107840680a
    test_id: TEST-supersede-reason-carried-or-dropped
    scope: end_to_end
    outcome: passed
    code_snapshot: 57b80fe0b8e3c58ad04b41e8c0c438236eaad9baef427dc72433e28e536f5339
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T17:39:25.944Z'
    finished_at: '2026-12-29T18:19:03.044Z'
    artifact_digest: 99a2954f08a2815b512c0a86ee7c90e7d5fb28f24377eae09ce6ba5cfd7577c2
    contract_hash: e1b6a1abb2e48e00239c2918032c6100a4c51dce29136c61cb22d0c08c25ab29
    binding_hash: 60b1d3fb03f0e18e3def97f1a8cc541546a044bb69a00c22b36504249cc43c18
    fingerprint: 52af5bf062f89a6d86aa51f7a0970c5c00b629377e63a6ae435f414b910bb932
    fingerprint_components:
      contract: e1b6a1abb2e48e00239c2918032c6100a4c51dce29136c61cb22d0c08c25ab29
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
      - symbol_id: SYM-test-supersede-reason-carried-or-dropped
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-supersede-reason-carried-or-dropped: kb_upsert and kb_record refuse a supersede whose reason neither carries the earlier reason nor cites the words that drop it, and accept one that does either.
