---
title: 'Remember surface: no kb_ingest_proof in the tool listing and no kibi-provable-code in kb_skills'
status: passing
verification_scope: end_to_end
verification_perspective: internal
tags:
  - levels
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-remember-level-surface
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-25T09:49:19.888Z'
id: TEST-kibi-remember-level-surface
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-e29e6bd84a3440f6150395d4
    test_id: TEST-kibi-remember-level-surface
    scope: end_to_end
    outcome: passed
    code_snapshot: f93389c8fe1c9bc96037bccf2b23188da90679c9b0ebbc0f9e3fe15bf9119ff0
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-20T00:55:45.898Z'
    finished_at: '2026-12-20T01:03:28.037Z'
    artifact_digest: 52c58403e9bedeb0201af223efc7a01f4f5f05ba76400f394ffbd40c1aabc6da
    contract_hash: f877e79fa16630643ca4a4af3f2136cbd99b5cbc266fd5ef032d8642cbd9b40e
    binding_hash: 757d665dba8c9b6acf8fb83780bb9c3e74608a0d917933127d6b155213df717d
    fingerprint: e8a7446c4bea7c4d0f29a3bc5d33490c5729ded00b4f73eb40d1d7af2735fea9
    fingerprint_components:
      contract: f877e79fa16630643ca4a4af3f2136cbd99b5cbc266fd5ef032d8642cbd9b40e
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
      - symbol_id: SYM-test-kibi-remember-level-surface
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Automated verification lives in `packages/cli/tests/kibi-levels/remember-surface.test.ts`, with the MCP listing in `packages/mcp/tests/server/tool-profile.test.ts`. They check that kibi-provable-code is the one skill remember does not offer, that kb_skills at remember lists every other bundled skill, that at test or with no level every skill is listed, that the skill still loads by id, and that no MCP tool profile lists kb_ingest_proof at remember.
