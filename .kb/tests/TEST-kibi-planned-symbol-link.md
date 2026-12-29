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
    receipt_id: PR-740575bdd4471f9227b35af8
    test_id: TEST-kibi-planned-symbol-link
    scope: end_to_end
    outcome: passed
    code_snapshot: ddebd7403b9e14298d48c7c1fa277105bdc22b9cef13c64d6b8e0063e37cf5f9
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-29T21:41:29.482Z'
    finished_at: '2026-12-29T21:41:47.921Z'
    artifact_digest: 2799e5c63dba6b64be8c53ca88b62b8e5c85c181e69b90ec4f9eb0650cdf3d79
    contract_hash: e439f3668de6e7e1beb28b09b55a4eee80310e8dcf5c21cda676f8f05dda125a
    binding_hash: 11d28bbb098cd71fdd3418eb47cbe33a36ada194be61163ae2f0dc1233ef8e7f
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
