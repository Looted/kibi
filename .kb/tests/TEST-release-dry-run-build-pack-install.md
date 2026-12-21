---
title: The release dry run reports tarball gaps and install warnings
status: active
verification_scope: end_to_end
origin:
  kind: agent
  recorded_at: '2026-12-18T16:05:39.409Z'
id: TEST-release-dry-run-build-pack-install
type: test
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-release-dry-run-build-pack-install
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-5422d53f292866bb10966a31
    test_id: TEST-release-dry-run-build-pack-install
    scope: end_to_end
    outcome: passed
    code_snapshot: cd62a4dd1ba266f7773c45c88a3c5be21daca85acbc8ef62056a5961bf636736
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T20:18:35.505Z'
    finished_at: '2026-12-21T20:25:31.099Z'
    artifact_digest: 5389c1aadf3a10a2e162154180506fd4675e33b45fd4634ae35b872bc0ed2920
    contract_hash: 9fc9f6979815346038526211bf589a3d687b342d7c91d15fbedb641381008c8b
    binding_hash: 937e09c179c861d7cbbb9580bd9fe83979348116e6127e1508b317724019b821
    fingerprint: 4479a27b7ccf0e847b3cd556bf122ed63a3610723a8de1540a6683607a9380b4
    fingerprint_components:
      contract: 9fc9f6979815346038526211bf589a3d687b342d7c91d15fbedb641381008c8b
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
      - symbol_id: SYM-test-release-dry-run-build-pack-install
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the unit tests of the tarball entry-point check, the install-problem classifier and the dry-run orchestration, which stub the clone, the build and the package managers; ci-release-dry-run runs the real thing from a clean clone.
