---
title: SWI-Prolog code proofs through kibi prove with the packed CLI
status: passing
tags:
  - proof
  - certificate
  - prolog
  - e2e
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  recorded_at: '2026-10-31T08:35:20.716Z'
id: TEST-kibi-multilingual-code-proofs
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-packed-prolog-code-proofs
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f4e9ef5f3fb59b3e32e24f8e
    test_id: TEST-kibi-multilingual-code-proofs
    scope: end_to_end
    outcome: passed
    code_snapshot: b0639c961520344894f6d1e7c6b01ebbc17467757f202a6916cf1cf324bf0a38
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-23T00:52:00.526Z'
    finished_at: '2026-12-23T00:55:27.352Z'
    artifact_digest: f210235f88edcc29b7f5a7070e229b721b621cbc0215e7cafd8a5b7d831011ea
    contract_hash: 1cbb5cd15c8df97630a8c1d1dd64c05ea3463de328da85b3bd3fb478639181a9
    binding_hash: f79fa2b7f59b9ca24428294787b8ea3fbcb92d9e5e37aa1839d427f74e0c256f
    fingerprint: a341fbed36fbbea352072f991a39f8064db687102b64fdd67517d1e53434c706
    fingerprint_components:
      contract: 1cbb5cd15c8df97630a8c1d1dd64c05ea3463de328da85b3bd3fb478639181a9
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
      - symbol_id: SYM-e2e-packed-prolog-code-proofs
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Packs the CLI, installs it with kibi-plugin-treesitter into a SWI-Prolog project and runs kibi prove on Prolog proof files that read operator/2, status/1, detected/1 and transition/3 through the certificate module the kibi-usage skill ships. The operator set, its count, the detection rule and the transition table are proved; a domain missing an operator, a looser rule and a table with an extra transition are rejected.