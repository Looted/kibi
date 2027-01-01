---
title: Planned links wait only for unwritten declarations
status: pending
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-planned-symbol-link
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-29T21:11:49.577Z'
id: TEST-kibi-planned-symbol-link
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-0d29acb25da868603f249c5f
    test_id: TEST-kibi-planned-symbol-link
    scope: end_to_end
    outcome: passed
    code_snapshot: bcf4c6b75755428183c8d500b01d6cbccdf7737d7a15379c51431de719b02051
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T23:12:08.761Z'
    finished_at: '2026-12-31T23:45:04.893Z'
    artifact_digest: a90ec3e961ab46ce30dac8eccec00b9e88327b0916e935f145ac3c7aab43757f
    contract_hash: e439f3668de6e7e1beb28b09b55a4eee80310e8dcf5c21cda676f8f05dda125a
    binding_hash: 88f14ba25913cede592a2aab7acaba37ccaa281e2d9e1f7dd573283c99a72032
    fingerprint: 7def8decc95cf20c6677693ad357435459797fca53d1e2af84b61770d94c7d4f
    fingerprint_components:
      contract: e439f3668de6e7e1beb28b09b55a4eee80310e8dcf5c21cda676f8f05dda125a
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
      - symbol_id: SYM-test-kibi-planned-symbol-link
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
packages/cli/tests/consumer/planned-implemented-by.test.ts drives the built kibi binary: refused planned entries, the retry kb_record offers, the warning of a planned write, and promotion by kibi sync --refresh-symbol-coordinates, not by a plain sync or a text match.
