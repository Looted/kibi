---
title: Rule, state_machine and regex are certificate proof kinds, by model check
status: passing
tags:
  - proof
  - certificate
  - rule
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-non-numeric-proof-kinds-rule
      target: default
  success_policy: all_required_first_attempt
  kind: rule
  predicate_source:
    certificate_proof_kind:
      symbol_id: SYM-is-certificate-proof-kind
  domains:
    proof_kind:
      symbol_id: SYM-proof-kinds
  proves:
    - CLAIM-289608FF49F0F9C6
origin:
  kind: agent
  recorded_at: '2026-10-26T09:47:52.812Z'
id: TEST-kibi-non-numeric-proof-kinds-rule
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-1758e0a608bf800b1f2c80ec
    test_id: TEST-kibi-non-numeric-proof-kinds-rule
    scope: unit
    outcome: passed
    code_snapshot: 5c66ee73fd71969b6439f3a61a64ce4e2ad098d878ba94c1055c63dffa4cba7a
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T21:52:58.424Z'
    finished_at: '2027-01-01T22:03:56.263Z'
    artifact_digest: 9a82f5767b9431b82fcd80b397d32722ceaa916ea9a525a775d19cf04f54e3c7
    contract_hash: 8bea2f893deb7c093328a1092e7e7232f5d310282d008753b7641859bb6b19a0
    binding_hash: 0c6e7609dc28e2f9ae550293a6c634133854702c2b6ab84a0004df8adb4cc1cb
    fingerprint: 8693ea47063630def80565422453b26b807dddead76dc018ee9c0b00495d87dc
    fingerprint_components:
      contract: 8bea2f893deb7c093328a1092e7e7232f5d310282d008753b7641859bb6b19a0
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
      - symbol_id: SYM-test-non-numeric-proof-kinds-rule
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: rule
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: rule
      test_id: TEST-kibi-non-numeric-proof-kinds-rule
      domains:
        proof_kind:
          symbol_id: SYM-proof-kinds
          members:
            - e2e
            - example
            - property
            - exhaustive
            - typecheck
            - arithmetic
            - smt
            - rule
            - state_machine
            - regex
            - source
      predicates:
        certificate_proof_kind:
          symbol_id: SYM-is-certificate-proof-kind
          arg_types:
            - proof_kind
          rows:
            - args:
                - e2e
              value: false
            - args:
                - example
              value: false
            - args:
                - property
              value: false
            - args:
                - exhaustive
              value: true
            - args:
                - typecheck
              value: true
            - args:
                - arithmetic
              value: true
            - args:
                - smt
              value: true
            - args:
                - rule
              value: true
            - args:
                - state_machine
              value: true
            - args:
                - regex
              value: true
            - args:
                - source
              value: true
    certificate_digest: 412d921126e14b5fee0a25438442b8670ca2572bbab83ae00f2e58a198dfa271
    claim_bindings:
      - claim_key: CLAIM-289608FF49F0F9C6
        requirement_id: REQ-kibi-non-numeric-certificate-kinds
        fact_id: FACT-kibi-non-numeric-certificate-kinds
        binding: derived
        scope: code
        obligation:
          kind: every_member
          members:
            - regex
            - rule
            - state_machine
          predicate: certificate_proof_kind
---
Decides isCertificateProofKind for every member of PROOF_KINDS and leaves a rule certificate; Kibi re-evaluates the function over the same domain from proof-protocol.ts and checks that it holds for every member of the set fact naming rule, state_machine and regex, which proves the requirement's claim that the three are certificate proof kinds.