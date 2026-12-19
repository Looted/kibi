---
title: A kb_search result leads with what governs
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - search
  - answer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-search-result-leads-with-governing
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-16T09:46:49.869Z'
id: TEST-search-result-leads-with-governing
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-42b1325b98d8a510e71d298a
    test_id: TEST-search-result-leads-with-governing
    scope: end_to_end
    outcome: passed
    code_snapshot: be38fea61b25fac6d67f745638323e7a142d1f9f0dfb4465e8851d546c55b2cd
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-18T22:11:46.354Z'
    finished_at: '2026-12-18T22:11:53.444Z'
    artifact_digest: 4101f8d5e6b1eb735026edebc7ac8e976286d61742e04fa819a9daa627fe9970
    contract_hash: 80ee0111ef8034ec93b3f1f9a82e85801f66d4d79f6394f8bdf12e78ff943b76
    binding_hash: c7600b70967d294cc64340eefaf77e847772b7309218b3a68747c67a065c931c
    fingerprint: be42775bcb3c3f1aeaaa5d66276dfbda0310ff90430fbd75d591798b92e6c74f
    fingerprint_components:
      contract: 80ee0111ef8034ec93b3f1f9a82e85801f66d4d79f6394f8bdf12e78ff943b76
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
      - symbol_id: SYM-test-search-result-leads-with-governing
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-search-result-leads-with-governing: see the scenarios it validates.