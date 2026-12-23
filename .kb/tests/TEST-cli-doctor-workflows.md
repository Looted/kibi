---
title: Packed CLI doctor workflow diagnostics
status: passing
tags:
  - cli
  - doctor
  - e2e
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-packed-cli-doctor
      target: default
  success_policy: all_required_first_attempt
id: TEST-cli-doctor-workflows
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-652cfce5e3bc3090f1d07208
    test_id: TEST-cli-doctor-workflows
    scope: end_to_end
    outcome: passed
    code_snapshot: 41118348bf719e2c58d2da73be68ba8611fbcf2e1f632c96f3e11406c76f7c82
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T15:58:08.732Z'
    finished_at: '2026-12-21T16:01:53.227Z'
    artifact_digest: ae7218bd84b5137183930516d4fdee10f5c2c70b9e3b96d0ad32bb1c8572a790
    contract_hash: e92ed821011bba8e755c5b874ed8db80c6d514ff109f21a96823e2d6f4366ddc
    binding_hash: 6ff219351b63667d84c95c7e5e8e2379fea0b5a5a735ecd2e0f8a7cd76f2491f
    fingerprint: c418203058eb1c11804725525899d641d78f32c22bec0f91de340e8c1c7bed5f
    fingerprint_components:
      contract: e92ed821011bba8e755c5b874ed8db80c6d514ff109f21a96823e2d6f4366ddc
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
      - symbol_id: SYM-e2e-packed-cli-doctor
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
origin:
  kind: migration
  ref: 'kibi migrate v5->v6 Maintainer decision, 2026-11-11, approving entity context that was inferred (not recorded in history) in the KB gold-standard review (context batch 9, inferred): "Ok"'
  recorded_at: '2026-10-04T01:17:15.284Z'
---


## Context
Doctor is what users run when an install misbehaves, so it's tested through a packed install, the way users actually get it. Inferred from: its proof step in proof/steps.json and the packed doctor tests.
