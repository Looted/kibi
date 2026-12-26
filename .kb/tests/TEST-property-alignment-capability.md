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
    receipt_id: PR-f06feec9323c2949c67d0aaa
    test_id: TEST-property-alignment-capability
    scope: end_to_end
    outcome: passed
    code_snapshot: 6eab86fcd24320ce7de4d7a6584dab996ebaa66f30fe1a195f305d53faeff37e
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-26T01:16:02.345Z'
    finished_at: '2026-12-26T02:07:34.273Z'
    artifact_digest: 13959864c888d4bf1fb15e51fcda17e1ecbf8e94b7258d234483aa778c6abfb8
    contract_hash: a7576128227579a2a2c980a07d506df01001a9f18442ada646ce0f2004620921
    binding_hash: 611e915d9b5e9bc03b10d3ac68af0c039cc72c11bbe31c6c77f21f79a0c1f4ae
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