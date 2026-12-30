---
title: Jev is offered as the hosted alternative to local semantics
status: closed
priority: should
firmness: default
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-25, on the card "Approve this rule for when Kibi offers the Jev plugin?": "Approve the rule".'
  approved_by: maintainer
  recorded_at: '2026-12-25T11:42:33Z'
semantic_text: Kibi must offer @getkibi/plugin-jev as an alternative to @getkibi/plugin-local-semantic when the repository holds the documents the local semantics offer needs and neither plugin is activated or declined. The Jev offer must say that the plugin calls the TypeSafe service and needs TYPESAFE_API_KEY, and that the agent declines it without asking when that key is not set. A declined @getkibi/plugin-jev must not withdraw the @getkibi/plugin-local-semantic offer.
required_evidence: tested
rationale: Projects that already hold a TypeSafe key can use the hosted classifier instead of the large local model. Without a key the hosted one cannot run, so the agent declines it rather than asking, and that decline is no statement about the offline plugin.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: b2cfc4fcc2b98990aa3b429d193bd558fa1fe91646c15b9a31a10fa6900f168e
semantic_inventory:
  - claim_key: CLAIM-4386F6EC85A58D0F
    claim_text: Kibi must offer @getkibi/plugin-jev as an alternative to @getkibi/plugin-local-semantic when the repository holds the documents the local semantics offer needs and neither plugin is activated or declined
    role: normative
    status: modeled
    span:
      start: 0
      end: 203
  - claim_key: CLAIM-DD527EAA453F857E
    claim_text: The Jev offer must say that the plugin calls the TypeSafe service and needs TYPESAFE_API_KEY, and that the agent declines it without asking when that key is not set
    role: normative
    status: modeled
    span:
      start: 205
      end: 369
  - claim_key: CLAIM-D8F5010165E83A14
    claim_text: A declined @getkibi/plugin-jev must not withdraw the @getkibi/plugin-local-semantic offer
    role: normative
    status: modeled
    span:
      start: 371
      end: 460
logic_claims:
  - CLAIM-4386F6EC85A58D0F
  - CLAIM-DD527EAA453F857E
  - CLAIM-D8F5010165E83A14
id: REQ-kibi-plugin-offer-jev
type: req
---
Kibi must offer @getkibi/plugin-jev as an alternative to @getkibi/plugin-local-semantic when the repository holds the documents the local semantics offer needs and neither plugin is activated or declined. The Jev offer must say that the plugin calls the TypeSafe service and needs TYPESAFE_API_KEY, and that the agent declines it without asking when that key is not set. A declined @getkibi/plugin-jev must not withdraw the @getkibi/plugin-local-semantic offer.

## Context

Jev covers the same semantic classification and vocabulary alignment capabilities as the offline local semantics plugin, using the hosted TypeSafe service. A project that holds a TypeSafe key can use it without the large local model. Without a key it cannot run, so the agent declines it instead of asking.

## Source

> Maintainer decision, 2026-12-25, on the card "Approve this rule for when Kibi offers the Jev plugin?": "Approve the rule".
