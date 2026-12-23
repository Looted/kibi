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
    receipt_id: PR-d618c784405e18a71462d8a8
    test_id: TEST-kibi-legacy-plugin-names
    scope: end_to_end
    outcome: passed
    code_snapshot: 0064cfe39827977a756076c6845afa5c7e62681b9243c5775ac3794ea6fb8522
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-23T06:47:41.421Z'
    finished_at: '2026-12-23T06:47:41.775Z'
    artifact_digest: e2992b64a88f17ca6e3307d9a9ccb77a9d21617305c3701b3ff11cd6f4e55e38
    contract_hash: 2e14951c10ad8db6ea97327255d17dab2dfc98a4c1c56d588e92771aca501734
    binding_hash: 6a408285faa1e8465246057a9f94673091c17e0654cc84160c1aa0a91e480ca3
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