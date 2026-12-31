---
title: Hook manager detection, printed manager configuration and doctor diagnosis
status: passing
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  recorded_at: '2026-10-29T18:38:31.498Z'
id: TEST-git-hook-manager-integration
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-git-hook-manager-integration-verifier
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-bba2984cea613b7f3f662d42
    test_id: TEST-git-hook-manager-integration
    scope: end_to_end
    outcome: passed
    code_snapshot: 90d0f75a7caec1e3c8f881e9e18c3e6a64e23dabcf38d15a93e7b778c642a6f4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T17:25:04.310Z'
    finished_at: '2026-12-31T17:55:37.296Z'
    artifact_digest: 906bb92f8e0578c34e27d038b235591942d8a7c562f1f8ade2251a2770543c7d
    contract_hash: 274c3e20d52f125c4fc5e8e45f6076336107a48da658e6140e7b1b8714727c85
    binding_hash: b077f085197fe206a6b5326d566578b727416ef23365c793e8f65f9a3342216c
    fingerprint: c4b289555f3963c9af841c5de44a65c7751f292362b6a5a882d44e860bf0f936
    fingerprint_components:
      contract: 274c3e20d52f125c4fc5e8e45f6076336107a48da658e6140e7b1b8714727c85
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
      - symbol_id: SYM-git-hook-manager-integration-verifier
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs `kibi init` and `kibi doctor` in real Git repositories set up for lefthook, husky and the pre-commit framework, checks that init writes no hooks and prints the manager configuration, executes the printed lefthook and pre-commit commands with a stand-in runner, and checks doctor's verdicts on the manager configuration (packages/cli/tests/commands/hook-managers.test.ts).