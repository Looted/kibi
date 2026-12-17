---
title: Commit range check tests
status: passing
priority: must
verification_scope: end_to_end
origin:
  kind: agent
  recorded_at: '2026-12-17T15:50:20.194Z'
id: TEST-check-changed-base-range
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-check-changed-base-range
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-ca8c73652d789762d0123e97
    test_id: TEST-check-changed-base-range
    scope: end_to_end
    outcome: passed
    code_snapshot: 0efe958f60176a5873d289da1fe6426f3046342318a3290da4d051b783c33cd3
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-17T16:25:34.146Z'
    finished_at: '2026-12-17T16:25:40.918Z'
    artifact_digest: fdfd0fd674c3f59ab58a4c294417172dfee9b6be36d2cd00c452bd1694f2a4fe
    contract_hash: c13f8f7b41b1b85a8118e1f05955f6cd262e84bb2d40f1333189f820532a4183
    binding_hash: 83462cf74cfb4543d77fdd04113c5e07db7168241daaeafaf1373392c05d4032
    fingerprint: ec174d8daa02862e0fcf860d82ba22ecccb8ed2a66de3b0a73d8a407cf5ba006
    fingerprint_components:
      contract: c13f8f7b41b1b85a8118e1f05955f6cd262e84bb2d40f1333189f820532a4183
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
      - symbol_id: SYM-test-check-changed-base-range
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Builds a scratch repository for a range (merge-base as HEAD, the range's tree staged, the real repository untouched) and refuses bad refs and unrelated histories by code; runs kibi check --changed --base and kb_check changed:true with base on a repository whose range adds an unowned function and edits one that already had no owner: the new one refuses with exit 1, the edited one is inherited, and a range holding only inherited debt passes. A false pass would be a range judged against the working tree instead of its merge-base, or an inherited label on a symbol a requirement owned at the base.
