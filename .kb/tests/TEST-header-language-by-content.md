---
title: A .h header is read as C unless its code shows C++ or Objective-C, and is never left ambiguous
status: passing
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-header-language-tests
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-30T20:16:08.152Z'
id: TEST-header-language-by-content
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-6f2801b9a37a504c1bfdd190
    test_id: TEST-header-language-by-content
    scope: unit
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:13.547Z'
    finished_at: '2026-12-31T21:49:13.512Z'
    artifact_digest: 3162aae5e3fe2d3055c69df7901f7c7a16620d992da0ea2c6433412913eab0b2
    contract_hash: bf4c169e2428ac519edb0c62e57793b60fbf6003f3987c6ff3f0b7557fc1cc50
    binding_hash: 3332bfe9ef05d9b998b67b26539aa367a7045a9b5f586ac2eff5da75b78ddad5
    fingerprint: 1a37ca3fc6a3f2914d121a02927bdf9bf1621db8f214474bcbe98fa1cc8460ee
    fingerprint_components:
      contract: bf4c169e2428ac519edb0c62e57793b60fbf6003f3987c6ff3f0b7557fc1cc50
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
      - symbol_id: SYM-header-language-tests
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
## Context

Classifies plain, C++, Objective-C and Objective-C++ header text with no language named, and checks that no .h header comes back as ambiguous.