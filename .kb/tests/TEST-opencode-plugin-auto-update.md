---
title: OpenCode plugin auto-update tests
status: active
priority: should
tags:
  - opencode
  - auto-update
  - npm-scope
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-opencode-plugin-auto-update
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-08T10:02:16.224Z'
id: TEST-opencode-plugin-auto-update
type: test
---
Runs the OpenCode plugin's auto-update suites: finding the plugin entry under @getkibi/opencode or kibi-opencode in project and global configuration, the dist-tag lookup per channel, refreshing OpenCode's cached install, the notice for an exact pin, and the move notice for a kibi-opencode entry, which a file:// entry does not get.