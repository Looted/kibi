---
title: A skill loaded through the kibi CLI marks later operations in that workspace, and no other
status: passing
priority: should
tags:
  - telemetry
  - privacy
  - cli
  - agent-core
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-telemetry-expected-outcomes-cli
      target: default
  success_policy: all_required_first_attempt
proof_bindings:
  - symbol_id: SYM-test-kibi-telemetry-expected-outcomes-cli
    target: default
    native_id: packages/cli/tests/usage-telemetry-outcomes-e2e.test.ts::kibi CLI skill load telemetry (end to end)::a skill loaded through the CLI marks later operations in that workspace
    source_file: packages/cli/tests/usage-telemetry-outcomes-e2e.test.ts
    line: 267
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-11-13, approving the requirement statements for skill loads through the CLI and MCP and for telemetry in SkillOpt harness processes: "Ok"'
  recorded_at: '2026-11-13T10:00:00.000Z'
id: TEST-kibi-telemetry-skill-load-routes-cli
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-55433f52549c98d494ebd94e
    test_id: TEST-kibi-telemetry-skill-load-routes-cli
    scope: end_to_end
    outcome: passed
    code_snapshot: 293397dd3dd1c650b558e6705dcfa3ed4d1b24f02fc43866eca12d5328204f1d
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T16:46:15.207Z'
    finished_at: '2026-12-21T16:58:47.094Z'
    artifact_digest: 46b614d1dec9c775638147e60a4919c4daf81fe28cd67f4f48cce8349b7dafb5
    contract_hash: f60e6a5423f0b2f6f65a5f5cdfdf5a4444133304a6594f17d54e55ec8b79cdd1
    binding_hash: 97df464e909334e48acf7cb7a9f52d26c22eb77f0bb8215134ad62ceb7a8446b
    fingerprint: cec4636da50e859913822a41f7d0deed0a14a6e4c9275fd21fe65352079a0f7e
    fingerprint_components:
      contract: f60e6a5423f0b2f6f65a5f5cdfdf5a4444133304a6594f17d54e55ec8b79cdd1
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: d4bd08bc1425499bbc32ae0919831612e51e64ba0e93b58765aa13b30b5106c7
      producer: 3f1ef45ea6f7a150dff44ba43ea098e729d8dcd4e35f67bb455191a7f38609be
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv:
      - node
      - scripts/run-proof-producer.mjs
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-test-kibi-telemetry-expected-outcomes-cli
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the real `kibi` binary in two new git workspaces against a local stand-in for the PostHog batch endpoint (`packages/cli/tests/usage-telemetry-outcomes-e2e.test.ts`). The first workspace sits inside a plain parent directory.

It runs `kibi status` in the first workspace, `kibi skills load kibi-usage --format json` in the parent directory, `kibi status` in the workspace, the same load from a subdirectory of the workspace, then `kibi status` in the workspace and in the second workspace, then enough commands to make the queue due. It checks that the six events report `skill_loaded_before` false, false, false, false, true and false, and that the sent payload holds neither the parent directory's path nor the second workspace's.

The MCP side is covered by `packages/mcp/tests/server/skill-load-telemetry-routing.test.ts`: a real kibi-mcp started in a parent directory routes `kb_skills` calls to two workspaces below it, and only the workspace whose routed call loaded the skill reports `skill_loaded_before` true.
