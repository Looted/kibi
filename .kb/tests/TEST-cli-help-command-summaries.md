---
title: kibi --help lists first sentences and leaves out the narrow routes
status: passing
priority: must
tags:
  - tool-surface
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-cli-operation-metadata-tests
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-16T20:00:00.000Z'
id: TEST-cli-help-command-summaries
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-0a655f6c1a78d354524edd25
    test_id: TEST-cli-help-command-summaries
    scope: end_to_end
    outcome: passed
    code_snapshot: 77daf5fd55a4c44abb28d6fac4be17c3eaf2c2d83dc01173f5761f37275feed1
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-28T06:50:32.756Z'
    finished_at: '2026-12-28T07:21:05.038Z'
    artifact_digest: acb88aa347449e67369dff4d78cb6ea7664e34374cc195ae3c344af3ebb78f37
    contract_hash: 4288c46a19914bd3b34ce3c3b88514d726a56f63929d013991be70dbf94b5d41
    binding_hash: ecde6a54d5d82af14cba4075a22c6f05b2790db3cb004f4e205303f9295112b3
    fingerprint: 0ab9ead17b881e0eefce62cd89547b840744dc1fd301af3ed290f51e8590a95e
    fingerprint_components:
      contract: 4288c46a19914bd3b34ce3c3b88514d726a56f63929d013991be70dbf94b5d41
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
      - symbol_id: SYM-cli-operation-metadata-tests
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Asserts commandSummary's first-sentence rule (packages/cli/tests/cli-operation-metadata.test.ts), that the JSON-only commands list their first sentence, keep the full description in their own help, and that the narrow routes are registered but not listed (cli-register-json-mutation.test.ts), and the foundation and reporting command surfaces with their summaries (cli-register-foundation.test.ts, cli-register-reporting.test.ts).