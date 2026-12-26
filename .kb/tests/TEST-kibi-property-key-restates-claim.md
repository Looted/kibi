---
title: Restating property key diagnostic tests
status: passing
origin:
  kind: agent
  recorded_at: '2026-12-26T07:16:53.397Z'
id: TEST-kibi-property-key-restates-claim
type: test
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-grounded-subjects
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-9a00a322af6e4299f3d63770
    test_id: TEST-kibi-property-key-restates-claim
    scope: end_to_end
    outcome: passed
    code_snapshot: e4e955e713480ac8ecafd1898f1808b50cf486378738d58e0a7ceb39933005e4
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-26T09:10:02.063Z'
    finished_at: '2026-12-26T09:10:29.763Z'
    artifact_digest: 2fcf7fbb5782ba82e86e6fdb0e3f2dd753151d34aabef44044cec0a5f2daa054
    contract_hash: ff381d1b997f09f0b84401b5c1ff02deb4d82f2ec8959c0e80cee26a3b731f5f
    binding_hash: 6915b875c51db4a4d376fa0465fd72c68d6e461212dd2049b813060e5968314b
    fingerprint: 0e2611ca45ec48109f97450eb5393c76c3d5f37938aa7b0e1dc80845494a749d
    fingerprint_components:
      contract: ff381d1b997f09f0b84401b5c1ff02deb4d82f2ec8959c0e80cee26a3b731f5f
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
      - symbol_id: SYM-test-kibi-grounded-subjects
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
packages/core/tests/semantic_quality.plt reads the finding for a grounded seven-word property key and none for a six-word or ungrounded one. packages/cli/tests/operations-mutation/mutation/subject-warnings.test.ts covers the warning on a fact write.