---
title: ADR evidence ladder through sync, upsert and prove with the packed CLI
status: pending
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-packed-adr-evidence-ladder
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-23T03:57:35.437Z'
id: TEST-kibi-adr-evidence-ladder
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-15285878accdfe339e41e90d
    test_id: TEST-kibi-adr-evidence-ladder
    scope: end_to_end
    outcome: passed
    code_snapshot: ed6195e3bfe4370fa565153ab2285f45aee6866d063d54bf5cdb788035a52f9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T01:54:45.337Z'
    finished_at: '2026-12-31T02:16:45.579Z'
    artifact_digest: f767803eae7ce01dcf58b97815795c976769cf4a68c6281f0088fb33ecb26a38
    contract_hash: e6f2d99eb5269d2c4c99d13024d7de5c143e7400d68a056098a397e9d8500f52
    binding_hash: 7c48fef44166678f3e7b2cc6845fbca919ab545e0571750b41725fb9d1e70f8f
    fingerprint: 5d3f38f2c77dd6f59e7c01173306ad19070dd19d11944d05ceb80c7f198c1a8f
    fingerprint_components:
      contract: e6f2d99eb5269d2c4c99d13024d7de5c143e7400d68a056098a397e9d8500f52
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
      - symbol_id: SYM-e2e-packed-adr-evidence-ladder
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the installed packed CLI on sandbox repositories. The ladder case proves ADRs with the dependency boundary, conformance matrix, fault recovery and metamorphic recipes and checks the level adr_proof_status reports for each, with a sampled-only ADR, a links-only ADR, an exempt ADR and a broken dependency boundary. The boundary cases check one scenario without a receipt, one claim without a certificate, a certificate without an end-to-end receipt, the default floor of firm, default and approved ADRs, and the fields an upsert that names only the title must keep through sync. The PL-Unit file packages/core/tests/adr_proof.plt covers the floors, gaps and retired ADRs.