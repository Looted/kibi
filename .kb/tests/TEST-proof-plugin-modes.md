---
title: A capability plugin mode shall be replace, augment or shadow, by an exhaustive proof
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
    - symbol_id: SYM-proof-plugin-modes
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-cap-plugin-plugin-modes-52a9d01a
  proves:
    - CLAIM-9E9ED39996A9AE28
origin:
  kind: agent
  recorded_at: '2026-10-29T10:29:18.568Z'
id: TEST-proof-plugin-modes
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-c2cd8b84d3253b443b3163c5
    test_id: TEST-proof-plugin-modes
    scope: unit
    outcome: passed
    code_snapshot: 57e27edd64edd18c9c5379e4567c51e3f12fe98b74ba2922578e7909ade4b69c
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T07:34:05.034Z'
    finished_at: '2026-12-30T07:59:34.327Z'
    artifact_digest: 0f047cd48409cbe85a88a6baa474b860b04678f546a83c2e5c1e94fcb809492f
    contract_hash: a646e935cd43e6e70516845857e0e785d0fb4ebef4e533db8d20b0b66161701f
    binding_hash: ac3e323657350df941aaa714b4c68dbd8df57065f4306f63daa7658d36bf4d37
    fingerprint: 19d6c576a790263d952d7c4d84d209f5740a3f66d85d058aa0501d7a8bde1ef7
    fingerprint_components:
      contract: a646e935cd43e6e70516845857e0e785d0fb4ebef4e533db8d20b0b66161701f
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
      - symbol_id: SYM-proof-plugin-modes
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
      test_id: TEST-proof-plugin-modes
      domain:
        symbol_id: SYM-cap-plugin-plugin-modes-52a9d01a
        members:
          - replace
          - augment
          - shadow
      results:
        - member: replace
          outcome: passed
        - member: augment
          outcome: passed
        - member: shadow
          outcome: passed
    certificate_digest: 26e69dbf114b6371653b3a8a4f377e8104c6d837f552a506a62ed0aaed25625c
    claim_bindings:
      - claim_key: CLAIM-9E9ED39996A9AE28
        requirement_id: REQ-capability-plugin-vocabulary-v2
        fact_id: FACT-plugin-modes-0df34162
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - augment
            - replace
            - shadow
---
Proves that a capability plugin mode shall be replace, augment or shadow, against the code Kibi reads at ingest.