---
title: The shipped hook command tells apart production and test code below src
status: passing
verification_scope: end_to_end
verification_perspective: internal
text_ref: packages/codex/tests/source-directory-names.test.ts
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-hook-src-directory-names
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-23T03:32:51.423Z'
id: TEST-kibi-hook-src-directory-names
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-a31e663ef74948507797e7a7
    test_id: TEST-kibi-hook-src-directory-names
    scope: end_to_end
    outcome: passed
    code_snapshot: 584517195e20496dbf64acfe6ebc1129083328fc1ad25f00ece7407612d9bb5b
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-25T16:36:30.657Z'
    finished_at: '2026-12-25T17:41:38.376Z'
    artifact_digest: b4d87cf9c324903d77837648ba99d6d2ea257fb946e47be0f99c27ad647af1cf
    contract_hash: c7eda75815f5c4ea835c3ffe8feaade4b6fd6fe37e09311217722d1ac0caa399
    binding_hash: 76303a316818e6f29bf36df6aa6be447d2579f86765bcc9a5562f3140bad06eb
    fingerprint: aed51276d44b639a68931e53fd266ace2fcd0340eca19ad72ef4b063d71f4a95
    fingerprint_components:
      contract: c7eda75815f5c4ea835c3ffe8feaade4b6fd6fe37e09311217722d1ac0caa399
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
      - symbol_id: SYM-test-kibi-hook-src-directory-names
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the PreToolUse command of the Codex plugin, which starts the shipped hook bundle, for edits of production files under src/specs, src/test and src/fixtures and of test files.
