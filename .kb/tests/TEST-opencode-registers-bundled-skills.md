---
title: The OpenCode plugin adds its shipped skills folder to the skills setting and keeps the user's paths
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - opencode
  - skills
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-opencode-registers-bundled-skills
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-14T08:11:23.844Z'
id: TEST-opencode-registers-bundled-skills
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-7b4e76798264bf77ca3ca904
    test_id: TEST-opencode-registers-bundled-skills
    scope: end_to_end
    outcome: passed
    code_snapshot: afe5905de48c7d4f044f833e6b228f736096366a76f45ed733c4e73e876dc979
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-17T03:26:47.572Z'
    finished_at: '2026-12-17T04:10:43.983Z'
    artifact_digest: 0da8ae1c2c62790bf55c6327176017fef09ee10d993291cdf5cfe63f11479bd3
    contract_hash: 34532af31e7a27b0f261ef1e7e8c73da545734e71a7d01522df8980d8842ed6a
    binding_hash: 029ca9e021e9a845b809637b80afa474e47588cdd765ffea949e3a50921b9ed9
    fingerprint: ee31e75ec6df7119454caeaf9902e6b31c628fa47e538e4a793aebdf95eeaa77
    fingerprint_components:
      contract: 34532af31e7a27b0f261ef1e7e8c73da545734e71a7d01522df8980d8842ed6a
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
      - symbol_id: SYM-test-opencode-registers-bundled-skills
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-opencode-registers-bundled-skills: registerKibiSkills adds the shipped folder to an absent setting, to a list and to the paths of an object setting, once however often it runs, and keeps every path and URL the user listed; it leaves a setting of an unknown shape, a non-object config and a missing folder alone; the plugin's config hook registers the folder whether or not the host supports the bootstrap command; and the folder the package ships holds one skill per directory named as the directory. A false pass would be a hook that replaces the user's list, adds the folder on each run, or registers nothing when the host lacks the command.