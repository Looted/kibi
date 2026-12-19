---
title: Resolver, package metadata, and launch environment controls
status: passing
verification_scope: end_to_end
verification_perspective: internal
tags:
  - prolog
  - bundle
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-prolog-bundled-runtime
      target: default
  success_policy: all_required_first_attempt
id: TEST-prolog-bundled-runtime
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-7a280376bd1a0bbd0518e028
    test_id: TEST-prolog-bundled-runtime
    scope: end_to_end
    outcome: passed
    code_snapshot: c217882fe2e2e4ff604c64a3440b7319e1dd16621f84f9808dfd38a83496500e
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T13:55:39.403Z'
    finished_at: '2026-12-19T14:52:09.761Z'
    artifact_digest: e766399e81e9446fee8fb18eaeabe516fbe60bab51a9befa8dc30fec9a264db5
    contract_hash: 491923387cac8ea18a94d9b738c0bf8838c21f773762bb7a520896a604aff83e
    binding_hash: ace2eb71799601d94384a65e8d358f4448ba153b0f88f2607362b57cb6e0f481
    fingerprint: 624776195c4301e4cf1a3285b2aa0b7a02619f1e28fa8b9075ffe7751f3b650f
    fingerprint_components:
      contract: 491923387cac8ea18a94d9b738c0bf8838c21f773762bb7a520896a604aff83e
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
      - symbol_id: SYM-test-prolog-bundled-runtime
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
origin:
  kind: migration
  ref: 'kibi migrate v5->v6 Maintainer decision, 2026-11-11, approving the entity context recovered from history in the KB gold-standard review (context batch 4): "Ok"'
  recorded_at: '2026-10-04T01:17:15.284Z'
---


## Context
This checks the resolver, the platform package metadata (`os`, `cpu`, `libc`, no install scripts) and the launch environment, which must set `SWI_HOME_DIR` for a bundle.
