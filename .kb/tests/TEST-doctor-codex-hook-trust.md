---
title: doctor warns when Codex has not trusted the Kibi plugin's hooks
status: pending
verification_scope: unit
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-12-17T18:35:19.756Z'
id: TEST-doctor-codex-hook-trust
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-doctor-codex-hook-trust
      target: default
    - symbol_id: SYM-test-doctor-mutation
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-1bf3335d449ec610e6238a6a
    test_id: TEST-doctor-codex-hook-trust
    scope: unit
    outcome: passed
    code_snapshot: 77497bba8aa1b7c23652e7cfec4c549af0b375bdffa956041681f45251254ea6
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-17T18:42:11.796Z'
    finished_at: '2026-12-17T18:42:12.594Z'
    artifact_digest: f68e0bc4f911d890a752e01dda024813cf58f14f73cef0199ca98be7e7f03a5c
    contract_hash: 94636da51c5f46325469e60921864c8cfefaa50928b08a146eae427fba9d8c39
    binding_hash: 8e962bc5eab938d199f9fd8b1ce41fc4b111b0da60b71b5f02de154defa0d481
    fingerprint: 111976939279f563c5077253136cd0df49ace024a421416e94a515fe3a2772ec
    fingerprint_components:
      contract: 94636da51c5f46325469e60921864c8cfefaa50928b08a146eae427fba9d8c39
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
      - symbol_id: SYM-test-doctor-codex-hook-trust
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-doctor-mutation
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Reads a Codex config.toml for the enabled kibi-codex plugin and its trusted hook tables, and checks the doctor result for none, partial and full trust.