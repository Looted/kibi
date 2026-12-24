---
title: Hook paths, Cursor hooks and the Vibe guard ignore files of a nested checkout
status: passing
text_ref: packages/agent-core/tests/nested-checkout-paths.test.ts
verification_scope: integration
verification_perspective: internal
tags:
  - hooks
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-unit-test-agent-hooks-nested-checkout
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-23T03:11:16.753Z'
id: TEST-agent-hooks-nested-checkout
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-59545e1609049a450ab31283
    test_id: TEST-agent-hooks-nested-checkout
    scope: integration
    outcome: passed
    code_snapshot: 25612743c389e7b8a621ee93ec95eedc421936c30f2a915f5bff98abe0e47d33
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-23T23:05:19.059Z'
    finished_at: '2026-12-23T23:06:42.702Z'
    artifact_digest: a1d5dea2f847bcc3623f6f935f15c8822250168083055b2e14a92da50ee52aac
    contract_hash: fb9279ba33eb161af1faf5ed50ea00f980a59a5a19863c12a3ef241dd45b00fc
    binding_hash: 7faeba78a540bb33a717b69d93edffef2c68fb063f85c0b8cdf4c7b2de491497
    fingerprint: 033cf35e902f0465eed26533ba08c111977de180b5c9bdc556bd419c9b45ba8d
    fingerprint_components:
      contract: fb9279ba33eb161af1faf5ed50ea00f980a59a5a19863c12a3ef241dd45b00fc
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
      - symbol_id: SYM-unit-test-agent-hooks-nested-checkout
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
A file below a nested Git checkout or Kibi workspace, or reached through a symlink leading out of the workspace, is not a workspace path for the shared hook path check; the Cursor hooks give no note and no follow-up for it, and the Vibe guard does not count it as a source edit.