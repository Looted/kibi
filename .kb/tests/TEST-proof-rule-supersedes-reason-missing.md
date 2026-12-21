---
title: A supersedes link without a reason shall be reported as supersedes-reason-missing, by a regex proof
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
    - symbol_id: SYM-proof-rule-supersedes-reason-missing
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-decision-firmness-supersedes-reason-missing-rule
  proves:
    - CLAIM-9256D7CE78D33CD5
origin:
  kind: agent
  recorded_at: '2026-10-29T16:40:23.761Z'
id: TEST-proof-rule-supersedes-reason-missing
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f320554280004edba558845b
    test_id: TEST-proof-rule-supersedes-reason-missing
    scope: unit
    outcome: passed
    code_snapshot: 86a5b3cd0505fad8b5926b3220eeb04a961aa0b3c356a1f428f98b8d37e76a48
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T22:03:36.371Z'
    finished_at: '2026-12-21T22:31:00.175Z'
    artifact_digest: 1b8b6ba8e09bc44ef020a4053818553e199a6c317b0eedb0489912291b6e9491
    contract_hash: 863def716f120d75c0b502cb8d974d5bbc60c9e189af88d7bb46172da8b335c4
    binding_hash: 8a3b898fe57a294757de4748fccca38c116b098bb8f4d66c3bf6874b06a55b1d
    fingerprint: 1e3eb99fdb46634177faa6130bbf0c600169fa39aec30d63658748334ce57057
    fingerprint_components:
      contract: 863def716f120d75c0b502cb8d974d5bbc60c9e189af88d7bb46172da8b335c4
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
      - symbol_id: SYM-proof-rule-supersedes-reason-missing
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
      test_id: TEST-proof-rule-supersedes-reason-missing
      pattern:
        symbol_id: SYM-decision-firmness-supersedes-reason-missing-rule
        type: string
        value: supersedes-reason-missing
    certificate_digest: 725f0d8861ae70c9f3f1b92322a4988636de5bd4c0a320563725878abe169243
    claim_bindings:
      - claim_key: CLAIM-9256D7CE78D33CD5
        requirement_id: REQ-kb-decision-firmness-rule-names
        fact_id: FACT-rule-supersedes-reason-missing
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: supersedes-reason-missing
---
Proves that a supersedes link without a reason shall be reported as supersedes-reason-missing, against the code Kibi reads at ingest.