---
title: The OpenCode plugin finds its entry in Kilo configuration and only tells about updates there
status: open
priority: must
required_evidence: tested
semantic_text: The OpenCode plugin must find its plugin entry in kilo.json, kilo.jsonc or a .kilo configuration file. For an entry in Kilo configuration, the plugin must say that a newer version exists and must not change OpenCode's cached install.
rationale: Kilo Code loads the OpenCode plugin from its own configuration files and package cache, so the updater reported the entry as not found and could only have updated the wrong cache.
origin:
  kind: agent
  ref: Maintainer go-ahead of 2026-12-25 to test and support Factory Droid and Kilo Code. Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".
  approved_by: maintainer
  recorded_at: '2026-12-25T04:45:40.191Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: b7a4efb85561d0112b833af4ded612ba3ada8f5b5e4a6b95a1b3d5489a12f2b4
semantic_inventory:
  - claim_key: CLAIM-005809BDA70AE243
    claim_text: The OpenCode plugin must find its plugin entry in kilo.json, kilo.jsonc or a .kilo configuration file
    role: normative
    status: modeled
    span:
      start: 0
      end: 101
    subjects:
      - kibi.opencode_kilo_host
  - claim_key: CLAIM-25FCD1947746BA7A
    claim_text: For an entry in Kilo configuration, the plugin must say that a newer version exists and must not change OpenCode's cached install
    role: normative
    status: modeled
    span:
      start: 103
      end: 232
    subjects:
      - kibi.opencode_kilo_host
logic_claims:
  - CLAIM-005809BDA70AE243
  - CLAIM-25FCD1947746BA7A
id: REQ-opencode-kilo-plugin-entry
type: req
approved_by: maintainer
---
The OpenCode plugin must find its plugin entry in kilo.json, kilo.jsonc or a .kilo configuration file. For an entry in Kilo configuration, the plugin must say that a newer version exists and must not change OpenCode's cached install.

## Context

Kilo Code loads the OpenCode plugin from its own configuration files and package cache, so the updater reported the entry as not found and could only have updated the wrong cache.

## Source

> Maintainer go-ahead of 2026-12-25 to test and support Factory Droid and Kilo Code. Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".
