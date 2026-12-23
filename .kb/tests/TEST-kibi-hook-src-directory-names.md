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
    receipt_id: PR-381bc9aa54b87912233530a8
    test_id: TEST-kibi-hook-src-directory-names
    scope: end_to_end
    outcome: passed
    code_snapshot: 38c09112662b7b659111aed219b28c5712a445ea1b12abba32c8350febc4385c
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-23T03:54:56.892Z'
    finished_at: '2026-12-23T03:54:57.499Z'
    artifact_digest: ede2828f2510194bfd5a9e1941ba627ba224d7c40ca66c781746204052812f50
    contract_hash: c7eda75815f5c4ea835c3ffe8feaade4b6fd6fe37e09311217722d1ac0caa399
    binding_hash: 7135f5a00963f5a3446edadc17fe1f0b5d95a95b7927602f2eafa45c3cb3aa17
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
