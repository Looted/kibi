---
title: kibi migrate plans one review action for inline implements comments
status: passing
priority: must
tags:
  - migration
  - traceability
  - integration
  - e2e
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-11-11, to hard-drop inline implements comments; wording approved: "Ok"'
  recorded_at: '2026-11-11T05:47:32.064Z'
id: TEST-migrate-inline-implements-review
type: test
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-migrate-lists-inline-implements-comment
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-493e0aa446ac89d4d405fbbd
    test_id: TEST-migrate-inline-implements-review
    scope: end_to_end
    outcome: passed
    code_snapshot: a028b7bf8a24ae1497dd20c2f42fbbe7238907f0d2b45654bf21563fee8b9b86
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T16:49:15.166Z'
    finished_at: '2027-01-01T17:49:27.029Z'
    artifact_digest: 38f1a9bbffa882eb746cb62e30a55068a5ff515d6622d20e0a095bfcc6d28e1c
    contract_hash: 728f986be08039af6a5ac9daf403f0e3d15bd4b75e275baa9d421a5129c51da0
    binding_hash: 10e432fe02bde5fff298aa6e821126fd27c9147cbeb3bfa25db13eed8a6a8c24
    fingerprint: ada923858f11f3cd933023fe5eb144c1d6323197a66768859ec73a59fa4d7436
    fingerprint_components:
      contract: 728f986be08039af6a5ac9daf403f0e3d15bd4b75e275baa9d421a5129c51da0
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
      - symbol_id: SYM-e2e-migrate-lists-inline-implements-comment
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
The packed consumer test `documentation/tests/e2e/packed/inline-implements-comments.test.ts` runs the installed `kibi migrate --format json` in a repository with one tracked commented source file and asserts one `review_inline_implements_comment` action with review safety, the file, the comment's line and ids, an empty `manifestLinked`, and that the source bytes are unchanged.

Unit coverage: `packages/cli/tests/commands/migrate-inline-implements.test.ts` runs `migrateCommand` with JSON output in a temporary Git workspace with one tracked commented source file and asserts the single review action, its evidence (file, line, ids, manifestLinked) and that the source bytes are unchanged; a second case deletes the comment and asserts no action. `packages/cli/tests/operations/migration/inline-implements-comments.test.ts` covers the comment syntaxes, tracked-only scanning and that the evidence lists every comment. It would pass falsely if the scan read untracked files, so the fixture stages the file with git add.
