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
    receipt_id: PR-d756b9b78d5a84868470caad
    test_id: TEST-cli-help-command-summaries
    scope: end_to_end
    outcome: passed
    code_snapshot: 3b0bf816fcc0b6f93d2966bbe13d278f67947fb995dfe03e2a730649d4860958
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-24T19:27:29.679Z'
    finished_at: '2026-12-24T20:21:55.620Z'
    artifact_digest: 919c6d2c23cd39051bc05c68c6b88d68a820eaa5a04a94bc64291e1e5b4b2ecf
    contract_hash: 4288c46a19914bd3b34ce3c3b88514d726a56f63929d013991be70dbf94b5d41
    binding_hash: cc67253ff12aa3039397d6dcb38d1d8d2dd93ab115e5e1a747b7f45947270899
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