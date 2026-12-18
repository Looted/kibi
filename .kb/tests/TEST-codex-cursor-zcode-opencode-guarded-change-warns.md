---
title: The Codex, Cursor, ZCode and OpenCode hooks warn the agent about a change of the Kibi level or a lowered required_evidence
status: passing
verification_scope: end_to_end
verification_perspective: internal
tags:
  - levels
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-codex-cursor-zcode-opencode-guarded-change-warns
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-18T21:00:41.080Z'
id: TEST-codex-cursor-zcode-opencode-guarded-change-warns
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-66c4f4b613fd8bc72da341ac
    test_id: TEST-codex-cursor-zcode-opencode-guarded-change-warns
    scope: end_to_end
    outcome: passed
    code_snapshot: cd7297c54a054c1b153c7960d181eee8f5cae547df5500d5f45beb332a09f80d
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-18T23:02:36.655Z'
    finished_at: '2026-12-18T23:15:04.347Z'
    artifact_digest: de260d16fb39fab751fb17ce815fd42f65cabf7cc685bac1a37e0a7c927d8bd8
    contract_hash: 779fb839ff247bffe3e549f38601cdf72268900fe0fec85b56903a5d8c57b6b6
    binding_hash: e5679d25065914fadde5ddbba4143cbbda3b6f372df03aa829547c8571e7e4dd
    fingerprint: 6f12fa756614522b588ce96c767250b21e165d5051841886df212a1b8a27c6f0
    fingerprint_components:
      contract: 779fb839ff247bffe3e549f38601cdf72268900fe0fec85b56903a5d8c57b6b6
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
      - symbol_id: SYM-test-codex-cursor-zcode-opencode-guarded-change-warns
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Automated verification lives in the `Kibi level and required evidence` suites of the Codex, Cursor, ZCode and OpenCode hook tests (and agent-core `level-guard.test.ts` for the shared text). They check that the hook warns the agent that the change is the person's decision and that kibi check --staged blocks the commit until they approve it, and that it does not prompt the person, deny the call or stop it.