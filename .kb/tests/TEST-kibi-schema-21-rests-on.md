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
    receipt_id: PR-815d6438eb2061ffce76f7e4
    test_id: TEST-kibi-schema-21-rests-on
    scope: end_to_end
    outcome: passed
    code_snapshot: 6880767f3a9ff941e53079b8f3b55e0250532fcb901243106ef0dc773317fcf4
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-14T10:09:42.855Z'
    finished_at: '2026-12-14T10:09:45.666Z'
    artifact_digest: b61663caf6e7b6de187d70a59303520ed154cb601003d8b434e75cfab277f012
    contract_hash: da62327e2d0a5c275a4e982a635d83fea0a4c2bf6ae0e7d068c35da30e8c96ec
    binding_hash: b0bf759563540ebe80c7a120d70bbeda850bc0ff43fd7fb4fee111b635a19b4e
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