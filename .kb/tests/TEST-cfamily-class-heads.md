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
    receipt_id: PR-1529e87c852839386a9772d5
    test_id: TEST-cfamily-class-heads
    scope: unit
    outcome: passed
    code_snapshot: d9c5242d568c258170dd89eaed073e9577ed3d6bb1ebc11637c4a3e615640611
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-29T14:11:21.075Z'
    finished_at: '2026-12-29T14:11:23.226Z'
    artifact_digest: 86f20ff300a95910f1c354d23f41d2690cc9a4f0fa2eec012ce1f867e6073dd8
    contract_hash: d052fa2d47882b0f296155fdb4cec11285ab2433aee660fb5e85933b225df1a4
    binding_hash: cde77a97861eeb90c325155ee933797aa13bc35a8cd79a59a129a8bd227a7a59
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