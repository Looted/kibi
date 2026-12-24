---
title: Sync, check, the commit gate, query and search at awkward file names, paths, locales and file states
status: pending
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  recorded_at: '2026-12-18T12:58:43.332Z'
id: TEST-awkward-dimensions-consumer
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-awkward-dimensions-seed-canvas
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-82711613507d50cfc67b7212
    test_id: TEST-awkward-dimensions-consumer
    scope: end_to_end
    outcome: passed
    code_snapshot: 791dbc6e4f0a481374af1fa1143cc56179bb06dc1ad9de73e9e4305928be088b
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-24T08:12:45.555Z'
    finished_at: '2026-12-24T08:15:30.361Z'
    artifact_digest: 42c4791f3dd7ce75b27e9955d3a582bd5927ab8652a083e2b09d37cd2ca523d6
    contract_hash: c1c3b03309313b8ea25fa23130961fe1ccfeedeb1ef9c19789b6663606bbf308
    binding_hash: f450fa1d648458ceff5b707602fbdb128389f765acdeb123066b9b0f782d1d8d
    fingerprint: 1e43f5f4307569d0f249ecee6975ee40873da975fae4eecd93e38943fb30a333
    fingerprint_components:
      contract: c1c3b03309313b8ea25fa23130961fe1ccfeedeb1ef9c19789b6663606bbf308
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
      - symbol_id: SYM-test-awkward-dimensions-seed-canvas
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the same flows through the built CLI with document file names that differ from their ids, a path spelled in every form, a non-ASCII source file under every locale, and an untracked, quarantined or directory-replaced file; the verdicts equal the conventional ones. Test: packages/cli/tests/consumer/awkward-dimensions.test.ts.