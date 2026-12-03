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
    receipt_id: PR-10b14f4091cd4af1757d46b3
    test_id: TEST-firm-requirement-code-changed-doubt
    scope: end_to_end
    outcome: passed
    code_snapshot: 91868d6fa3e7c1ccc20d6fbb6a7798e98b31dceb686bdfe6732363917b1d28a0
    environment_hash: a70b371ca5e7178dc29713c06d65aceb0260439db6d5742938995a376022a547
    started_at: '2026-12-03T22:16:20.844Z'
    finished_at: '2026-12-03T22:16:21.638Z'
    artifact_digest: a50f95bf2630d37dd5343a0a14a09623917b6070c8375ce5c6df16957af4b5f2
    contract_hash: a2fa5c2a5fc33fa75eb1014d346d6b0ce415d097507e350415cb12bf9ee06914
    binding_hash: 969c1cbd03d875e0b33f834d235211d330cba8db78e25b00eab192f725da190c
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
Proves REQ-firm-requirement-code-changed-doubt over throwaway Git repositories: the newest behaviour commit after the cited pull request is named with its changeset, chores are skipped, the summary and its description carry the doubt, a requirement citing nothing is anchored on the commit that added it, a confirmed holds verdict clears it, and a workspace without Git knows nothing. Added after the Dec 3 2026 benchmark run with Mistral Vibe, in which every Kibi session was shown a stale firm requirement as current.