---
title: Jev is offered as the alternative to the local semantics plugin
status: pending
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-plugin-offer-jev
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-25T01:11:45.468Z'
id: TEST-kibi-plugin-offer-jev
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-62619d98920deb22c3ad868f
    test_id: TEST-kibi-plugin-offer-jev
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:13.547Z'
    finished_at: '2026-12-31T21:49:13.512Z'
    artifact_digest: 3162aae5e3fe2d3055c69df7901f7c7a16620d992da0ea2c6433412913eab0b2
    contract_hash: f2e7afb8ea928f89dd53365348d131188eed22ab2cf616c4cae736bc52bd538c
    binding_hash: 03744a82e784e95a33b5500df32e4390e89eaefc989ba27cd4b66853fe73e477
    fingerprint: 30a09416ba1737ad656938027e7bc385ced899f4cde68f1b7a2e0d918f25b826
    fingerprint_components:
      contract: f2e7afb8ea928f89dd53365348d131188eed22ab2cf616c4cae736bc52bd538c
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
      - symbol_id: SYM-test-kibi-plugin-offer-jev
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs packages/cli/tests/consumer/plugin-offer-jev.test.ts through kibi status and kibi plan-bootstrap in a consumer workspace.
