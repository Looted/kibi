---
title: 'Source proof: the portable hooks.json registers its events'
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
    - symbol_id: SYM-proof-cursor-agent-plugin-hook-events
      target: default
  success_policy: all_required_first_attempt
  kind: source
  source:
    reader: json
    file: packages/cursor/agent-plugin/hooks.json
    path: /hooks
    select: keys
  proves:
    - CLAIM-85FAC420FAF88C84
origin:
  kind: agent
  recorded_at: '2026-12-25T01:30:06.651Z'
id: TEST-proof-cursor-agent-plugin-hook-events
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-7f504426b1272552cf06d817
    test_id: TEST-proof-cursor-agent-plugin-hook-events
    scope: unit
    outcome: passed
    code_snapshot: 010905360b534415dbe716b2d4d9f2de4ade9aa3ee27bc2f35d36e0fd5454d05
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T02:44:05.639Z'
    finished_at: '2026-12-25T02:44:05.777Z'
    artifact_digest: 856bb4599e133973692601624b67c7db8b68bae842036ea243d20ec35f63ecdf
    contract_hash: 6467fb161f5602c62d89b9598909991605f5db37f90d252c64579719d8c235cb
    binding_hash: ca5fb91e69a976d66c12d59486e549328770cd2d08bf98b7de60efc9367fad64
    fingerprint: da3e9487dd343683cc565c36cc3c373a683c2172eb997d0e2f298445281e7ee9
    fingerprint_components:
      contract: 6467fb161f5602c62d89b9598909991605f5db37f90d252c64579719d8c235cb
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
      - symbol_id: SYM-proof-cursor-agent-plugin-hook-events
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
      test_id: TEST-proof-cursor-agent-plugin-hook-events
      source:
        reader: json
        file: packages/cursor/agent-plugin/hooks.json
        path: /hooks
        select: keys
      model:
        members:
          - PostToolUse
          - PreToolUse
          - SessionStart
          - Stop
          - UserPromptSubmit
    certificate_digest: a34ba141e3c2b311fc1263ad0b6efd47c850e9917e7e840745e62f4e886e7b7a
    claim_bindings:
      - claim_key: CLAIM-85FAC420FAF88C84
        requirement_id: REQ-cursor-agent-plugin-package-v2
        fact_id: FACT-agent-plugin-hook-events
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
          operator: eq
---
Reads packages/cursor/agent-plugin/hooks.json. Kibi re-reads the same file when it ingests the certificate, so the claim stays proved only while the file still matches.