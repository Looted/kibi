---
title: A replacing requirement keeps what the old one rested on; a stopgap reason is pointed at rests_on
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - capture
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-rests-on-carried-on-supersede
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-08T17:24:08.659Z'
id: TEST-rests-on-carried-on-supersede
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-60ebf1bc826df9267255c05a
    test_id: TEST-rests-on-carried-on-supersede
    scope: end_to_end
    outcome: passed
    code_snapshot: 900bf71821ee3e54bf7430d02dad09e7ff292f2151a2a8096be64c5459d0ddad
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-11T07:50:06.781Z'
    finished_at: '2026-12-11T07:50:38.007Z'
    artifact_digest: 517b8d46dce01c179840091f335763a6946f70558d6224079aa396957677ff97
    contract_hash: 2524adb6f2461d4499607ba7a329c1ca5c90b6574369ff3ecf31ecb9cd183383
    binding_hash: 33ea8b34185eb368880f50f10c0096c2012c099083bf6ec19f798d3b5d833467
    fingerprint: 59c540318c4941558b93a67aa72ebdfe78616b0789809aeee0ad56fabc879810
    fingerprint_components:
      contract: 2524adb6f2461d4499607ba7a329c1ca5c90b6574369ff3ecf31ecb9cd183383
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
      - symbol_id: SYM-test-rests-on-carried-on-supersede
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-rests-on-carried-on-supersede and REQ-stopgap-reason-rests-on-note through kb_upsert on a throwaway knowledge base: a superseding write without rests_on keeps the old assumptions and says so, one that leaves an assumption out is warned, and a stopgap reason with nothing in rests_on is pointed at it until rests_on is set.