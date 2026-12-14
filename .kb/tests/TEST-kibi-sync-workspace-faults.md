---
title: kibi sync stops on a workspace fault tests
status: pending
priority: must
tags:
  - sync
  - quarantine
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-sync-workspace-faults-integration
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-14T11:13:26.750Z'
id: TEST-kibi-sync-workspace-faults
type: test
---
Tests sync a workspace with a healthy requirement beside a pending-source receipt whose path escapes the workspace, and beside an unresolved Git conflict: each stops the whole sync with its error code and publishes nothing.