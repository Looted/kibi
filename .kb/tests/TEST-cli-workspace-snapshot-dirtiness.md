---
title: CLI workspace snapshot relevance regression
status: passing
tags:
  - cli
  - verification
  - snapshot
  - unit
verification_scope: unit
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-unit-test-cli-workspace-snapshot-dirtiness
      target: default
  success_policy: all_required_first_attempt
verification_perspective: internal
id: TEST-cli-workspace-snapshot-dirtiness
type: test
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-2f42672e2a0af56e9890c09a
    test_id: TEST-cli-workspace-snapshot-dirtiness
    scope: unit
    outcome: passed
    code_snapshot: ed6195e3bfe4370fa565153ab2285f45aee6866d063d54bf5cdb788035a52f9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T01:55:38.805Z'
    finished_at: '2026-12-31T02:31:18.411Z'
    artifact_digest: 98dd25510568625ff610aa963ab652ee5699477f7bf5291645d75bce9be2f853
    contract_hash: a2e5b1d24ccce1ddce20486917550e0a94628486308ca7177373cf03cd40fcdf
    binding_hash: e1cbf5e44757ecabdca99f8d4d14bf401322fd8fa90933f79521e562589f9856
    fingerprint: 77f3be4e085990eca1d51015b7b57d7c44de10d8eac6c985aafc24e3ad520a3c
    fingerprint_components:
      contract: a2e5b1d24ccce1ddce20486917550e0a94628486308ca7177373cf03cd40fcdf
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
      - symbol_id: SYM-unit-test-cli-workspace-snapshot-dirtiness
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Creates a tracked repository containing source and Kibi recovery artifacts, then proves excluded operational changes remain fully diagnosed without dirtying the verification snapshot and relevant source changes do dirty it. Also proves receipt-only edits to a tracked proof document leave verification snapshot dirtiness false with an unchanged snapshot hash, while edits beyond receipt frontmatter do dirty it.