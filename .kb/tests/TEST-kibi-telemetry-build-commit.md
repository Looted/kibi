---
title: Telemetry events carry the packed build commit or null
status: active
origin:
  kind: agent
  recorded_at: '2027-01-01T00:39:04.254Z'
id: TEST-kibi-telemetry-build-commit
type: test
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-telemetry-build-commit
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-7296e99c288d87b9933f8a2c
    test_id: TEST-kibi-telemetry-build-commit
    scope: end_to_end
    outcome: passed
    code_snapshot: f58b163f8fc1c0ed23f9eaab6e88a6ba4c8a7c71810fb75c409028ba82922ba7
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T11:29:58.029Z'
    finished_at: '2027-01-01T11:35:03.439Z'
    artifact_digest: aa174197b78dca986c0d4d4c6371706304d896a3f2a1cfc1488ff7f6148f7fed
    contract_hash: cea9a522bb77d0b5ace71958c62e9aa35c423709a8cb956e9c348fcbffd9b0bc
    binding_hash: 04875cfd55beeb7025627a32c9c7c97e5339ff925fa242064d4cb8004737b13a
    fingerprint: 2df41614d316618b12bddc9a5d4419d766b578818028a0402be5da70440dbcdd
    fingerprint_components:
      contract: cea9a522bb77d0b5ace71958c62e9aa35c423709a8cb956e9c348fcbffd9b0bc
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
      - symbol_id: SYM-test-kibi-telemetry-build-commit
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Packs agent-core with real Git and npm, sends an event from the installed package and asserts its build_commit is the packing commit, null for an unpacked build inside another repository, and absent from a package that sends no telemetry. Also reads stamped, unstamped and foreign manifests.