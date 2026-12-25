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
---
Reads packages/cursor/agent-plugin/hooks.json. Kibi re-reads the same file when it ingests the certificate, so the claim stays proved only while the file still matches.