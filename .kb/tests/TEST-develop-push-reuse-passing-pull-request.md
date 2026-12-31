---
status: passing
title: Develop push CI reuse verifies attested git tree and required check before skipping CI
verification_scope: end_to_end
origin:
  kind: agent
  recorded_at: '2026-12-21T13:43:22.830Z'
id: TEST-develop-push-reuse-passing-pull-request
type: test
proof_contract:
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-develop-push-reuse-passing-pull-request
      target: default
  success_policy: all_required_first_attempt
  version: kibi.proof-contract.v1
verification_perspective: internal
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-b8fc19abfd5e011e3a3f3a70
    test_id: TEST-develop-push-reuse-passing-pull-request
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:20:55.814Z'
    finished_at: '2026-12-31T21:48:22.097Z'
    artifact_digest: 29d88580a5e1875bdf4078c9fb24dd4fe53f5fdb1ab17936ce6c61cde01d4b99
    contract_hash: ecb7c95b1d6a7bc2f20ae7e1e3636b9a35aa772adfcdbc56edae92e22be972a4
    binding_hash: fd505dfa57adf693e28d7654341614b7b4b5d83405ae62ef713fcafd1b5fa556
    fingerprint: 6ca3ebba084074cb723848cae061fa5cb8826382dde0481985b53a91526f6640
    fingerprint_components:
      contract: ecb7c95b1d6a7bc2f20ae7e1e3636b9a35aa772adfcdbc56edae92e22be972a4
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
      - symbol_id: SYM-test-develop-push-reuse-passing-pull-request
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs `bun test scripts/tests/ci-check-reuse.test.ts` to verify that `assessDevelopPushCheckReuse` and `collectDevelopPushReuseInput` reuse CI checks for a landed merge train or directly merged pull request on `refs/heads/develop` when the attested git tree and required check match, and execute in full whenever the tree, parents, ref, event, or check status diverge.
