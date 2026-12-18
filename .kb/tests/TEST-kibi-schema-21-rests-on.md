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
    receipt_id: PR-93dc6b3a727590721b104ba3
    test_id: TEST-kibi-schema-21-rests-on
    scope: end_to_end
    outcome: passed
    code_snapshot: 313f5e7d812d76f5837c34ab74ca389b28af2dd15144876e7cd3406de1bedee5
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-18T19:37:18.920Z'
    finished_at: '2026-12-18T19:51:13.992Z'
    artifact_digest: 4944111fdb7fd79377ed8d24636c4be9eccfde4c3c12bb55d2cdbf59f60b9cc3
    contract_hash: da62327e2d0a5c275a4e982a635d83fea0a4c2bf6ae0e7d068c35da30e8c96ec
    binding_hash: 05454d21fd831360aa9b77b0e13cf936f2d51859b378e58f6e4860f5e6a41aee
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