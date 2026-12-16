---
title: Asynchronous plan apply preflight tests
status: passing
priority: must
tags:
  - mcp
  - bootstrap
  - apply
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-mcp-apply-plan-async-preflight
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-10-07T19:01:28.649Z'
id: TEST-mcp-apply-plan-async-preflight
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-ed62fa2b931fb017524dc473
    test_id: TEST-mcp-apply-plan-async-preflight
    scope: end_to_end
    outcome: passed
    code_snapshot: 3553cf2cffd4a48045bd6fb21d441e78275048712711de49c2231522adde7f67
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-16T19:53:56.300Z'
    finished_at: '2026-12-16T20:02:07.514Z'
    artifact_digest: dd70c6bcc47952f1b941b1c2dcead21064f0eb458cc7004f55e6cc3dedbdb941
    contract_hash: dcfb6a89a323b7967bcfb849d6051f5ccc4beb84dedb8b7855d14ea26c267ff2
    binding_hash: ed18c87c3d55aac9a71fc7cd8fde4ac5c672ad0123cdf816427cd5512dbbe95c
    fingerprint: 4b9d15ecb80541bb0a3900343462d8b92d8213205d9646c8849cf485986791aa
    fingerprint_components:
      contract: dcfb6a89a323b7967bcfb849d6051f5ccc4beb84dedb8b7855d14ea26c267ff2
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
      - symbol_id: SYM-test-mcp-apply-plan-async-preflight
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs `packages/mcp/tests/server/kb-apply-plan-async-preflight.test.ts`, which calls the registered `kb_apply_plan` handler with `async: true` and a bootstrap plan whose approved hash is missing, malformed, or mismatched, and checks that the call fails and the apply never runs.
