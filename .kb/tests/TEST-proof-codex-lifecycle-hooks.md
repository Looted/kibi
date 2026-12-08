---
title: 'Source proof: kibi-codex registers its lifecycle hooks'
status: passing
tags:
  - proof
  - certificate
  - source
verification_scope: unit
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-10-27T07:49:15.254Z'
id: TEST-proof-codex-lifecycle-hooks
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-codex-lifecycle-hooks
      target: default
  success_policy: all_required_first_attempt
  kind: source
  source:
    reader: json
    file: packages/codex/hooks/hooks.json
    path: /hooks
    select: keys
  proves:
    - CLAIM-EEAA3048360DABE2
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-48ea37c2df70f5bf04a9475d
    test_id: TEST-proof-codex-lifecycle-hooks
    scope: unit
    outcome: passed
    code_snapshot: c23be6a4f88f66b02a02df7c669760f2f087c7ed6dafb0a478565c9ab226fad4
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-08T09:05:03.077Z'
    finished_at: '2026-12-08T09:06:17.003Z'
    artifact_digest: 0549d0c5155db1dd2c3d7ba5c1d852a23d1aacb33d98b081014690eb01419da6
    contract_hash: 76f6e92edd548f73405ce709f28b87181fe4c39d9354a83d8f4e58a373736e7a
    binding_hash: 2ffda5a3e25a727b016833650b1882b71f8bc12d4c19155bc41e642e7be72ecd
    fingerprint: 6002fe1fdd26f9a53f6876fda27569e29838599efa4b886e1789e19a946146bc
    fingerprint_components:
      contract: 76f6e92edd548f73405ce709f28b87181fe4c39d9354a83d8f4e58a373736e7a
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
      - symbol_id: SYM-proof-codex-lifecycle-hooks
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
      test_id: TEST-proof-codex-lifecycle-hooks
      source:
        reader: json
        file: packages/codex/hooks/hooks.json
        path: /hooks
        select: keys
      model:
        members:
          - PostToolUse
          - PreToolUse
          - SessionStart
          - Stop
          - UserPromptSubmit
    certificate_digest: b4b29f457828ab8781db0a4502205477147e1148f055bc820aed5f9210261d42
    claim_bindings:
      - claim_key: CLAIM-EEAA3048360DABE2
        requirement_id: REQ-codex-plugin-package
        fact_id: FACT-codex-lifecycle-hooks
        binding: derived
        scope: source
        obligation:
          kind: set_relation
          members:
            - PostToolUse
            - PreToolUse
            - SessionStart
            - Stop
            - UserPromptSubmit
          operator: includes
---
Reads the hook event names under /hooks in packages/codex/hooks/hooks.json. Kibi re-reads the same file when it ingests the certificate, so the claim stays proved only while the file still matches.
