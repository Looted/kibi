---
title: The server instructions and kibi init's instructions section carry one schema-generated input line for kb_record and for a new requirement's kb_upsert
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
    receipt_id: PR-4e537c5713459f9a22c7dab5
    test_id: TEST-first-write-fields-in-instructions
    scope: end_to_end
    outcome: passed
    code_snapshot: 22aa51f339fb912156ddd98fc523edab22666061ff6e7cbacc8ef80cf9509c23
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-14T21:34:50.961Z'
    finished_at: '2026-12-14T21:34:51.452Z'
    artifact_digest: 52a4afff209a5af517ef1a16bae4ca707ae5725e4177ed27ab61d726a085a6d7
    contract_hash: 83e6669acb6fa2cb20a9836e72fe06fed5add99dbb71cbc65ae1af9b8817fa59
    binding_hash: 491ff85e52c9afbc8d277162cc5ee2c7af57e5558ec582b19c2c871e95f4231e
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
Proves REQ-first-write-fields-in-instructions: operationInputShapeLines renders the kb_record line (required fields first, optional ones marked, choices spelled out, dryRun left out) and the new-requirement kb_upsert line from the operation specs' business input schemas, refuses to print a line for a field the schema lacks, the MCP serverInstructions carry both lines in every tool profile, and the managed section kibi init writes carries them as Input bullets. A false pass would be a line typed by hand that still matches today's schema, a text that carries only one of the two lines, or a line that survives a field removed from the schema.