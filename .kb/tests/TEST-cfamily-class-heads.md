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
    receipt_id: PR-1e62e5231fa37c83e2c2cc99
    test_id: TEST-cfamily-class-heads
    scope: unit
    outcome: passed
    code_snapshot: 3f3f911293af1ab8e370704981490f2a12aea94508bee45900508f1dcc198fe8
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T14:37:18.860Z'
    finished_at: '2026-12-30T14:37:20.820Z'
    artifact_digest: bf7b5cbadaa82cf3ad52e7802a367f080f1217d84b9b4a5513863a5cbb0acccd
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