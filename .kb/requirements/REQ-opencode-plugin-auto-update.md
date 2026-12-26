---
title: The OpenCode plugin keeps its npm install current and moves legacy entries to @getkibi/opencode
status: open
priority: should
firmness: default
tags:
  - opencode
  - auto-update
  - npm-scope
semantic_text: The OpenCode plugin must find its plugin entry in the project or global OpenCode configuration under the @getkibi/opencode name or the earlier kibi-opencode name. The plugin must update OpenCode's cached install of the entry's package to a newer version named by the npm dist-tag of the entry's channel, unless auto-update is turned off. An exact semver pin must only get a notice that a newer version exists. An entry that still names kibi-opencode must get a notice to replace it with @getkibi/opencode. A file:// entry must not get that notice.
origin:
  kind: agent
  ref: 'Maintainer approval, 2026-12-08: "Approve all three" (the requirements added for the @getkibi move)'
  recorded_at: '2026-12-08T09:13:17.803Z'
  approved_by: maintainer
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 43d1f906995a6849aa82cc8045dbab2230651be7fc4921064e2673c81cf72d94
semantic_inventory:
  - claim_key: CLAIM-DA59287B66AC1CE8
    claim_text: The OpenCode plugin must find its plugin entry in the project or global OpenCode configuration under the @getkibi/opencode name or the earlier kibi-opencode name
    role: normative
    status: modeled
    span:
      start: 0
      end: 161
    subjects:
      - kibi.opencode.plugin_auto_update
  - claim_key: CLAIM-0E228440B6738F89
    claim_text: The plugin must update OpenCode's cached install of the entry's package to a newer version named by the npm dist-tag of the entry's channel, unless auto-update is turned off
    role: exception
    status: modeled
    span:
      start: 163
      end: 336
    subjects:
      - kibi.opencode.plugin_auto_update
  - claim_key: CLAIM-952EE75571830C33
    claim_text: An exact semver pin must only get a notice that a newer version exists
    role: normative
    status: modeled
    span:
      start: 338
      end: 408
    subjects:
      - kibi.opencode.plugin_auto_update
  - claim_key: CLAIM-0369618210F53E9F
    claim_text: An entry that still names kibi-opencode must get a notice to replace it with @getkibi/opencode
    role: normative
    status: modeled
    span:
      start: 410
      end: 504
    subjects:
      - kibi.opencode.plugin_auto_update
  - claim_key: CLAIM-4F7FDEA109560BE9
    claim_text: A file:// entry must not get that notice
    role: normative
    status: modeled
    span:
      start: 506
      end: 546
    subjects:
      - kibi.opencode.plugin_auto_update
logic_claims:
  - CLAIM-DA59287B66AC1CE8
  - CLAIM-0E228440B6738F89
  - CLAIM-952EE75571830C33
  - CLAIM-0369618210F53E9F
  - CLAIM-4F7FDEA109560BE9
id: REQ-opencode-plugin-auto-update
type: req
required_evidence: tested
---

## Context

Kibi's npm packages moved to the @getkibi scope in a transitional release, and the maintainer asked for that release to help existing users move to the new names. OpenCode installs plugins by the name written in opencode.json, so a project that still lists kibi-opencode keeps installing the legacy forwarding package; the notice tells it what to write instead. A file:// entry is a local build and has no npm name to move to.

## Source

> Maintainer approval, 2026-12-08: "Approve all three" (the requirements added for the @getkibi move)
