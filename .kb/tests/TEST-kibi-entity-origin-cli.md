---
title: Consumer CLI upserts record agent origin, keep it on later writes and flag uncorroborated approvals
status: passing
priority: must
tags:
  - origin
  - provenance
  - approval
  - upsert
  - checks
  - e2e
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-entity-origin-cli
      target: default
  success_policy: all_required_first_attempt
proof_bindings:
  - symbol_id: SYM-test-kibi-entity-origin-cli
    target: default
    native_id: packages/cli/tests/consumer/entity-origin.test.ts::entity origin through the kibi CLI::records agent authorship on upsert, keeps it on later writes, and flags uncorroborated approvals
    source_file: packages/cli/tests/consumer/entity-origin.test.ts
    line: 55
origin:
  kind: agent
  recorded_at: '2026-10-04T04:43:15.756Z'
id: TEST-kibi-entity-origin-cli
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-fddd652e54a4a1497b949195
    test_id: TEST-kibi-entity-origin-cli
    scope: end_to_end
    outcome: passed
    code_snapshot: 64a062107979b17e36965dc907f9940d433b62428f04561a2ea9bbd5fce16089
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-24T04:45:34.271Z'
    finished_at: '2026-12-24T05:05:38.551Z'
    artifact_digest: 6dcae24450e9309c059eab966fba271a767424beae93207a08cd95f623c82cde
    contract_hash: 93392f102dc3a63c152c0010a91e9c393b3fbfa8c87669c93e49916a8a0739b4
    binding_hash: 66473b4d32944b828990060f67e8ddaaaa5afeaaaee9e831b7430926330e1c77
    fingerprint: 669517221cc261324725b67cfb7347ee537ca199850bfd5da71ec452346e9ea6
    fingerprint_components:
      contract: 93392f102dc3a63c152c0010a91e9c393b3fbfa8c87669c93e49916a8a0739b4
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: 8c1a75230782c94ad10ad1e970b467bb7d70ec24f736f5834c6e878f5d884459
      producer: 3f1ef45ea6f7a150dff44ba43ea098e729d8dcd4e35f67bb455191a7f38609be
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv:
      - node
      - scripts/run-proof-producer.mjs
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-test-kibi-entity-origin-cli
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
# Consumer CLI upserts record agent origin, keep it on later writes and flag uncorroborated approvals

Drives a fresh workspace through the built `kibi` binary (`packages/cli/tests/consumer/entity-origin.test.ts`).

- A requirement upserted without an origin is stored with `origin.kind: agent` and its write time, read back through `kibi query`.
- A later upsert that omits the origin changes the requirement but keeps who authored it.
- An origin with an unknown kind or field is rejected before anything is written.
- A supplied origin is stored as given, with the write time filled in.
- Of two agent-written exceptions that name a human approver, only the one whose approval is not corroborated (`origin.approved_by` plus the decision record in `approval_ref`) is reported as self-attested, and agent-authored requirements no human approved stay listed.
- All of these are `kibi check` advisories; none is a blocking violation.
