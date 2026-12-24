---
title: A rejected kb_record, kb_upsert or kb_review_firm_edit lists every failing field with a retry input on MCP and the CLI JSON route
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - agent-writes
  - mcp
  - cli
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-input-refusal-carries-retry
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-13T19:37:14.138Z'
id: TEST-input-refusal-carries-retry
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-9364c9ec0bcc9e3cd33e2bfc
    test_id: TEST-input-refusal-carries-retry
    scope: end_to_end
    outcome: passed
    code_snapshot: 2686f140e2ae934c9dfa09f320fe6bba5637b3dc6c8a4ba75ca91bdfb19b0af1
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-24T04:17:46.013Z'
    finished_at: '2026-12-24T04:17:51.786Z'
    artifact_digest: 3a74d1b721eb9d8a469298a03485022488da345b37994ee43df80757965a27be
    contract_hash: fb28f7b29c80ad440bf5132547723c50475d6df733dec273c360e5ac8198251a
    binding_hash: 951cf9b87aad57e5327e1741965fc730662e686e901e4c9d12723d4163cc1291
    fingerprint: 7d13a6b7beb6d6feb27f0862e29dcde0f77d1df108de48104f85e89da4e81e2b
    fingerprint_components:
      contract: fb28f7b29c80ad440bf5132547723c50475d6df733dec273c360e5ac8198251a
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
      - symbol_id: SYM-test-input-refusal-carries-retry
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-input-refusal-carries-retry: schema refusals and semantic refusals of kb_record, kb_upsert (also as a dry run) and kb_review_firm_edit list every failing field in one rejection and carry a retry input with Kibi's fixes applied (dropped unknown fields, the current statementVersion, a firm requirement's origin.ref placeholder) and a named placeholder for each value only the caller can supply, on the CLI JSON route and the MCP tool route. An unresolved symbol is never guessed: its retry holds a placeholder listing the file's declarations, even for one. A false pass would be a rejection that names one failing field per call, a retry that invents a value only the person can give, or a retry that is missing on one of the two routes.
