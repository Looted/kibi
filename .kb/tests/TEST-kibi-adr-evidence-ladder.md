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
    receipt_id: PR-4ef27b229a9ff816e8650819
    test_id: TEST-kibi-adr-evidence-ladder
    scope: end_to_end
    outcome: passed
    code_snapshot: ad70b56cf28fe65345ab1ffae90eb68595f7934897c7fc2d6afbb2c325216f01
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-23T08:46:00.212Z'
    finished_at: '2026-12-23T08:49:32.542Z'
    artifact_digest: 96e7b08d0a2be2af01a45aff021e655fd5d55d9f12ce575e6c216f31600c0dcd
    contract_hash: e6f2d99eb5269d2c4c99d13024d7de5c143e7400d68a056098a397e9d8500f52
    binding_hash: 55526036161ee544e2482ab7943a8121f7ee2b8e31f9c43b94e8ce5f01abf65f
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