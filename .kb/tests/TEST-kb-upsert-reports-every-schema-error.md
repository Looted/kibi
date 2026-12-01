---
title: kb_upsert every-schema-error tests
status: passing
priority: should
tags:
  - cost
  - hooks
verification_scope: end_to_end
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-12-01T21:33:08.898Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kb-upsert-reports-every-schema-error
      target: default
  success_policy: all_required_first_attempt
id: TEST-kb-upsert-reports-every-schema-error
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-88d4ac3dfaedb9c9c1ed05d0
    test_id: TEST-kb-upsert-reports-every-schema-error
    scope: end_to_end
    outcome: passed
    code_snapshot: be5fc6984d8b4a3182e5711d2825762b46d74a133089a0ca94e4bdf471b9a9af
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-01T22:00:10.964Z'
    finished_at: '2026-12-01T22:00:11.488Z'
    artifact_digest: ecbe36e91040d033418150c9605ed8a2749f786f9e153a63d3a88003282d703b
    contract_hash: c443348c624c47f35d23530cc5e91b907091de8d5cc82cc3b80ff54740a79abc
    binding_hash: 22be1ace5517819097582e40616b5d39c3a1e2a1c23e35a7fd3bf56152f5fdd2
    fingerprint: 7a6a33c61950f6d857378120685469e5f0ca4c4ed34d0c02bce6db2a2d2c36e6
    fingerprint_components:
      contract: c443348c624c47f35d23530cc5e91b907091de8d5cc82cc3b80ff54740a79abc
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
      - symbol_id: SYM-test-kb-upsert-reports-every-schema-error
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
The golden upsert validation cases compare the whole rejection (code, message and telemetry issues) for inputs that hit every error formatter: a proof contract missing four fields now names all four with its unknown property in one rejection, a relationship missing both ends names both, and a type-restricted field reports only the restriction, not the branch error or its value error; several unknown properties are listed once (packages/cli/tests/operations-mutation/mutation/validation.test.ts). The compile-intent golden shows the same in a plan step that cannot be applied (packages/cli/tests/operations-mutation/planning/compile-intent.test.ts).

A false pass would be a golden regenerated over a validator that accepts more than before; every accepted case in the golden is unchanged.
