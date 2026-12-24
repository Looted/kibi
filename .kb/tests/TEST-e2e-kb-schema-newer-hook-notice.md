---
title: The shipped Claude hook runner gives the upgrade message for a newer knowledge base and builds nothing from it
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - migration
  - schema
  - hooks
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-test-kb-schema-newer-hook-notice
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-18T12:53:55.774Z'
id: TEST-e2e-kb-schema-newer-hook-notice
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-9b1440404c2099c5f3f972dd
    test_id: TEST-e2e-kb-schema-newer-hook-notice
    scope: end_to_end
    outcome: passed
    code_snapshot: 66f12167aa49685e28b75800b278c4f1718a69d255032d475fffc7b40f2017a1
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-24T03:02:15.662Z'
    finished_at: '2026-12-24T03:02:16.288Z'
    artifact_digest: 073eefd5ddb006a3ce5bb793659486eebc0ebab915c9e5219a261d4d393daac4
    contract_hash: 2da53578d1c11f86c515f97ef696dbccb8ce371852a1438ad9a359160e282da9
    binding_hash: 61571a62a3bd6f64c4f0462b0e6057e4d569e0fe3bb3c30bf6ff4519de3d9a7d
    fingerprint: 5130503556b0480da109e8f29f755543df952ed1f21eda9c54798524c1ad2088
    fingerprint_components:
      contract: 2da53578d1c11f86c515f97ef696dbccb8ce371852a1438ad9a359160e282da9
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
      - symbol_id: SYM-e2e-test-kb-schema-newer-hook-notice
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-kibi-hooks-newer-kb-schema-notice for the Claude harness: with a manifest that records schema 99, the shipped hook runner gives the upgrade message at session start, says nothing on a later prompt, says it at the first prompt when the session start did not run, and stays silent and writes nothing for tool hooks and Stop.