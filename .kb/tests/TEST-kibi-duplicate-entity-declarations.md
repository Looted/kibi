---
title: CLI kb_check blocks an entity id declared twice and kb_upsert merges link-only copies
status: passing
priority: must
tags:
  - check
  - integrity
  - e2e
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  recorded_at: '2026-11-05T11:48:04.862Z'
id: TEST-kibi-duplicate-entity-declarations
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-kibi-duplicate-entity-declarations-verifier
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-05fc940c56c3cbb10748a71d
    test_id: TEST-kibi-duplicate-entity-declarations
    scope: end_to_end
    outcome: passed
    code_snapshot: fc4cb69a4101f572b605bdcb1351522b1a52e9b2cfbff5fa6620df974f6584fa
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T17:34:41.891Z'
    finished_at: '2026-12-30T18:06:34.685Z'
    artifact_digest: 1d703c6f8cd08a3165ed09f8fd02c00f37b329f1e3714253e0e364a39324c11f
    contract_hash: f3782f1c493f92cecb8be9dca1d37b671b451f8cf215f2df92d06343ad070d5f
    binding_hash: 3e1412027c4ac35baab1367f87d662c1e9b24499fd76410bde4199743710232c
    fingerprint: ced6323c748ce99a32dc3e3f9e80022e0bb4508cf53ed5d0812452a571fc799f
    fingerprint_components:
      contract: f3782f1c493f92cecb8be9dca1d37b671b451f8cf215f2df92d06343ad070d5f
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
      - symbol_id: SYM-kibi-duplicate-entity-declarations-verifier
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the CLI on a temporary Git workspace whose `.kb/symbols.yaml` declares one symbol id twice: `kibi check` exits non-zero with one blocking `source-relationship-parity` finding that names both titles, the file and the fix, and passes once one record remains. When the copies differ only in their links, a `kb_upsert` of the symbol leaves one record with both links and the finding is gone. A unit test pins the exact finding for duplicates across entity files and within the manifest.