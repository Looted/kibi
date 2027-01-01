---
title: MCP no-Git session tests
status: active
priority: must
tags:
  - vcs
  - branching
verification_scope: end_to_end
verification_perspective: internal
origin:
  kind: agent
  ref: 'Maintainer, 2026-11-25: "So I think we should print some kind of warning, an advisory to use Git. but we shouldn''t completely block Kibi usage."'
  recorded_at: '2026-11-25T09:20:53.313Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-mcp-no-git-workspace
      target: default
  success_policy: all_required_first_attempt
id: TEST-kibi-no-git-advisory-mcp-session
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-ff3c27e384534f02e319903f
    test_id: TEST-kibi-no-git-advisory-mcp-session
    scope: end_to_end
    outcome: passed
    code_snapshot: a028b7bf8a24ae1497dd20c2f42fbbe7238907f0d2b45654bf21563fee8b9b86
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T16:49:15.166Z'
    finished_at: '2027-01-01T17:49:27.029Z'
    artifact_digest: 38f1a9bbffa882eb746cb62e30a55068a5ff515d6622d20e0a095bfcc6d28e1c
    contract_hash: 28575753be3d1dc9d8bf62d97adf14ee864afacce34f6120f8587ff1c87f530b
    binding_hash: e28f92bdc5e11ba3e9b4a2cfb77c5998844991827b9e2e5093892646ac4d4aac
    fingerprint: 3713baf79409e1f9923f7c51e21391beccd5b02efeb5d66e1967614db38c11d1
    fingerprint_components:
      contract: 28575753be3d1dc9d8bf62d97adf14ee864afacce34f6120f8587ff1c87f530b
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
      - symbol_id: SYM-test-mcp-no-git-workspace
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Starts the MCP server over stdio in a directory outside Git and checks the advisory on the first result, on kb_status and kb_check only, a working kb_upsert and kb_search on the no-Git store, and GIT_REQUIRED from kb_prepare_impact_review (packages/mcp/tests/no-git-workspace.test.ts); in process, checks the once-per-store rule, its re-arming for another store and the status advisory rebuilt from versionControl (packages/mcp/tests/server/add-tool-paths.test.ts).
