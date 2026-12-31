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
    receipt_id: PR-1d1c2331aab1a92db4dac2f8
    test_id: TEST-check-changed-base-range
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:13.547Z'
    finished_at: '2026-12-31T21:49:13.512Z'
    artifact_digest: 3162aae5e3fe2d3055c69df7901f7c7a16620d992da0ea2c6433412913eab0b2
    contract_hash: c13f8f7b41b1b85a8118e1f05955f6cd262e84bb2d40f1333189f820532a4183
    binding_hash: 3275ad14ed92051f96c486330fb114de4beae2290943a1cf0231b56bcae2a8db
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
