---
title: kb_plan_bootstrap offers offline semantic and onboarding plugins, enriches plans, and excludes networked providers
status: passing
verification_scope: end_to_end
verification_perspective: consumer
tags:
  - plugins
  - bootstrap
  - onboarding
  - offline
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-bootstrap-offline-plugins
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-22T11:00:26.748Z'
id: TEST-bootstrap-offline-plugins
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-bbcf99e1ffcb9014bd1739ed
    test_id: TEST-bootstrap-offline-plugins
    scope: end_to_end
    outcome: passed
    code_snapshot: c9a7ee462178907f12bf283295e30e9746910b4c6b6b50df342a18530fc8187e
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-24T22:46:03.710Z'
    finished_at: '2026-12-24T22:46:23.651Z'
    artifact_digest: 95698d35f9527830248bbae488147ac3ec62b1394d6e74e50ace5b36e04ce1f9
    contract_hash: c532efea5b7dbcfffe3acc00eaca8464c737990e865928fe865013069cc1e6dd
    binding_hash: 06bd3c640c2173aec9faf1923dc93328cfaedb54e2e7193c56063ea357a89690
    fingerprint: 39348f6ccb733e6fab9d2e3574529896932c889fd9f8191feed246a203c43c47
    fingerprint_components:
      contract: c532efea5b7dbcfffe3acc00eaca8464c737990e865928fe865013069cc1e6dd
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
      - symbol_id: SYM-test-bootstrap-offline-plugins
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
End-to-end spawned CLI JSON route test (kibi plan-bootstrap --input -) verifying offline plugin offers, KLSM v3 and KLOM v1 candidate enrichment, closed-set validation, and exclusion of networked capability providers.