---
title: A real SkillOpt cell runs on the OpenCode host through the CLIs with a stub model
status: passing
priority: should
tags:
  - skillopt
  - opencode
  - e2e
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-skillopt-opencode-host
      target: default
  success_policy: all_required_first_attempt
proof_bindings:
  - symbol_id: SYM-e2e-skillopt-opencode-host
    target: default
    native_id: documentation/tests/e2e/skillopt-opencode-host.e2e.ts::skillopt OpenCode host e2e
origin:
  kind: agent
  ref: 'Operator request 2026-12-08: OpenCode as a third SkillOpt host'
  approved_by: maintainer
  recorded_at: '2026-12-08T21:34:24.345Z'
id: TEST-e2e-skillopt-opencode-host
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-9aadce2bf66d92ee022ca1e0
    test_id: TEST-e2e-skillopt-opencode-host
    scope: end_to_end
    outcome: passed
    code_snapshot: 4e72f98829089461a2cc449ed4281deec3a2f2b443849122c22b97f01f69290e
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-10T18:39:15.621Z'
    finished_at: '2026-12-10T18:39:33.977Z'
    artifact_digest: 620f9bb316608bc9c854b139dde2301272b44a6eb2f88273e54243b3a5e6ab2d
    contract_hash: 9ef95d06ed0e593084547b10bac9f799cf479849fafa0c8192cec257b0a3e39c
    binding_hash: 497bba4984099567009c7f658ebfeb3e1631b05bd11c1f97107120d40f4c6d0c
    fingerprint: 4aca120c247f8ac4f0e82202f01cb1d02db139997dd3643796292e8340d7cad5
    fingerprint_components:
      contract: 9ef95d06ed0e593084547b10bac9f799cf479849fafa0c8192cec257b0a3e39c
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: c0e679d3eac274f1aa6a0b7732eec76bd67e3b1065b6124a6045ac36b11df5be
      producer: 3f1ef45ea6f7a150dff44ba43ea098e729d8dcd4e35f67bb455191a7f38609be
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv:
      - node
      - scripts/run-proof-producer.mjs
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-e2e-skillopt-opencode-host
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
## Context
This runs one real cell, the optimizer step and the host-preflight refusals through the CLIs with a stub opencode executable, so no paid launch is needed. It checks the pinned provider/model, the private config, denied roots, the filtered environment and that no secret reaches the transcript.