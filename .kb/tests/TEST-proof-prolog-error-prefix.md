---
title: 'The prefix __KIBI_ERROR__: shall open a Prolog error line, by a regex proof'
status: passing
tags:
  - proof
  - certificate
  - regex
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-prolog-error-prefix
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-cli-PrologErrorTermPrefix
  proves:
    - CLAIM-BF089089E4627FF2
origin:
  kind: agent
  recorded_at: '2026-10-28T19:22:35.275Z'
id: TEST-proof-prolog-error-prefix
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-0b28f107e0d8a5fe4dbe8a4e
    test_id: TEST-proof-prolog-error-prefix
    scope: unit
    outcome: passed
    code_snapshot: e73062dfb2ef9aec096c213440636ab1e1a68a76c623a8c3d2c20b0b11de5ad6
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T04:46:19.693Z'
    finished_at: '2026-12-25T05:08:04.930Z'
    artifact_digest: 8a67ca748043080bb394bb45e5c50507b64798f75e91cc5eadb3a8c43a09b4b3
    contract_hash: 62a89db5b0762bc9a9bb47d221931e8eb884574c05b2a875c477ed28ff946199
    binding_hash: b9d8a4e24b184b5104c4fca5273990a849f327de74d4cedea7ffbacc939b17d7
    fingerprint: ce65a7a4bf0909f45998a7cba53b8e14efc3aa68c0dc40f85ad3326c51076314
    fingerprint_components:
      contract: 62a89db5b0762bc9a9bb47d221931e8eb884574c05b2a875c477ed28ff946199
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
      - symbol_id: SYM-proof-prolog-error-prefix
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: regex
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: regex
      test_id: TEST-proof-prolog-error-prefix
      pattern:
        symbol_id: SYM-cli-PrologErrorTermPrefix
        type: string
        value: '__KIBI_ERROR__:'
    certificate_digest: 27a423df24f9e78157080fe5f0bb1e22877ad4ae911bcae833663be604a4114b
    claim_bindings:
      - claim_key: CLAIM-BF089089E4627FF2
        requirement_id: REQ-prolog-runtime-libraries
        fact_id: FACT-prolog-error-prefix
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: '__KIBI_ERROR__:'
---
Proves that the prefix __KIBI_ERROR__: shall open a Prolog error line, against the code Kibi reads at ingest.