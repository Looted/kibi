---
title: The schema 21 upgrade rewrites nothing and warns that older releases drop rests_on
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - migration
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-schema-21-rests-on
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-08T18:32:28.744Z'
id: TEST-kibi-schema-21-rests-on
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-5e810827576cc2bef6d78105
    test_id: TEST-kibi-schema-21-rests-on
    scope: end_to_end
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:08:00.753Z'
    finished_at: '2026-12-30T23:03:26.112Z'
    artifact_digest: ef24549fe00f1899dc82cf57f6b971af39e990a87b66fec4ef718d0a69d94190
    contract_hash: da62327e2d0a5c275a4e982a635d83fea0a4c2bf6ae0e7d068c35da30e8c96ec
    binding_hash: c02d980fbb152b082ffdcd55cc525d86cb8d6f0bc154c01e782378dec6331da6
    fingerprint: 1278ac7f58d975cb262f1b672d14fa46666ea2bc915ea0701ff147f1ed0e5fc9
    fingerprint_components:
      contract: da62327e2d0a5c275a4e982a635d83fea0a4c2bf6ae0e7d068c35da30e8c96ec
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
      - symbol_id: SYM-test-kibi-schema-21-rests-on
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-kibi-schema-21-rests-on: the schema 21 note says what rests_on is for and ends with Nothing is written, it is printed after the level note in both the dry run and the apply, and the step list ends with assumptions-v21.