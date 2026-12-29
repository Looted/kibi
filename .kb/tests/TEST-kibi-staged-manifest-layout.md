---
title: Staged check refuses a drifted symbols manifest and Kibi writers keep it canonical
status: active
origin:
  kind: agent
  recorded_at: '2026-12-29T04:59:19.923Z'
id: TEST-kibi-staged-manifest-layout
type: test
priority: should
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-staged-manifest-layout
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-ff900e9d5358cb873f732936
    test_id: TEST-kibi-staged-manifest-layout
    scope: end_to_end
    outcome: passed
    code_snapshot: 8fb732a5718b9b3d5d803d698efff452933ac637c1eb744b8a3b340451ff567d
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-29T12:00:20.753Z'
    finished_at: '2026-12-29T12:00:36.431Z'
    artifact_digest: 2d87e5896ff62adf655c1e622786858d972d60670bc59ef362f06ca0f7eba686
    contract_hash: fa5ccc4788e1eaa9ae0747471de6db4594232b768992cbd5b53d84f35f155f50
    binding_hash: 402a5d92f6849b47d67dfc24ff456547f820df6a7930d91e156c1d9fb29866a9
    fingerprint: 66597fe539d56f9c1af5f351df16662c6fec6c1c10fd068a8abdf18e8e196d50
    fingerprint_components:
      contract: fa5ccc4788e1eaa9ae0747471de6db4594232b768992cbd5b53d84f35f155f50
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
      - symbol_id: SYM-test-kibi-staged-manifest-layout
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Spawns kibi check --staged on a staged .kb/symbols.yaml out of the canonical layout and asserts exit 1 with symbols-manifest-layout; runs kibi upsert and kibi merge-driver and asserts the manifest they write passes the generated-manifest check.

Files: packages/cli/tests/commands/check-staged-gate-cli.test.ts, packages/cli/tests/commands/symbols-manifest-writers.test.ts.