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
    receipt_id: PR-0defecca6a7fb4e7d8e192c8
    test_id: TEST-e2e-kb-schema-newer-hook-notice
    scope: end_to_end
    outcome: passed
    code_snapshot: c93aac00281ab6c176fa98c80d84bbca01af5a2c0921dec1c6b6637d5f96dca2
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-20T06:21:44.725Z'
    finished_at: '2026-12-20T06:39:27.226Z'
    artifact_digest: 492fcddddf47f39450717510aa08e4dc50fddb687504dee9545708964fa03143
    contract_hash: 2da53578d1c11f86c515f97ef696dbccb8ce371852a1438ad9a359160e282da9
    binding_hash: ca03143233ad66da0289b29f72d68fec583e082130404a338318cd8eb3fa908d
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