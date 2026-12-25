---
title: A set-up project hears which plugins fit it, once per release
status: pending
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-plugin-offer-upgraded-project
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-25T01:11:39.653Z'
id: TEST-kibi-plugin-offer-upgraded-project
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-1edbfe5041300eb936ff0930
    test_id: TEST-kibi-plugin-offer-upgraded-project
    scope: end_to_end
    outcome: passed
    code_snapshot: c9a9fad0b1c664bfe6e9a0bf478f2a901b820b5d2f8cf37e98afa2724edc6fb2
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T16:57:24.741Z'
    finished_at: '2026-12-25T16:57:41.202Z'
    artifact_digest: dfa734ba604d5e56e5883aa04554e405257da999f6e02df74ac55f1a94105826
    contract_hash: da10e08a0c2ab5d39322e55fe499a59a099444fe5915ab1deb92dd85af309a3d
    binding_hash: 61e7e67cea583f729771d0309d72cd244265046565d84dc6190780348578f980
    fingerprint: 15755d341b494db1bab63b44ae2131b96ceed1a0404f089de0a9a36e5d6172fc
    fingerprint_components:
      contract: da10e08a0c2ab5d39322e55fe499a59a099444fe5915ab1deb92dd85af309a3d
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
      - symbol_id: SYM-test-kibi-plugin-offer-upgraded-project
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs packages/cli/tests/consumer/plugin-offer-upgraded-project.test.ts: kibi status, kibi doctor, a host session-start hook and MCP initialize in a consumer workspace.
