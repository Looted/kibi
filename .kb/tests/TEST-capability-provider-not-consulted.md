---
title: A provider that was not consulted is named on the CLI route and by every composition
status: passing
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-provider-not-consulted-cli
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-25T09:23:25.822Z'
id: TEST-capability-provider-not-consulted
type: test
---
Spawned CLI JSON route test of an activated Jev plugin without its key (model-requirement, semantic-advisor, doctor), and unit tests of every reason in each composition.
