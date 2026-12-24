---
title: Upsert unknown field guidance and skill example tests
status: passing
priority: must
tags:
  - upsert
  - validation
  - skills
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-upsert-unknown-field-guidance
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-10-07T12:28:27.437Z'
id: TEST-upsert-unknown-field-guidance
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-6c64985674c6a43e27da556a
    test_id: TEST-upsert-unknown-field-guidance
    scope: end_to_end
    outcome: passed
    code_snapshot: 3b0bf816fcc0b6f93d2966bbe13d278f67947fb995dfe03e2a730649d4860958
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-24T19:27:29.679Z'
    finished_at: '2026-12-24T20:21:55.620Z'
    artifact_digest: 919c6d2c23cd39051bc05c68c6b88d68a820eaa5a04a94bc64291e1e5b4b2ecf
    contract_hash: 96b7873c19c7fbe6a61930662f30584de2e4ba6457a823495417caa8b93a0f65
    binding_hash: 88091744539e52f6ab2d83ef84774da4b345d1f82ade5f289ef9139d16b2fc79
    fingerprint: 025fb1466a1df834b05cc084557c3048895e51a5fcc62a1fecf00adcce5c1fed
    fingerprint_components:
      contract: 96b7873c19c7fbe6a61930662f30584de2e4ba6457a823495417caa8b93a0f65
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
      - symbol_id: SYM-test-upsert-unknown-field-guidance
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the real upsert validator on scenarios and requirements with prose and non-prose unknown properties and checks the error names each one and the document.body hint appears only for prose keys; it then reads the scenario example from the kibi-bootstrap SKILL.md, validates it as an upsert and checks its body passes the entity context rule (packages/cli/tests/operations/upsert-unknown-property-guidance.test.ts).

A false pass would be a test using its own copy of the example; the suite parses the skill file.