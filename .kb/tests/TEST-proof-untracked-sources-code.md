---
title: The untracked knowledge sources step code shall be untracked_knowledge_sources, by a regex proof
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
    - symbol_id: SYM-proof-untracked-sources-code
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-migration-plan-untracked-knowledge-sources-code
  proves:
    - CLAIM-6E45B28D0A8D8DFE
origin:
  kind: agent
  recorded_at: '2026-10-28T18:54:18.360Z'
id: TEST-proof-untracked-sources-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-bddecfe84a504f699f22af85
    test_id: TEST-proof-untracked-sources-code
    scope: unit
    outcome: passed
    code_snapshot: afe5905de48c7d4f044f833e6b228f736096366a76f45ed733c4e73e876dc979
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-17T03:26:47.572Z'
    finished_at: '2026-12-17T04:10:43.983Z'
    artifact_digest: 0da8ae1c2c62790bf55c6327176017fef09ee10d993291cdf5cfe63f11479bd3
    contract_hash: 13cb27df0ba969a9284f5eee056191206f90612b553b1afc2aba06595cfc3f39
    binding_hash: 02a0dea9c178c91780f15cc84bea85128d1b1b5a42d43fad28d31217cec115ec
    fingerprint: e56f93a29a518b463da178d7f8b6c8a75bbe07edfbae9660348cb86dfdadcebe
    fingerprint_components:
      contract: 13cb27df0ba969a9284f5eee056191206f90612b553b1afc2aba06595cfc3f39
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
      - symbol_id: SYM-proof-untracked-sources-code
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
      test_id: TEST-proof-untracked-sources-code
      pattern:
        symbol_id: SYM-migration-plan-untracked-knowledge-sources-code
        type: string
        value: untracked_knowledge_sources
    certificate_digest: ad2519a102d0fe238a071527d0ddf886c4d149745249cece41208dccfef79b3e
    claim_bindings:
      - claim_key: CLAIM-6E45B28D0A8D8DFE
        requirement_id: REQ-agent-migration-plan-codes
        fact_id: FACT-untracked-sources-code
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: untracked_knowledge_sources
---
Proves that the untracked knowledge sources step code shall be untracked_knowledge_sources, against the code Kibi reads at ingest.