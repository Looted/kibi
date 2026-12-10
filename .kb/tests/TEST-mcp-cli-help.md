---
id: TEST-mcp-cli-help
title: kibi-mcp help exits cleanly in workspace and packed installs
status: passing
created_at: 2026-04-17T12:00:00.000Z
updated_at: 2026-04-17T12:00:00.000Z
tags:
  - mcp
  - cli
  - regression
links:
  - type: validates
    target: SCEN-mcp-cli-help
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-mcp-cli-help
      target: default
  success_policy: all_required_first_attempt
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-ca49dcc6732a0cef4dcfdaf7
    test_id: TEST-mcp-cli-help
    scope: end_to_end
    outcome: passed
    code_snapshot: 2bc97b12e9d01a44e918c311f070f56100e363a559878c842137f11289060215
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-10T04:49:59.434Z'
    finished_at: '2026-12-10T05:07:52.455Z'
    artifact_digest: 5eca9aedb1d7af2ba2ff2ed42272ed9507895dccc59c0960e67b8123ed463651
    contract_hash: 4d5bdf0192c0e9dfeb46523808093cf45e8fd0986b879f7f1580d9cfdfadfc30
    binding_hash: 2f0143817dac5e6f118f40ebf256df28d7ef27d52fe79057dab3f10d82abd439
    fingerprint: ad81c4249cdcf903dd8ce7e4b481127bd853e96da1e9cbb43cb11114acd2a783
    fingerprint_components:
      contract: 4d5bdf0192c0e9dfeb46523808093cf45e8fd0986b879f7f1580d9cfdfadfc30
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
      - symbol_id: SYM-e2e-mcp-cli-help
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
---
The test verifies that the `kibi-mcp` binary correctly handles help requests without entering an interactive loop.

**Coverage:**
- Verified in `packages/mcp/tests/cli-help.test.ts` (workspace)
- Verified in `documentation/tests/e2e/packed/mcp-cli-help.test.ts` (packed tarball)
- Verifies that help flags (`--help`, `-h`) result in exit code 0
- Verifies that usage information is output to the console
- Verifies that the process terminates automatically.
