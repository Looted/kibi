---
title: kb_search anchors on the code a question names tests
status: passing
priority: should
tags:
  - search
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kb-search-anchors-unit
      target: default
    - symbol_id: SYM-test-packed-search-source-anchors
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-11T14:25:09.648Z'
id: TEST-kb-search-anchors-on-named-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-13fa6adc09f4de2292f1e484
    test_id: TEST-kb-search-anchors-on-named-code
    scope: end_to_end
    outcome: passed
    code_snapshot: 86a5b3cd0505fad8b5926b3220eeb04a961aa0b3c356a1f428f98b8d37e76a48
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T22:03:36.371Z'
    finished_at: '2026-12-21T22:31:00.175Z'
    artifact_digest: 1b8b6ba8e09bc44ef020a4053818553e199a6c317b0eedb0489912291b6e9491
    contract_hash: 3982ae9ccfed6f007fde54a9f6b64d7de8ca0ad35caf87d154ba17fdc4aa5670
    binding_hash: ab172ab5f0c6124d19de46bc63561c52d0ff68dbc8816f45acd0db706815d22a
    fingerprint: 6e12296b86355a1fc632b17c6dbc355cd7b16d0a7bb0757f294fed4fb3f0b4d5
    fingerprint_components:
      contract: 3982ae9ccfed6f007fde54a9f6b64d7de8ca0ad35caf87d154ba17fdc4aa5670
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
      - symbol_id: SYM-test-kb-search-anchors-unit
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-packed-search-source-anchors
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Unit tests write a knowledge base with symbols and requirements into a temporary workspace and drive executeSearch: a symbol written as a call, in backticks or as camelCase, and a file path each anchor the search; a plain word, an unknown name and an unknown file anchor nothing; a name in several files is ambiguous unless a file is named; sourceLocations a caller passes are never replaced; and a question that names a symbol returns the same cards as one that passes the file as sourceLocations. A packed end-to-end test runs the same search over the installed CLI and the MCP server and compares them. A false pass would be a search that matches the symbol only by its words, so the unit test compares the cards with and without sourceLocations.