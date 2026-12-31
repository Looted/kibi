---
title: 'Consumer test: kibi prove decides SQL source proofs on the built database'
status: active
sourceFile: packages/cli/tests/consumer/sql-source-proofs.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-29T05:43:20.422Z'
verification_scope: end_to_end
verification_perspective: consumer
id: TEST-kibi-sql-source-proofs-consumer
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-cli-consumer-sql-source-proofs
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-2e19a4e6617a6e5d8df26e0a
    test_id: TEST-kibi-sql-source-proofs-consumer
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:13.547Z'
    finished_at: '2026-12-31T21:49:13.512Z'
    artifact_digest: 3162aae5e3fe2d3055c69df7901f7c7a16620d992da0ea2c6433412913eab0b2
    contract_hash: b50ce8476a0c99de15d495a309cd49e763117caa1ffe0172c4a1c69a47617aff
    binding_hash: f2fa515ed9714b8d0a4e7cfe71dbea16ef75dcc97eacadbb489e209fd38955c5
    fingerprint: fdf451ad3b4745959d344372eb1cbb25c5ea2b0d11c8010eb90d89700e49feca
    fingerprint_components:
      contract: b50ce8476a0c99de15d495a309cd49e763117caa1ffe0172c4a1c69a47617aff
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
      - symbol_id: SYM-test-cli-consumer-sql-source-proofs
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs packages/cli/tests/consumer/sql-source-proofs.test.ts : a consumer repository whose claim the built `kibi prove` command decides. The SQL plugin is the real one built from this checkout, linked into node_modules; it is not a stub and not a packed tarball (the packed install is exercised by the packed source-proof-kinds end-to-end test). It also checks with `kibi prove --stale` that a proved receipt ages when another migration of the entry, or the entry, changes, or a .sql file appears that no entry runs or excludes. Of the source proof kinds it exercises SQL only.