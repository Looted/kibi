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
    receipt_id: PR-c64ed07014c8b9f96f9cf80f
    test_id: TEST-kibi-hook-src-directory-names
    scope: end_to_end
    outcome: passed
    code_snapshot: fc4cb69a4101f572b605bdcb1351522b1a52e9b2cfbff5fa6620df974f6584fa
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T17:34:41.891Z'
    finished_at: '2026-12-30T18:06:34.685Z'
    artifact_digest: 1d703c6f8cd08a3165ed09f8fd02c00f37b329f1e3714253e0e364a39324c11f
    contract_hash: c7eda75815f5c4ea835c3ffe8feaade4b6fd6fe37e09311217722d1ac0caa399
    binding_hash: f1f42581686cbab70a4e59d2646ee95bf9bec8e8e44f047796f0e2130efb7cbd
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
