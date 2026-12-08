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
    receipt_id: PR-b83c1889881ccf86732e7828
    test_id: TEST-e2e-skillopt-opencode-host
    scope: end_to_end
    outcome: passed
    code_snapshot: d776a592d9ecd5f22030daa5804eb1ba13893b352b553f744bedd022f433a7b9
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-08T21:39:52.217Z'
    finished_at: '2026-12-08T21:40:06.882Z'
    artifact_digest: 326f13842099ca087421d244047f36f219733bdd098d5f8b509edb7d2c670fa8
    contract_hash: 9ef95d06ed0e593084547b10bac9f799cf479849fafa0c8192cec257b0a3e39c
    binding_hash: 7f2279d1004bfd5fd5b28eebcfb0c1f2cb818ea342437a7476557650279fb7f0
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