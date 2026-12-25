---
title: Differential judge, normalizer, markers, runner and job wiring tests
status: active
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-ci-differential-job-judge
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-18T15:01:36.232Z'
id: TEST-ci-differential-job-fail-pull-request
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-7091f7f6bb2bf4d14f5c1ba0
    test_id: TEST-ci-differential-job-fail-pull-request
    scope: end_to_end
    outcome: passed
    code_snapshot: e73062dfb2ef9aec096c213440636ab1e1a68a76c623a8c3d2c20b0b11de5ad6
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T04:46:19.693Z'
    finished_at: '2026-12-25T05:08:04.930Z'
    artifact_digest: 8a67ca748043080bb394bb45e5c50507b64798f75e91cc5eadb3a8c43a09b4b3
    contract_hash: 0409fb2783d301a68a526d027d73001f35266f044e18ec2418e13446378dd713
    binding_hash: 27b2cba9f1c77b0d7f7f6519baf0f0df678d60ed4a5e3251524d5e813186a4fd
    fingerprint: e872dd5903436edeec38d4241e9aa4197eb96091c172d572f04dbaee6633335e
    fingerprint_components:
      contract: 0409fb2783d301a68a526d027d73001f35266f044e18ec2418e13446378dd713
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
      - symbol_id: SYM-test-ci-differential-job-judge
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
scripts/tests/differential-*.test.ts cover the marker parser, the output normalizer, the release resolver and install, the harness, the judge and the runner end to end with fakes; scripts/tests/ci-differential-job.test.ts checks the CI job and its place in ci-required; packages/cli/tests/helpers/awkward-workspace.test.ts covers the fixture builders.
