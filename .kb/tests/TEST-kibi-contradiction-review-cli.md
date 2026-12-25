---
title: 'Consumer CLI: an Escape claim next to a prose-only cancel requirement compiles to unresolved with that requirement to review, a reported conflict blocks, and bootstrap names it'
status: passing
priority: must
tags:
  - contradictions
  - compile-intent
  - bootstrap
  - e2e
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-contradiction-review-cli
      target: default
  success_policy: all_required_first_attempt
proof_bindings:
  - symbol_id: SYM-test-kibi-contradiction-review-cli
    target: default
    native_id: packages/cli/tests/consumer/contradiction-review.test.ts::contradiction analysis reports what it could not check::an unmodeled claim next to a prose-only requirement is unresolved with that requirement to review
    source_file: packages/cli/tests/consumer/contradiction-review.test.ts
    line: 117
origin:
  kind: agent
  recorded_at: '2026-10-15T16:04:57.148Z'
id: TEST-kibi-contradiction-review-cli
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-20a8dd17fa85424f854e018c
    test_id: TEST-kibi-contradiction-review-cli
    scope: end_to_end
    outcome: passed
    code_snapshot: 3967c66514170e4b4957b2c5bfadbee951ba7703c4cff012897f14bb9783ce16
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-25T19:10:57.818Z'
    finished_at: '2026-12-25T19:33:10.293Z'
    artifact_digest: 2677466ef08460bfe7771f601062046292ce0d17ffeb3e7c299391f1c293160a
    contract_hash: 8ce1ad0c8052b7fa3ac4cd0577233fd1f647509ffbdfdeb1fa92d0950940b813
    binding_hash: f6827877a052f6100604fcb029645b33b5bb1ec3f95145130477b216f7b44336
    fingerprint: 2a74f02524bfbfe852f9927e5ec004f38201fbf2f02d8ed27bad2abf2f49229a
    fingerprint_components:
      contract: 8ce1ad0c8052b7fa3ac4cd0577233fd1f647509ffbdfdeb1fa92d0950940b813
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: bdbe13f0b3f8f6c7fcbf15c36b1899e964c5ccdcafe356a7f689a0ebe4d87ff0
      producer: 3f1ef45ea6f7a150dff44ba43ea098e729d8dcd4e35f67bb455191a7f38609be
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv:
      - node
      - scripts/run-proof-producer.mjs
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-test-kibi-contradiction-review-cli
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Drives a fresh workspace through the built `kibi` binary (`packages/cli/tests/consumer/contradiction-review.test.ts`). A drawing editor has a closed, prose-only requirement saying Escape cancels a label edit without saving. Compiling "Escape saves the label" must give `unresolved` with `unmodeled_target` and that requirement in `reviewCandidates`; a `conflict` review blocks the plan; a `no_conflict` review keeps the outcome unresolved while the claim is unmodeled. A modeled claim next to a prose-only requirement stays `ready` but `unresolved` until reviewed, a modeled consistent pair is `no_conflict`, and `kb_plan_bootstrap` names the prose-only requirement for a planned claim and, with a `conflict-review:` diagnostic and a count in the source summary and `recommendedActions`, for a claim it leaves for authoring, but not for an unrelated authoring claim.
