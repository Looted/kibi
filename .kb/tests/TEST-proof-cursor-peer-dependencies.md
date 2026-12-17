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
    receipt_id: PR-6c051062cf170db606bc113f
    test_id: TEST-proof-cursor-peer-dependencies
    scope: unit
    outcome: passed
    code_snapshot: 7b136ee8c1d7cdc12fe1249e62593b356f1cb71360348b222bed836417d75fca
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-17T16:36:28.383Z'
    finished_at: '2026-12-17T16:59:48.816Z'
    artifact_digest: 4daa88a25244050d86673efe15f1c8b0427592c2e25b9f43c1721690c6542e41
    contract_hash: 6b52bd3765c8d47071cb9f73b0ca2ced0b417cfcaaaff90027e3ad9d319961b8
    binding_hash: f23bf60f1b181b21d8c957de37274bdd284bc33292c26c7fc4fa4371fc60a475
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