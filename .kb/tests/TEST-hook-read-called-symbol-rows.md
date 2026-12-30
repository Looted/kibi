---
title: Read hook rows name the requirements of symbols the code in view calls
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - hooks
  - read-rows
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-hook-read-called-symbol-rows
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-09T22:35:18.509Z'
id: TEST-hook-read-called-symbol-rows
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-78fc34cb72f97bd57b7cc4ff
    test_id: TEST-hook-read-called-symbol-rows
    scope: end_to_end
    outcome: passed
    code_snapshot: 90b93a2eaab00709d1cfd74e18b9569acae3f882bdaf72337239dbe0011e624c
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T11:03:44.509Z'
    finished_at: '2026-12-30T11:45:02.224Z'
    artifact_digest: 011cccd2d3a12a80321499e0e3649f8942e538dc0d0f0cd5cfef71dc55d62aa7
    contract_hash: 3ff1331739a3af0a26c54a168fc1ed2a317fe86c40af62262800823eb682e860
    binding_hash: 01f394326d66d3f969aaf93545c631bdad7c0c96820eb6a1cbb101da9a3755a7
    fingerprint: 7f909b4fbce72a7d2d30b70c610d66b139c5c102927fb40b98839fabb6056159
    fingerprint_components:
      contract: 3ff1331739a3af0a26c54a168fc1ed2a317fe86c40af62262800823eb682e860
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
      - symbol_id: SYM-test-hook-read-called-symbol-rows
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-hook-read-called-symbol-rows: a whole read, a ranged read and a search of a handler show the row with its via symbol and file and the first sentence of its reason, rows of code defined in view come first, and the once-per-session, per-event, session row and session character limits drop what does not fit. A false pass would be a called row shown ahead of an in-view row. Keys of configuration symbols are read as references to the symbol, including through property chains in nested paths, and a key two configuration symbols define names nothing.
