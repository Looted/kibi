---
title: Split subject namespace diagnostic tests
status: passing
origin:
  kind: agent
  recorded_at: '2026-12-26T07:16:51.373Z'
id: TEST-kibi-subject-namespace-split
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
    receipt_id: PR-4cfcca7c9da88223d3cfbaa4
    test_id: TEST-kibi-subject-namespace-split
    scope: end_to_end
    outcome: passed
    code_snapshot: 2f74c55194ca5d9f686b06ec07ee326b5af86c85c6481fb327ed0ddc0de086f3
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-27T03:17:57.243Z'
    finished_at: '2026-12-27T03:20:05.620Z'
    artifact_digest: df4c96517ceb9ece486ddceff19f6417aef726656a49cb9c211b88de93b74149
    contract_hash: ff381d1b997f09f0b84401b5c1ff02deb4d82f2ec8959c0e80cee26a3b731f5f
    binding_hash: 969065029b72b6ece47e6c84ccd22b7dbe11bd07036325a0399e1b32e9a21b38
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
packages/core/tests/semantic_quality.plt writes one area both with and without the common subject prefix and reads the finding, and leaves a knowledge base with no majority prefix, one form per area or a retired subject quiet. packages/cli/tests/operations-mutation/mutation/subject-warnings.test.ts covers the same on a subject fact write.