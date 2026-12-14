---
title: The server instructions and kibi init's instructions section carry one schema-generated input line for kb_record, for a new requirement's kb_upsert and for a kb_upsert relationship
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - mcp
  - agent-instructions
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-first-write-fields-in-instructions
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-14T08:14:10.708Z'
id: TEST-first-write-fields-in-instructions
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-eb89677b90e21a7b7308048c
    test_id: TEST-first-write-fields-in-instructions
    scope: end_to_end
    outcome: passed
    code_snapshot: af477dbd04f6c2a1599821e3f4fbdb1247f80507a7911b1108de7b2bc41d02ff
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-14T16:07:33.538Z'
    finished_at: '2026-12-14T16:07:34.074Z'
    artifact_digest: 21b0521f18a4af0c3a314358b11719d059727af52fd8689c86a42dba2f54aa97
    contract_hash: 83e6669acb6fa2cb20a9836e72fe06fed5add99dbb71cbc65ae1af9b8817fa59
    binding_hash: 7eda68871d0ba1dfe7102288d8cfbf7babd3507ef3e33282c776e59b93d09bcf
    fingerprint: 7475ce1bf0b971299581617341f08f3ffaca7a564c71455e6bfd49ff40311a21
    fingerprint_components:
      contract: 83e6669acb6fa2cb20a9836e72fe06fed5add99dbb71cbc65ae1af9b8817fa59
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
      - symbol_id: SYM-test-first-write-fields-in-instructions
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-first-write-fields-in-instructions: operationInputShapeLines renders the kb_record line (required fields first, optional ones marked, choices spelled out, dryRun left out), the new-requirement kb_upsert line and the kb_upsert relationship line ({from, to, type} with the types the schema allows) from the operation specs' business input schemas, refuses to print a line for a field the schema lacks, the MCP serverInstructions carry all three lines in every tool profile, and the managed section kibi init writes carries them as Input bullets. A false pass would be a line typed by hand that still matches today's schema, a text that carries only some of the three lines, or a line that survives a field removed from the schema.