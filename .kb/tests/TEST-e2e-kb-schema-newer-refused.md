---
title: A packed Kibi refuses a knowledge base written by a newer Kibi in every command and tool
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - migration
  - schema
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-test-kb-schema-newer-refused
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-18T12:38:49.371Z'
id: TEST-e2e-kb-schema-newer-refused
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d746efd2a76057d119143ed2
    test_id: TEST-e2e-kb-schema-newer-refused
    scope: end_to_end
    outcome: passed
    code_snapshot: b087cbedaa5d24abac28ed2957aaa99147860e8f2dd885284b5c151bc3eb6dcb
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-28T10:17:16.647Z'
    finished_at: '2026-12-28T10:33:03.329Z'
    artifact_digest: f8bb5c9a85a813f417492380fb1465bcda7f7f558c3cd4fcb890ce20aea8aa6e
    contract_hash: 859a85862c37aafddf88cac60b98b181a139e6d2401b0abdcc70a16241135fb6
    binding_hash: 5afab709f36bfab558cc117173dce43cf48b497a3191e35842033a0fe2eaa5e8
    fingerprint: a9c768ff7a5f78f867ae9099f2ff1148a60a502f7e95a8a4e9c25990f0efc277
    fingerprint_components:
      contract: 859a85862c37aafddf88cac60b98b181a139e6d2401b0abdcc70a16241135fb6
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
      - symbol_id: SYM-e2e-test-kb-schema-newer-refused
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-kibi-refuse-newer-kb-schema: with a manifest that records schema 99, the packed CLI refuses with the upgrade message, a --input route returns the error envelope, the exempt commands still run, the MCP server refuses every tool call but kb_skills, and nothing is quarantined or rewritten in .kb.