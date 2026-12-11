---
title: Dropping what a superseded requirement rested on needs cited words
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - capture
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-rests-on-drop-needs-cited-words
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-09T12:03:04.144Z'
id: TEST-rests-on-drop-needs-cited-words
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-30ab1185e4a78542733843db
    test_id: TEST-rests-on-drop-needs-cited-words
    scope: end_to_end
    outcome: passed
    code_snapshot: 900bf71821ee3e54bf7430d02dad09e7ff292f2151a2a8096be64c5459d0ddad
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-11T07:50:41.016Z'
    finished_at: '2026-12-11T07:51:12.011Z'
    artifact_digest: 907d12f84496e437bd3f9a6f8ce3a3b38aeb1efe31a1bbbb16a32f0edd15d364
    contract_hash: f81075b8db8e6c16ea2336b192f093822c60d2f087b5ae85619e24a30828ed7d
    binding_hash: 5743dc40e498c1731ec20dacd8eafe57d524284be5ff1db18e1bd66dd7e14e00
    fingerprint: 92fcbab76e967baaef8cde87a256b6c189ee92f92c31153b450204e006c1ca84
    fingerprint_components:
      contract: f81075b8db8e6c16ea2336b192f093822c60d2f087b5ae85619e24a30828ed7d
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
      - symbol_id: SYM-test-rests-on-drop-needs-cited-words
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-rests-on-drop-needs-cited-words through kb_upsert on a throwaway knowledge base: a superseding write whose rests_on is empty, or leaves out an assumption or a stopgap sentence of the old reason, is refused and stores nothing unless origin.ref cites new words, and one that keeps them or cites words is stored and says what it left out.
