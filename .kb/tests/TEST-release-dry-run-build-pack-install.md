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
    receipt_id: PR-8c6cd2a5c3a3d7bf7c3d0565
    test_id: TEST-release-dry-run-build-pack-install
    scope: end_to_end
    outcome: passed
    code_snapshot: 11bca135c392988ddd8a37814ee0ef6b543fc259222bd0fba9b872a401741d11
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-18T16:22:25.127Z'
    finished_at: '2026-12-18T16:22:25.351Z'
    artifact_digest: e10fdf165155ce4164257ab3e93b2eab9e2708be23ff2bcd8a4feb9e77919279
    contract_hash: 9fc9f6979815346038526211bf589a3d687b342d7c91d15fbedb641381008c8b
    binding_hash: 6627e65412274203b430ed76cb517827df4b81e91decdcf530d5974447ea6d38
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
