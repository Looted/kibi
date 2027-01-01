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
    receipt_id: PR-44ec470f40bfa22c8358c3c5
    test_id: TEST-supersede-reason-carried-or-dropped
    scope: end_to_end
    outcome: passed
    code_snapshot: d1a85542a5c624c2671bd7fe16ba5902a7d57c93b29381ca5441e8a1610ac97b
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T04:46:58.363Z'
    finished_at: '2027-01-01T06:04:39.235Z'
    artifact_digest: c4a0157b7510c743422cad870417f6acdc632b0ac29e41122d8ae37c18f0cce8
    contract_hash: e1b6a1abb2e48e00239c2918032c6100a4c51dce29136c61cb22d0c08c25ab29
    binding_hash: 24c7f61a6ccf4568c4d54c265e6c5e7918216f199300c77e0f7eef4768d0a9f4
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
