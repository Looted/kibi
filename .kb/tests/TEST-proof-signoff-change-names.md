---
title: A signoff change shall be new, changed, affected or retired, by an exhaustive proof
status: passing
tags:
  - proof
  - certificate
  - exhaustive
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-signoff-change-names
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-cli-signoff-model-signoff-change-labels
  proves:
    - CLAIM-B8B22A3C064D6B6B
origin:
  kind: agent
  recorded_at: '2026-10-28T22:22:02.645Z'
id: TEST-proof-signoff-change-names
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-1d900733be5d6006307976da
    test_id: TEST-proof-signoff-change-names
    scope: unit
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:03:55.237Z'
    finished_at: '2026-12-30T22:53:44.826Z'
    artifact_digest: c5a76d29a38b7575cf076f80c0eb1210c915cb1fa7d6f9c3e1a1d2e299fab9e1
    contract_hash: d38962e5661b49911f05f04c4a14e97df1a73d5aecc1df173448f1d081011acf
    binding_hash: 08729896f44cdb73b05d8129f13c87b701be73ecb2ff1ff4d179e89dd07e446a
    fingerprint: 45e13fc932b1af4769078b47b44e8fcc6b0d1927ee011a8811ae9ea5d46a949e
    fingerprint_components:
      contract: d38962e5661b49911f05f04c4a14e97df1a73d5aecc1df173448f1d081011acf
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
      - symbol_id: SYM-proof-signoff-change-names
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: exhaustive
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: exhaustive
      test_id: TEST-proof-signoff-change-names
      domain:
        symbol_id: SYM-cli-signoff-model-signoff-change-labels
        members:
          - new
          - changed
          - affected
          - retired
      results:
        - member: new
          outcome: passed
        - member: changed
          outcome: passed
        - member: affected
          outcome: passed
        - member: retired
          outcome: passed
    certificate_digest: 343171dd519e9d0cce2e7703bb15e1478e5381b52911f8f0fabc3283fdef13ad
    claim_bindings:
      - claim_key: CLAIM-B8B22A3C064D6B6B
        requirement_id: REQ-kibi-signoff-labels
        fact_id: FACT-signoff-change-names
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - affected
            - changed
            - new
            - retired
---
Proves that a signoff change shall be new, changed, affected or retired, against the code Kibi reads at ingest.