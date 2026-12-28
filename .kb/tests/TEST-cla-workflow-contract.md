---
title: 'CLA workflow contract: events, allowlist, signature branch and sign sentence'
status: passing
tags:
  - governance
  - ci
  - workflow
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-cla-workflow-contract
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-25T06:08:21.050Z'
id: TEST-cla-workflow-contract
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-56467d8f20cc8473d8964cea
    test_id: TEST-cla-workflow-contract
    scope: end_to_end
    outcome: passed
    code_snapshot: 24e867c476f8e5e74424820e14aadb416a530e404c214aa1fc4575126c37a357
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-28T04:47:34.393Z'
    finished_at: '2026-12-28T05:02:38.191Z'
    artifact_digest: dcfaed03a296c679bc940fa2d008e6525f2b75c6b58a6adb1712c9f0775f9c30
    contract_hash: a7a9294be8af4cb096139b5f8f0e7cdacdb6cf8e739a2bfffcbb2d1af956382f
    binding_hash: 8d9684d9c9387e4d2d4fa077d41e04dd0891de66b23b33e012275f883f2a96fd
    fingerprint: a9a16f0e24d00e560e76d5540055469dba250acacf7289839e7024f98e1b9977
    fingerprint_components:
      contract: a7a9294be8af4cb096139b5f8f0e7cdacdb6cf8e739a2bfffcbb2d1af956382f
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
      - symbol_id: SYM-test-cla-workflow-contract
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Automated verification lives in `scripts/tests/cla-workflow-contract.test.ts`. It parses `.github/workflows/cla.yml` and checks that the workflow runs on pull_request_target (opened, synchronize, closed) and issue_comment (created), handles only the sign sentence and recheck comments on pull requests, never checks out pull request code, pins the CLA action to a full commit SHA, allowlists only `Looted` and `*[bot]`, stores signatures in `signatures/cla.json` on the `cla-signatures` branch (creating it without parents when missing), links CLA.md on develop, and uses the same sign sentence as CONTRIBUTING.md and CLA.md.