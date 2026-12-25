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
    receipt_id: PR-7b38d57ca3af5091411cef58
    test_id: TEST-e2e-kb-schema-newer-refused
    scope: end_to_end
    outcome: passed
    code_snapshot: b8ce91dd62005ffca6375c484e862651e1ff7d5bb9d01aabf6a05647824c21e4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T08:35:32.101Z'
    finished_at: '2026-12-25T08:35:37.100Z'
    artifact_digest: 000a4a925f4f15641d6dd6601443782383069224295338552284a1031b768152
    contract_hash: 859a85862c37aafddf88cac60b98b181a139e6d2401b0abdcc70a16241135fb6
    binding_hash: 6fdc8e8ebeac6e143c143711b19c1fac01c17f01177fc0c91f6f5a954f6e0d05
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