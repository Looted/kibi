---
title: Signoff firm-edit receipt tests
status: passing
priority: must
tags:
  - firmness
  - signoff
verification_scope: end_to_end
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-11-16T07:00:06.157Z'
id: TEST-kibi-signoff-firm-edit-receipts
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-signoff-firm-edit-receipts
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-c3fb452692c651bde377f157
    test_id: TEST-kibi-signoff-firm-edit-receipts
    scope: end_to_end
    outcome: passed
    code_snapshot: 935f428ed5dfa5e69972aeebee4746a3a121e7be595e00c35a81348ca2cfed60
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-26T04:46:33.182Z'
    finished_at: '2026-12-26T04:55:33.145Z'
    artifact_digest: 32ccf1bc0dea95666fe480b77f1462e4b396f3fc97c4c0ad1507e0b50de11145
    contract_hash: 3c7df06f88468b826d78814d378f60faebd3545cf1efb3d982513d8e94453233
    binding_hash: c7169d2d376aa37b2b5aecc2323a0d1c38446c0e2ed2cebfca5ad267d96679a3
    fingerprint: e3afeea613c22a48d76ab53e6f14e1fcd4b8f03bac02bed8fb0c93787e79ea9f
    fingerprint_components:
      contract: 3c7df06f88468b826d78814d378f60faebd3545cf1efb3d982513d8e94453233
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
      - symbol_id: SYM-test-kibi-signoff-firm-edit-receipts
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
The collect tests build a change that adds firm-edit receipt files and check that kibi signoff attaches each one to its requirement with the symbol, verdict and note, including for a requirement the change does not otherwise touch (packages/cli/tests/signoff/collect-mutation.test.ts). The Markdown and HTML render tests check that each receipt is shown as the agent's judgment, not the person's approval (packages/cli/tests/signoff/markdown-render.test.ts, packages/cli/tests/signoff/html-render.test.ts).

A false pass would be a render test that never reads receipts from the change, or one that shows a receipt as approved.