---
title: A firm requirement whose code changed after the change it records is shown in doubt
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - firmness
  - hooks
  - search
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-firm-requirement-code-changed-doubt
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-03T16:27:24.358Z'
id: TEST-firm-requirement-code-changed-doubt
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-c2bdc05398b51d11f671bfd2
    test_id: TEST-firm-requirement-code-changed-doubt
    scope: end_to_end
    outcome: passed
    code_snapshot: 0a0148aab00c59d1ceeb2f1a7840f834f8e1d66346ea4d77ed5c45bde7d33961
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-26T13:56:22.442Z'
    finished_at: '2026-12-26T13:56:58.641Z'
    artifact_digest: 309cebaf07e2d87c6e357db1a15072e8ae8187605f10e34074308c9b9f8d4c2d
    contract_hash: a2fa5c2a5fc33fa75eb1014d346d6b0ce415d097507e350415cb12bf9ee06914
    binding_hash: e7fefea9a43f107e24052df0c96d8b9e189992393894ef171571029c233d6844
    fingerprint: c4f01c81086e4230c890776af5140e21580123524edad9446e6561204925aee0
    fingerprint_components:
      contract: a2fa5c2a5fc33fa75eb1014d346d6b0ce415d097507e350415cb12bf9ee06914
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
      - symbol_id: SYM-test-firm-requirement-code-changed-doubt
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-firm-requirement-code-changed-doubt over throwaway Git repositories: the newest behaviour commit after the cited pull request is named with its changeset, chores are skipped, the summary and its description carry the doubt, a requirement citing nothing is anchored on the commit that added it, a confirmed holds verdict clears it, a commit that only renames identifiers (functions, nested helpers and callers in other files) is skipped while one that also changes something else still counts, and a workspace without Git knows nothing. Added after the Dec 3 2026 benchmark run with Mistral Vibe, in which every Kibi session was shown a stale firm requirement as current.
