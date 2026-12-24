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
    receipt_id: PR-6a8829e2980333eeefab5bec
    test_id: TEST-opencode-registers-bundled-skills
    scope: end_to_end
    outcome: passed
    code_snapshot: 64a062107979b17e36965dc907f9940d433b62428f04561a2ea9bbd5fce16089
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-24T04:45:34.271Z'
    finished_at: '2026-12-24T05:05:38.551Z'
    artifact_digest: 6dcae24450e9309c059eab966fba271a767424beae93207a08cd95f623c82cde
    contract_hash: 34532af31e7a27b0f261ef1e7e8c73da545734e71a7d01522df8980d8842ed6a
    binding_hash: 50c4573a88d56e989b6cd6ffadf5d213a0dad510ef0df86833789eac6cb84e4a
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