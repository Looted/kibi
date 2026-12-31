---
title: Installed Kibi asks no symbol record for a local variable and refuses one that names it
status: passing
verification_scope: end_to_end
verification_perspective: consumer
text_ref: documentation/tests/e2e/packed/cfamily-local-variables.test.ts
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-cfamily-local-variables
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-30T05:49:53.862Z'
id: TEST-cfamily-local-variables-installed
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-e99604fc6e65dfda1b969adb
    test_id: TEST-cfamily-local-variables-installed
    scope: end_to_end
    outcome: passed
    code_snapshot: 90d0f75a7caec1e3c8f881e9e18c3e6a64e23dabcf38d15a93e7b778c642a6f4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T17:24:51.995Z'
    finished_at: '2026-12-31T17:54:17.544Z'
    artifact_digest: 8d815c2fb4048df68902d744d33740650a5c4a6377da00cb5b1b31e02d285aa5
    contract_hash: 5906bc2794765493e9380c85d53b965a92af99e77d81a5124141019b3fc88a62
    binding_hash: f9ea2777586b78e51f6157497562d75567138cc33ae59537a208a5c53af359bc
    fingerprint: a5c2464ea3196fa777cfb4f80c3f0215e3436c6567cf343531170e3e3400acd0
    fingerprint_components:
      contract: 5906bc2794765493e9380c85d53b965a92af99e77d81a5124141019b3fc88a62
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
      - symbol_id: SYM-e2e-cfamily-local-variables
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
## Context

The unit tests read each shape through the analyzer. This one installs the packed packages and runs the staged check on one file of each language, so it shows which names a person committing them is asked to record and what an old record for a local is told.