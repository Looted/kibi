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
    receipt_id: PR-10fa559276b95535e4d662bd
    test_id: TEST-firm-requirement-code-changed-doubt
    scope: end_to_end
    outcome: passed
    code_snapshot: bbffc64818aa7a8b48cb6705fb54e796e65e79d745cb9a29ee364d20680b07f6
    environment_hash: a70b371ca5e7178dc29713c06d65aceb0260439db6d5742938995a376022a547
    started_at: '2026-12-03T16:37:26.833Z'
    finished_at: '2026-12-03T16:37:27.207Z'
    artifact_digest: e8409726e38eb71fc3076f90d38338abc8c7e4a6ceded6e91bdb84ca773b813b
    contract_hash: a2fa5c2a5fc33fa75eb1014d346d6b0ce415d097507e350415cb12bf9ee06914
    binding_hash: 3c21104db93b6db40593f32334d283a60f15615d72cd91fcd8e8711e27816b6e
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