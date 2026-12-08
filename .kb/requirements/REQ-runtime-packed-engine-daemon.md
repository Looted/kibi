---
title: Packed kibi-runtime ships a working engine daemon for first-party consumers
status: open
priority: must
tags:
  - runtime
  - engine
  - packed
  - distribution
semantic_text: The published @getkibi/runtime package MUST ship a self-contained engine daemon entry point that the runtime engine client resolves without a nested @getkibi/cli install. A consumer installing only published kibi packages MUST be able to start the Kibi engine and serve typed queries from the installed runtime.
logic_claims:
  - CLAIM-6ACC7AFC3DBDD144
  - CLAIM-D3DBFCAC758B2E3E
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 35144c5314dd251f97b487f72d758d960804af8168318e9f0f751fe638e63132
semantic_inventory:
  - claim_key: CLAIM-6ACC7AFC3DBDD144
    claim_text: The published @getkibi/runtime package MUST ship a self-contained engine daemon entry point that the runtime engine client resolves without a nested @getkibi/cli install
    role: normative
    status: modeled
    span:
      start: 0
      end: 169
  - claim_key: CLAIM-D3DBFCAC758B2E3E
    claim_text: A consumer installing only published kibi packages MUST be able to start the Kibi engine and serve typed queries from the installed runtime
    role: normative
    status: modeled
    span:
      start: 171
      end: 310
id: REQ-runtime-packed-engine-daemon
type: req
origin:
  kind: migration
  ref: 'kibi migrate v5->v6 Firmness relabelled to default until reviewed. Maintainer decision, 2026-11-03, approving the requirements audit fixes (exact bundled skill sets, the kibi-provable-code skill requirement, requirement body cleanup, firmness relabelling and neutral origin references): "Yes, do both suggested." Maintainer decision, 2026-11-11, approving the entity context recovered from history in the KB gold-standard review (context batch 7): "Ok"'
  recorded_at: '2026-10-04T01:17:15.284Z'
firmness: default
required_evidence: tested
---
The published @getkibi/runtime package MUST ship a self-contained engine daemon entry point that the runtime engine client resolves without a nested @getkibi/cli install. A consumer installing only published kibi packages MUST be able to start the Kibi engine and serve typed queries from the installed runtime.

## Why
A consumer that installs only published packages must be able to start the engine without a nested `kibi-cli` install. This requirement gave the daemon fix its own proof chain, through a packed install into a clean prefix. Source: commit "trace and prove packed runtime engine daemon end to end"; PR 218.
