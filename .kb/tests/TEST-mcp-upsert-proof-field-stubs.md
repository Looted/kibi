---
title: kb_upsert proof field stub tests
status: passing
priority: must
tags:
  - mcp
  - mutation
  - validation
verification_scope: end_to_end
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-11-15T18:30:51.565Z'
id: TEST-mcp-upsert-proof-field-stubs
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-mcp-upsert-proof-field-stubs
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-bb9a0b2564ac76bed30465fc
    test_id: TEST-mcp-upsert-proof-field-stubs
    scope: end_to_end
    outcome: passed
    code_snapshot: 584517195e20496dbf64acfe6ebc1129083328fc1ad25f00ece7407612d9bb5b
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-25T16:36:30.657Z'
    finished_at: '2026-12-25T17:41:38.376Z'
    artifact_digest: b4d87cf9c324903d77837648ba99d6d2ea257fb946e47be0f99c27ad647af1cf
    contract_hash: f97396d5c708389639276f478e351b8f7455dc0d0d1a27c695579ccde3cdf4ff
    binding_hash: 7782f025cd6aba43e54956e60e5df5d4858948d1169a2c7deed895f744b891f1
    fingerprint: 6ba62ec0f32810ed00ed0297cd697de7fc4bb0ab0c98d037a47b1c110dea743f
    fingerprint_components:
      contract: f97396d5c708389639276f478e351b8f7455dc0d0d1a27c695579ccde3cdf4ff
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
      - symbol_id: SYM-test-mcp-upsert-proof-field-stubs
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Lists the tools of a running MCP server and checks that kb_upsert advertises proof_contract, proof_bindings and proof_receipts as stubs with a type and a summary, that the kb_upsert tool and its input schema stay under their size budgets, and that a malformed proof_contract is refused on MCP and on the CLI JSON route with the same message, which names that field's full schema (packages/mcp/tests/server/tool-surface-consumer.test.ts). Unit tests cover the stub replacement and the schema hints for nested and unknown paths (packages/cli/tests/operations/advertised-schema.test.ts).

A false pass would be a test that reads a hand-built schema instead of the tools/list answer, or one that only checks the stub and never sends a call the full contract refuses.