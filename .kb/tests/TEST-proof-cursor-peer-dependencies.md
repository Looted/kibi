---
title: 'Source proof: kibi-cursor peer dependencies'
status: passing
tags:
  - proof
  - certificate
  - source
verification_scope: unit
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-10-27T07:53:42.193Z'
id: TEST-proof-cursor-peer-dependencies
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-cursor-peer-dependencies
      target: default
  success_policy: all_required_first_attempt
  kind: source
  source:
    reader: json
    file: packages/cursor/package.json
    path: /peerDependencies
    select: keys
  proves:
    - CLAIM-9D84E433B4B4CC28
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-e73d93859ee165c5653f1900
    test_id: TEST-proof-cursor-peer-dependencies
    scope: unit
    outcome: passed
    code_snapshot: 3b48ec20b546353a08268ef73d8f23655891bb0daeb5d73ea01858404caaca01
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-16T04:46:35.329Z'
    finished_at: '2026-12-16T05:04:32.961Z'
    artifact_digest: e923f3ca80424ee20f79674b243b77f2d7f1a91f534220a26934ff2fded6becd
    contract_hash: 6b52bd3765c8d47071cb9f73b0ca2ced0b417cfcaaaff90027e3ad9d319961b8
    binding_hash: 9dafedb5dbdabbc352707bf93da0de709e3b5c8b9c1bf1f2066c5d5e8e39b3f4
    fingerprint: 3a7bf3a99bcc257c64f1866f6cd886b19150755871b02ba9f123a3777630dfd2
    fingerprint_components:
      contract: 6b52bd3765c8d47071cb9f73b0ca2ced0b417cfcaaaff90027e3ad9d319961b8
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
      - symbol_id: SYM-proof-cursor-peer-dependencies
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
      test_id: TEST-proof-cursor-peer-dependencies
      source:
        reader: json
        file: packages/cursor/package.json
        path: /peerDependencies
        select: keys
      model:
        members:
          - '@getkibi/cli'
          - '@getkibi/mcp'
    certificate_digest: a66176d5303692b934181c3e3aee4eb7257906df669dbb7aa7632f5d626c1e09
    claim_bindings:
      - claim_key: CLAIM-9D84E433B4B4CC28
        requirement_id: REQ-cursor-plugin-package
        fact_id: FACT-cursor-peer-dependencies
        binding: derived
        scope: source
        obligation:
          kind: set_relation
          members:
            - '@getkibi/cli'
            - '@getkibi/mcp'
          operator: eq
---
Reads the peer dependency names in packages/cursor/package.json. Kibi re-reads the same file when it ingests the certificate, so the claim stays proved only while the file still matches.