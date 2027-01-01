---
title: Every claim binding verdict is earned exactly by its inputs
status: passing
tags:
  - proof
  - certificate
  - exhaustive
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-claim-binding-verdicts-exhaustive
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-claim-binding-verdicts
  proves:
    - CLAIM-B5DC77B02767FF31
origin:
  kind: agent
  recorded_at: '2026-10-25T18:21:48.490Z'
id: TEST-kibi-claim-bound-proofs-exhaustive
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-7bd5b75c320c0737533e024f
    test_id: TEST-kibi-claim-bound-proofs-exhaustive
    scope: unit
    outcome: passed
    code_snapshot: 6c9a1e6ff5bbafbf78cb2c3de15b4d80f749fe403d0e09b5f2da0316122d7ed4
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T19:04:01.223Z'
    finished_at: '2027-01-01T19:14:39.261Z'
    artifact_digest: 37ea911b782698a7af0c4204af642e2993f87b8d4cf9c1d688206622ee47651d
    contract_hash: a9b8374064bf417d004825c57022447b5ca084e6bfceb9256359dbf9b78520b2
    binding_hash: 2ab5f6c062379a16656a2da9d713d6bd22c9186a93a49a3324254ec90d543905
    fingerprint: d7176e158c9575f845dc588dd6f460239aacc4f70c4b340f5d0a3121fe17832b
    fingerprint_components:
      contract: a9b8374064bf417d004825c57022447b5ca084e6bfceb9256359dbf9b78520b2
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
      - symbol_id: SYM-test-claim-binding-verdicts-exhaustive
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: exhaustive
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: exhaustive
      test_id: TEST-kibi-claim-bound-proofs-exhaustive
      domain:
        symbol_id: SYM-claim-binding-verdicts
        members:
          - derived
          - attested
          - rejected
      results:
        - member: derived
          outcome: passed
        - member: attested
          outcome: passed
        - member: rejected
          outcome: passed
    certificate_digest: 794166bd3c894acfed25d35beb063db2c32f288c69a6d8fd91658e1d6cb9d49b
    claim_bindings:
      - claim_key: CLAIM-B5DC77B02767FF31
        requirement_id: REQ-kibi-claim-binding-verdicts
        fact_id: FACT-kibi-claim-binding-verdicts
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - attested
            - derived
            - rejected
---
Checks every member of CLAIM_BINDING_VERDICTS against judgeClaimBindings: derived only for a domain that is exactly the claim's set fact and in the receipt's code scope, attested only for a fact without a derivation, and rejected, with the reason, for a missing member, a domain outside the code scope, a certificate that did not re-check, an unmodeled claim and a fact of the wrong shape; the run leaves an exhaustive certificate over CLAIM_BINDING_VERDICTS, which proves the requirement's claim that a binding is one of derived, attested or rejected.
