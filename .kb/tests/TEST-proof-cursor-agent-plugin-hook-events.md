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
---
Reads packages/cursor/agent-plugin/hooks.json. Kibi re-reads the same file when it ingests the certificate, so the claim stays proved only while the file still matches.