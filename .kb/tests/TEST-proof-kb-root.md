---
title: The KB folder shall be .kb, by a regex proof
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
    - symbol_id: SYM-proof-kb-root
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-canonical-KB_ROOT
  proves:
    - CLAIM-918401B32051F8C1
origin:
  kind: agent
  recorded_at: '2026-10-28T19:01:09.046Z'
id: TEST-proof-kb-root
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-c912b384d53b146b29159570
    test_id: TEST-proof-kb-root
    scope: unit
    outcome: passed
    code_snapshot: 3a45a8cdbfb65c548aabd9b75486a333a3bcc2a33081414b9ccb544f0214380e
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-18T16:17:21.960Z'
    finished_at: '2026-12-18T16:17:22.086Z'
    artifact_digest: 8eb2e44cb163f0d8479b46192cd42e90755617a2e33db730671ecca27a0e0c54
    contract_hash: 64bf1f34501404e6150f58f56d56df001bca96ac21a30bc25b49470e7aecce72
    binding_hash: e1707dafd22c6e67a1e8c0574df39356ae6f00283f3b9e5d75081cd8eb72eb89
    fingerprint: 79eef52eef8cc4cd68c09781d2a6f1e9eb0dab5174d3e05b3386bcea8a7b4bfe
    fingerprint_components:
      contract: 64bf1f34501404e6150f58f56d56df001bca96ac21a30bc25b49470e7aecce72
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
      - symbol_id: SYM-proof-kb-root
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
      test_id: TEST-proof-kb-root
      pattern:
        symbol_id: SYM-canonical-KB_ROOT
        type: string
        value: .kb
    certificate_digest: 9de017b6742c8ee92a8dc11ed0bfa5f338f24394d05bb4da29b5f82a8132e934
    claim_bindings:
      - claim_key: CLAIM-918401B32051F8C1
        requirement_id: REQ-cli-kb-layout-paths
        fact_id: FACT-kb-root
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: .kb
---
Proves that the KB folder shall be .kb, against the code Kibi reads at ingest.