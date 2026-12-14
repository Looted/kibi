---
title: kb_check, the staged gate, kb_status and doctor report a quarantined source tests
status: passing
priority: must
tags:
  - sync
  - quarantine
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-check-staged-quarantine-integration
      target: default
    - symbol_id: SYM-test-kibi-source-quarantine-unit
      target: default
    - symbol_id: SYM-test-packed-source-quarantine
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-14T11:13:18.216Z'
id: TEST-kibi-check-source-quarantined
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-824611de842cf6a2325d05e4
    test_id: TEST-kibi-check-source-quarantined
    scope: end_to_end
    outcome: passed
    code_snapshot: 07d8786210971773290963bb8bd4928606cf98ff2731b73737e4501b42df107a
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-14T13:29:39.096Z'
    finished_at: '2026-12-14T13:29:59.368Z'
    artifact_digest: f2e3c3e2240ae90e920d773517721d6577e88adad53cd5cab1ea9100f97ba3b9
    contract_hash: 30eb2863c0f7bc9d8bc64a5662c37dd1255258403040ab1969a76cf2af01455d
    binding_hash: 0d50c2d1532db228dcecad78eef43d0af64b7a10dc6754968dcdfb31215b50db
    fingerprint: f390e46f9c2772bd05bb9db01a9bac17e31ca5048bcac7d5f4df2f31722752ee
    fingerprint_components:
      contract: 30eb2863c0f7bc9d8bc64a5662c37dd1255258403040ab1969a76cf2af01455d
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
      - symbol_id: SYM-test-kibi-check-staged-quarantine-integration
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-kibi-source-quarantine-unit
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-packed-source-quarantine
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Tests quarantine a source and run kibi check and the staged gate: each quarantined source is a blocking source-quarantined violation naming the source, its code and its fix, the staged gate blocks a commit that does not touch it, kb_status reports a stale reason, and kibi doctor lists the source.