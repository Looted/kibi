---
title: kibi CLI --json alias and --format conflict tests
status: passing
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - cli
origin:
  kind: agent
  recorded_at: '2026-11-22T17:42:58.076Z'
id: TEST-cli-json-format-alias
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-cli-json-format-alias
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-92fa3c1ceca9a0eef5c6d509
    test_id: TEST-cli-json-format-alias
    scope: end_to_end
    outcome: passed
    code_snapshot: 2bc97b12e9d01a44e918c311f070f56100e363a559878c842137f11289060215
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-10T04:49:59.434Z'
    finished_at: '2026-12-10T05:07:52.455Z'
    artifact_digest: 5eca9aedb1d7af2ba2ff2ed42272ed9507895dccc59c0960e67b8123ed463651
    contract_hash: ed4244ff99d4cad64413b6929aec38bc6baab9c970704eb13cad89ecece1d924
    binding_hash: b9e6014e63f3fb782b042a4c631d198dd85b5e706b1cb94c3a3ef85380d83782
    fingerprint: b12efca57b4d0d40890bc05e4d8919e429cab87a2c5fa72aef160332f38753e3
    fingerprint_components:
      contract: ed4244ff99d4cad64413b6929aec38bc6baab9c970704eb13cad89ecece1d924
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
      - symbol_id: SYM-test-cli-json-format-alias
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs `packages/cli/tests/cli-json-alias.test.ts` (the alias folds into `format: json` and drops the flag; the guard refuses `--json` with an explicit non-json `--format` and allows `--json` alone, with `--format json`, and with a default format) and `packages/cli/tests/cli-conflict.test.ts` (the real CLI exits 2 with the conflict message for `kibi status --json --format table`).
