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
    receipt_id: PR-4f2b2d5ea1a6414eb7497a0c
    test_id: TEST-firm-requirement-code-changed-doubt
    scope: end_to_end
    outcome: passed
    code_snapshot: d28441d1c4f8e70754a95610374b121030cbcff18a9bf0ba9fa0b350f64a1b41
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-11T15:52:37.916Z'
    finished_at: '2026-12-11T15:59:26.059Z'
    artifact_digest: 0d78b412babfc88dcd0026ad165b6864ca55909d44495602c425e62caa314251
    contract_hash: a2fa5c2a5fc33fa75eb1014d346d6b0ce415d097507e350415cb12bf9ee06914
    binding_hash: 626d974b1d5e69752d514c9b6e4f1a39107efec71e7fdf15834fee2d29faef87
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
