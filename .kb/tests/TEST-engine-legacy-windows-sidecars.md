---
title: Windows clients wait for the sidecar files of the previous release
status: pending
priority: should
verification_scope: unit
origin:
  kind: agent
  recorded_at: '2026-12-22T21:39:07.683Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-engine-legacy-windows-sidecars
      target: default
  success_policy: all_required_first_attempt
id: TEST-engine-legacy-windows-sidecars
type: test
---
A daemon of the previous release on Windows keeps its PID file under another name; a client that missed it would start a second writer while that daemon still saves.
