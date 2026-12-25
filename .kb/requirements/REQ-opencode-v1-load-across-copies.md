---
title: The OpenCode plugin sees that its v1 entry ran even from a second copy of the package
status: open
priority: must
required_evidence: tested
semantic_text: When the v1 server entry of the OpenCode plugin has run in a process, the v2 setup of another copy of the package in that process must not report missing tool or session hooks.
rationale: Kilo Code installs a plugin array entry twice and loads the v1 entry from one copy and the v2 setup from the other, so it warned that the guards were missing while they were running.
origin:
  kind: agent
  ref: Maintainer go-ahead of 2026-12-25 to test and support Factory Droid and Kilo Code. Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".
  approved_by: maintainer
  recorded_at: '2026-12-25T04:45:35.313Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: ac6ce5040cdefcb090fe4dca6a5407a157f0056f9046c5c2546e1e08815d83f9
semantic_inventory:
  - claim_key: CLAIM-29EA99CC27383FD2
    claim_text: When the v1 server entry of the OpenCode plugin has run in a process, the v2 setup of another copy of the package in that process must not report missing tool or session hooks
    role: condition
    status: modeled
    span:
      start: 0
      end: 175
    subjects:
      - kibi.opencode_kilo_host
logic_claims:
  - CLAIM-29EA99CC27383FD2
id: REQ-opencode-v1-load-across-copies
type: req
approved_by: maintainer
---
When the v1 server entry of the OpenCode plugin has run in a process, the v2 setup of another copy of the package in that process must not report missing tool or session hooks.

## Context

Kilo Code installs a plugin array entry twice and loads the v1 entry from one copy and the v2 setup from the other, so it warned that the guards were missing while they were running.

## Source

> Maintainer go-ahead of 2026-12-25 to test and support Factory Droid and Kilo Code. Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".
