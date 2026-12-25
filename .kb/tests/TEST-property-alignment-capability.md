---
title: Property alignment SDK validation and host composition integration tests
status: passing
verification_scope: end_to_end
tags:
  - plugins
  - modeling
  - property-alignment
origin:
  kind: agent
  recorded_at: '2026-12-21T22:21:06.106Z'
id: TEST-property-alignment-capability
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-property-alignment-capability
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-82996a1e80739f0c6c1fa7f5
    test_id: TEST-property-alignment-capability
    scope: end_to_end
    outcome: passed
    code_snapshot: e73062dfb2ef9aec096c213440636ab1e1a68a76c623a8c3d2c20b0b11de5ad6
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T04:46:19.693Z'
    finished_at: '2026-12-25T05:08:04.930Z'
    artifact_digest: 8a67ca748043080bb394bb45e5c50507b64798f75e91cc5eadb3a8c43a09b4b3
    contract_hash: a7576128227579a2a2c980a07d506df01001a9f18442ada646ce0f2004620921
    binding_hash: 9f286d1c6a73a36ff666e659d7e16a311a2808ef90477e27dce7be7c900cf91d
    fingerprint: 022460b4255004c5251d6467fa7b3868efd9dafb8a5e8ec1f09606b75bc7d16d
    fingerprint_components:
      contract: a7576128227579a2a2c980a07d506df01001a9f18442ada646ce0f2004620921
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
      - symbol_id: SYM-test-property-alignment-capability
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
## Context

End-to-end validation and host composition test suite (`packages/plugin-sdk/tests/property-alignment.test.ts` and `packages/cli/tests/plugins/property-alignment-host.test.ts`) verifying `kibi.property-alignment.v1`.