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
    receipt_id: PR-40c294c4f9bbd2207871ce9e
    test_id: TEST-property-alignment-capability
    scope: end_to_end
    outcome: passed
    code_snapshot: 64a062107979b17e36965dc907f9940d433b62428f04561a2ea9bbd5fce16089
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-24T04:45:34.271Z'
    finished_at: '2026-12-24T05:05:38.551Z'
    artifact_digest: 6dcae24450e9309c059eab966fba271a767424beae93207a08cd95f623c82cde
    contract_hash: a7576128227579a2a2c980a07d506df01001a9f18442ada646ce0f2004620921
    binding_hash: fd181f665a508609cb3e3d8df50440512537ab52b491778b517b8b78eae01702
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