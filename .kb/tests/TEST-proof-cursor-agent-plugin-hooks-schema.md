---
title: 'Source proof: the portable hooks.json declares its schema'
status: pending
tags:
  - proof
  - certificate
  - source
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-cursor-agent-plugin-hooks-schema
      target: default
  success_policy: all_required_first_attempt
  kind: source
  source:
    reader: json
    file: packages/cursor/agent-plugin/hooks.json
    path: /$schema
  proves:
    - CLAIM-6A895D321D253EFB
origin:
  kind: agent
  recorded_at: '2026-12-25T01:29:55.315Z'
id: TEST-proof-cursor-agent-plugin-hooks-schema
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-ff2dd995b93cde9f3259c778
    test_id: TEST-proof-cursor-agent-plugin-hooks-schema
    scope: unit
    outcome: passed
    code_snapshot: 010905360b534415dbe716b2d4d9f2de4ade9aa3ee27bc2f35d36e0fd5454d05
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T02:43:58.037Z'
    finished_at: '2026-12-25T02:43:58.185Z'
    artifact_digest: 2b42110c2b541ffc2156e57dcd242b3268b8598c9932e8da3105102cd2395616
    contract_hash: 9f7cbe1db429ceb83aca9f23c39dd22598a8ff207cbffe0831b8fd519a447473
    binding_hash: 990b76ed98c46865c0c3d77f7330b708d5010d0d6e0eee97d76b2c673a2de34e
    fingerprint: 58aaa54c822760289653c3a1f92fdc483134b758086eaf2607ded548665d78fe
    fingerprint_components:
      contract: 9f7cbe1db429ceb83aca9f23c39dd22598a8ff207cbffe0831b8fd519a447473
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
      - symbol_id: SYM-proof-cursor-agent-plugin-hooks-schema
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: source
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: source
      test_id: TEST-proof-cursor-agent-plugin-hooks-schema
      source:
        reader: json
        file: packages/cursor/agent-plugin/hooks.json
        path: /$schema
      model:
        members:
          - https://agent-plugins.org/schemas/1.1.0/hooks.schema.json
    certificate_digest: f40a1ed53f901e740f439e7928bbdaf95b453f0299f90d7523de8bad10d54c11
    claim_bindings:
      - claim_key: CLAIM-6A895D321D253EFB
        requirement_id: REQ-cursor-agent-plugin-package-v2
        fact_id: FACT-agent-plugin-hooks-schema
        binding: derived
        scope: source
        obligation:
          kind: set_relation
          members:
            - https://agent-plugins.org/schemas/1.1.0/hooks.schema.json
          operator: eq
---
Reads packages/cursor/agent-plugin/hooks.json. Kibi re-reads the same file when it ingests the certificate, so the claim stays proved only while the file still matches.