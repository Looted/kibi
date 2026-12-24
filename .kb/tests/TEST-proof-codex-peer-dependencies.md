---
title: 'Source proof: kibi-codex peer dependencies'
status: passing
tags:
  - proof
  - certificate
  - source
verification_scope: unit
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-10-27T07:49:25.006Z'
id: TEST-proof-codex-peer-dependencies
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-codex-peer-dependencies
      target: default
  success_policy: all_required_first_attempt
  kind: source
  source:
    reader: json
    file: packages/codex/package.json
    path: /peerDependencies
    select: keys
  proves:
    - CLAIM-1C48323C5923BA5F
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-e490d32af9ccba9d31d2eec5
    test_id: TEST-proof-codex-peer-dependencies
    scope: unit
    outcome: passed
    code_snapshot: 64a062107979b17e36965dc907f9940d433b62428f04561a2ea9bbd5fce16089
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-24T04:45:34.271Z'
    finished_at: '2026-12-24T05:05:38.551Z'
    artifact_digest: 6dcae24450e9309c059eab966fba271a767424beae93207a08cd95f623c82cde
    contract_hash: 525d4ac313f74059afa982cc3822f79e169f660b507d8c2d73ba93baf968e929
    binding_hash: db80d83b5a8b54e5bbbc29b1622b873ab30b3a84d5ae181da9463ddc472910f9
    fingerprint: 14f042ffc496f01a25caa6de804dd4012d1e2c984426eaefdc9861b5a6f2e02e
    fingerprint_components:
      contract: 525d4ac313f74059afa982cc3822f79e169f660b507d8c2d73ba93baf968e929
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
      - symbol_id: SYM-proof-codex-peer-dependencies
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
      test_id: TEST-proof-codex-peer-dependencies
      source:
        reader: json
        file: packages/codex/package.json
        path: /peerDependencies
        select: keys
      model:
        members:
          - '@getkibi/cli'
          - '@getkibi/mcp'
    certificate_digest: d862a9c04758e409fb7e7b690a0dff7f291adbd1d75d9e07e245f5b1767d53e3
    claim_bindings:
      - claim_key: CLAIM-1C48323C5923BA5F
        requirement_id: REQ-codex-plugin-package
        fact_id: FACT-codex-peer-dependencies
        binding: derived
        scope: source
        obligation:
          kind: set_relation
          members:
            - '@getkibi/cli'
            - '@getkibi/mcp'
          operator: eq
---
Reads the peer dependency names in packages/codex/package.json. Kibi re-reads the same file when it ingests the certificate, so the claim stays proved only while the file still matches.