---
title: An upgraded Windows engine client starts no second writer beside the previous release's daemon
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  recorded_at: '2026-12-23T02:54:04.026Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-engine-previous-release-daemon
      target: default
  success_policy: all_required_first_attempt
id: TEST-engine-previous-release-daemon-upgrade
type: test
---
Starts an engine client as an upgraded Windows install would, with the previous release's PID file naming a live process. Missing that file would put a second writer beside a daemon that is still saving, so the platform name is stubbed to run this where Windows is not available.