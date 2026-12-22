---
id: TEST-mcp-relationship-preflight
title: Verify MCP relationship preflight diagnostics
status: passing
created_at: 2026-07-21T00:00:00.000Z
updated_at: 2026-08-18T00:00:00.000Z
source: packages/mcp/tests/tools/validate-upsert.test.ts
links:
  - type: validates
    target: SCEN-mcp-relationship-preflight
type: test
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-mcp-crud
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-cf3d7b2748ca8ba1c44d67de
    test_id: TEST-mcp-relationship-preflight
    scope: end_to_end
    outcome: passed
    code_snapshot: d2c4eb3063636b371d79145a233f95e317de47b3658e17b91faabf16281b7935
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-22T03:46:30.242Z'
    finished_at: '2026-12-22T03:55:49.215Z'
    artifact_digest: 8a1027be634ba8fff2db0b00260503612bce3f601e0483c9d4db83763920ed58
    contract_hash: e5bb755b312aadb198ba642509064309002dfe03cf8aedda03daf1ddfb028ca2
    binding_hash: b96846d88df3b5b6b0469f3b66548deba756860e8deaa9896d036914d35015e7
    fingerprint: 59e065822b1f1b2ae98996da6c3389dcaae5ffbce44245ab56ebe45f0e71c6d9
    fingerprint_components:
      contract: e5bb755b312aadb198ba642509064309002dfe03cf8aedda03daf1ddfb028ca2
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
      - symbol_id: SYM-e2e-mcp-crud
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
---
Submit malformed relationship tuples, missing targets, and source mismatches and assert that validation rejects them with stable diagnostics before persistence. Executable coverage spans `packages/mcp/tests/tools/validate-upsert.test.ts`, `packages/mcp/tests/tools/upsert.test.ts`, and `packages/mcp/tests/tools/relationship-validation.test.ts`.
