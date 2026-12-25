---
title: The @getkibi/dsh package is a dsh bundle that declares the releases it supports
status: open
priority: must
required_evidence: tested
semantic_text: The @getkibi/dsh package must ship a dsh bundle patch that adds the Kibi plugin. The @getkibi/dsh package must declare the dsh releases it supports.
rationale: DeepSeek Harness installs a plugin from an npm package that carries a bundle patch, and it is a developer preview whose plugin interface changes between releases.
tags:
  - dsh
  - agent-hosts
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s. Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".'
  approved_by: maintainer
  recorded_at: '2026-12-25T04:46:01.693Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 310c957324c34baca258de2c57cb244c102e273ea47e03c011903b1ba5f8572b
semantic_inventory:
  - claim_key: CLAIM-E13C1AA0960624D9
    claim_text: The @getkibi/dsh package must ship a dsh bundle patch that adds the Kibi plugin
    role: normative
    status: modeled
    span:
      start: 0
      end: 79
  - claim_key: CLAIM-3F8B8E6BBCD501F0
    claim_text: The @getkibi/dsh package must declare the dsh releases it supports
    role: normative
    status: modeled
    span:
      start: 81
      end: 147
logic_claims:
  - CLAIM-E13C1AA0960624D9
  - CLAIM-3F8B8E6BBCD501F0
id: REQ-dsh-plugin-package
type: req
approved_by: maintainer
---
The @getkibi/dsh package must ship a dsh bundle patch that adds the Kibi plugin. The @getkibi/dsh package must declare the dsh releases it supports.

## Why

DeepSeek Harness installs a plugin from an npm package that carries a bundle patch, and it is a developer preview whose plugin interface changes between releases.

## Source

> Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent's. Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".
