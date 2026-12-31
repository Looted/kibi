---
title: Unscoped plugin and grammar pack name tests
status: passing
priority: should
tags:
  - plugins
  - npm-scope
  - config
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-legacy-plugin-names
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-08T10:02:17.797Z'
id: TEST-kibi-legacy-plugin-names
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-ff7373f77a49520adf775110
    test_id: TEST-kibi-legacy-plugin-names
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:24.852Z'
    finished_at: '2026-12-31T21:53:31.444Z'
    artifact_digest: f9d59bd37f37fb31ced8889b553c37b23ce6b1db0c284f08a1f32768bf210592
    contract_hash: 2e14951c10ad8db6ea97327255d17dab2dfc98a4c1c56d588e92771aca501734
    binding_hash: e504aa9e84f6e6dfd7b54b1d770486d1886da3f4500a8821b2346bfd3f921b0b
    fingerprint: a7d42a3a4c4aac137528b9cdd05ccd255492a6d6318fc5b8d2672208b5010320
    fingerprint_components:
      contract: 2e14951c10ad8db6ea97327255d17dab2dfc98a4c1c56d588e92771aca501734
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
      - symbol_id: SYM-test-kibi-legacy-plugin-names
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the suites that pin how Kibi reads kibi-plugin-* and kibi-lang-* names: package.json kibi.plugins, kibi.declinedPlugins and kibi.declinedLanguagePacks read as the @getkibi package, a declined unscoped plugin not offered again, and a plugin declared only under its unscoped name loaded from the @getkibi package, including under a pnpm layout.