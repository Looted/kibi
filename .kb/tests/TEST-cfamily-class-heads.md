---
title: A C or C++ class with annotation macros in its head is listed under its own name, and no declaration is lost
status: passing
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-cfamily-class-heads-tests
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-27T19:15:35.072Z'
id: TEST-cfamily-class-heads
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-ed6dadfdec9f7912167a6175
    test_id: TEST-cfamily-class-heads
    scope: unit
    outcome: passed
    code_snapshot: ed6195e3bfe4370fa565153ab2285f45aee6866d063d54bf5cdb788035a52f9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T01:54:45.337Z'
    finished_at: '2026-12-31T02:16:45.579Z'
    artifact_digest: f767803eae7ce01dcf58b97815795c976769cf4a68c6281f0088fb33ecb26a38
    contract_hash: d052fa2d47882b0f296155fdb4cec11285ab2433aee660fb5e85933b225df1a4
    binding_hash: cd668d513361d48a23fb7db9997fd4556c0306717bf257a9c39c8f9a20deb42b
    fingerprint: bc3deed05ebf878cc50cb5121aee6dd4e0e523b375bd69bf50ab02d102b0529e
    fingerprint_components:
      contract: d052fa2d47882b0f296155fdb4cec11285ab2433aee660fb5e85933b225df1a4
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
      - symbol_id: SYM-cfamily-class-heads-tests
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
## Context

Reads heads with annotation macros, attributes and qualified names, checks the names listed, the heads left as written, and that a file is read as written where reading past would lose a declaration or its scope.