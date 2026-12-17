---
title: kb_search keeps a requirement from a quarantined source and names its remedy
status: pending
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-source-quarantine-unit
      target: default
    - symbol_id: SYM-test-decision-corpus-lenient-front-matter
      target: default
    - symbol_id: SYM-test-sync-cache-remediation
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-17T00:04:42.808Z'
id: TEST-search-quarantined-source-visible
type: test
---
Proves that a requirement whose source is quarantined stays in kb_search with a note naming the file and its fix.