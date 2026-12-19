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
    receipt_id: PR-8da02abfd5b716124714d11c
    test_id: TEST-ci-differential-job-fail-pull-request
    scope: end_to_end
    outcome: passed
    code_snapshot: 3fa48840279577ebbcf72189715f8843cc14ae8f107d2bece164d9f112f385f5
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T16:43:35.902Z'
    finished_at: '2026-12-19T16:43:36.584Z'
    artifact_digest: 889453c2113cfd9e2abadfc9a33ab84b9c5644a2c40f93184f124f2131bdf1e0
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
