---
title: Install commands follow the project's package manager tests
status: active
priority: should
tags:
  - cli
  - install
  - package-manager
verification_scope: integration
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-install-commands-package-manager
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-08T18:29:48.994Z'
id: TEST-kibi-install-commands-use-project-package-manager
type: test
---
Runs the package-manager detection tests, the plugin and SWI-Prolog bundle message tests and the grammar pack install line tests.