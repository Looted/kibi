---
title: Telemetry events carry the packed build commit or null
status: active
origin:
  kind: agent
  recorded_at: '2027-01-01T00:39:04.254Z'
id: TEST-kibi-telemetry-build-commit
type: test
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-telemetry-build-commit
      target: default
  success_policy: all_required_first_attempt
---
Reads the build commit from a stamped package manifest, asserts null for an unstamped or foreign manifest, and asserts that packing stamps the commit into every packed manifest only for Kibi's own checkout.