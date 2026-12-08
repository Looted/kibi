---
title: 'Source proof: the kibi-codex manifest declares its plugin parts'
status: passing
tags:
  - proof
  - certificate
  - source
verification_scope: unit
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-10-27T07:48:56.084Z'
id: TEST-proof-codex-manifest-fields
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-codex-manifest-fields
      target: default
  success_policy: all_required_first_attempt
  kind: source
  source:
    reader: json
    file: packages/codex/.codex-plugin/plugin.json
    path: ''
    select: keys
  proves:
    - CLAIM-AEF7587DBC190FD1
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-71861f6b8057830049d812c9
    test_id: TEST-proof-codex-manifest-fields
    scope: unit
    outcome: passed
    code_snapshot: e555afd7e89285a8a7ecadcfcfaddbf9a0f1ac566fc3080e0b85a8b89074523c
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-08T19:32:14.127Z'
    finished_at: '2026-12-08T19:33:10.020Z'
    artifact_digest: 865df69cac720c17e2e2e52d85f375a03fcec9d7c43a1a3897ac2c9be6e19358
    contract_hash: d827e7249b61b847ea0e7dc2762b61c339162f249ae4523e9431c935a1702a0b
    binding_hash: 82f5a5fbb447af2d0d204dad682d7ca0a449aa03141b7ce634300e0a470dd1ae
    fingerprint: 8130e931cb9fd396091c1eb9bf5c187357ad1b76d3cff92602962f9a5f365fdc
    fingerprint_components:
      contract: d827e7249b61b847ea0e7dc2762b61c339162f249ae4523e9431c935a1702a0b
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
      - symbol_id: SYM-proof-codex-manifest-fields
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
      test_id: TEST-proof-codex-manifest-fields
      source:
        reader: json
        file: packages/codex/.codex-plugin/plugin.json
        path: ''
        select: keys
      model:
        members:
          - author
          - description
          - homepage
          - hooks
          - interface
          - keywords
          - license
          - mcpServers
          - name
          - repository
          - skills
          - version
    certificate_digest: 8dec67353de158b36ec224004ee65de9e6a77fb9af3683cc03b54fa8463fbfe5
    claim_bindings:
      - claim_key: CLAIM-AEF7587DBC190FD1
        requirement_id: REQ-codex-plugin-package
        fact_id: FACT-codex-manifest-declares-plugin-parts
        binding: derived
        scope: source
        obligation:
          kind: set_relation
          members:
            - hooks
            - mcpServers
            - skills
          operator: includes
---
Reads the top-level fields of packages/codex/.codex-plugin/plugin.json. Kibi re-reads the same file when it ingests the certificate, so the claim stays proved only while the file still matches.
