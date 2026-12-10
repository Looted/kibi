---
title: 'Source proof: kibi-claude registers its lifecycle hooks'
status: passing
tags:
  - proof
  - certificate
  - source
verification_scope: unit
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-10-27T07:43:58.041Z'
id: TEST-proof-claude-lifecycle-hooks
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-claude-lifecycle-hooks
      target: default
  success_policy: all_required_first_attempt
  kind: source
  source:
    reader: json
    file: packages/claude/hooks/hooks.json
    path: /hooks
    select: keys
  proves:
    - CLAIM-CBAE2462F2FAD2EE
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-cf978a15be5e2b54ab3509b0
    test_id: TEST-proof-claude-lifecycle-hooks
    scope: unit
    outcome: passed
    code_snapshot: 2bc97b12e9d01a44e918c311f070f56100e363a559878c842137f11289060215
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-10T04:49:59.434Z'
    finished_at: '2026-12-10T05:07:52.455Z'
    artifact_digest: 5eca9aedb1d7af2ba2ff2ed42272ed9507895dccc59c0960e67b8123ed463651
    contract_hash: fead50119030a5b6ae6cbf8062689e4e2e2eec4c00171a93d23792692268e637
    binding_hash: 28383e432df5bb98dd6bd83634f4be9405882bd2e13fb1831c6de7bc53325a18
    fingerprint: 05e416552899d98801b9991313b7512e95e9317ed5eef5e66ffb6e00328db6d3
    fingerprint_components:
      contract: fead50119030a5b6ae6cbf8062689e4e2e2eec4c00171a93d23792692268e637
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
      - symbol_id: SYM-proof-claude-lifecycle-hooks
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: source
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: source
      test_id: TEST-proof-claude-lifecycle-hooks
      source:
        reader: json
        file: packages/claude/hooks/hooks.json
        path: /hooks
        select: keys
      model:
        members:
          - MessageDisplay
          - PostToolUse
          - PreToolUse
          - SessionStart
          - Stop
          - UserPromptSubmit
    certificate_digest: 355d5e80d938a0d522402fe7a0a7458511276269ab033908a8bbb7347b8684ce
    claim_bindings:
      - claim_key: CLAIM-CBAE2462F2FAD2EE
        requirement_id: REQ-claude-plugin-package
        fact_id: FACT-claude-lifecycle-hooks
        binding: derived
        scope: source
        obligation:
          kind: set_relation
          members:
            - PostToolUse
            - PreToolUse
            - SessionStart
            - Stop
            - UserPromptSubmit
          operator: includes
---
Reads the hook event names under /hooks in packages/claude/hooks/hooks.json and checks the five lifecycle events are registered.