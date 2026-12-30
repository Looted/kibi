---
title: Kibi must offer @getkibi/plugin-jev when the repository holds at least five prose documents and…
status: open
firmness: default
origin:
  kind: agent
  ref: 'Owner approval 2026-12-30 of the wording "Kibi must offer @getkibi/plugin-jev when the repository holds at least five prose documents and neither plugin is activated or declined.": "Jev - yes."'
  approved_by: maintainer
  recorded_at: '2026-12-29T20:48:18.490Z'
rationale: Jev is a hosted plugin that works where a project already holds a TypeSafe key; local semantics is no longer offered, so it is not an alternative to any offer. Projects that already hold a TypeSafe key can use the hosted classifier instead of the large local model. Without a key the hosted one cannot run, so the agent declines it rather than asking, and that decline is no statement about the offline plugin.
semantic_text: Kibi must offer @getkibi/plugin-jev when the repository holds at least five prose documents and neither @getkibi/plugin-jev nor @getkibi/plugin-local-semantic is activated or declined, and the offer must say that the plugin calls the TypeSafe service, needs TYPESAFE_API_KEY, and is declined by the agent without asking when that key is not set.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 0aa1e320f0d8fecae66d2319079044d0e391275d8ff83d910ca906874e5caaab
semantic_inventory:
  - claim_key: CLAIM-F58B84A75B8884A1
    claim_text: Kibi must offer @getkibi/plugin-jev when the repository holds at least five prose documents and neither @getkibi/plugin-jev nor @getkibi/plugin-local-semantic is activated or declined, and the offer must say that the plugin calls the TypeSafe service, needs TYPESAFE_API_KEY, and is declined by the agent without asking when that key is not set
    role: normative
    status: modeled
    span:
      start: 0
      end: 344
    subjects:
      - kibi.plugin_offer.jev
logic_claims:
  - CLAIM-F58B84A75B8884A1
id: REQ-kibi-offer-getkibi-plugin-jev-when
type: req
required_evidence: tested
---
Kibi must offer @getkibi/plugin-jev when the repository holds at least five prose documents and neither @getkibi/plugin-jev nor @getkibi/plugin-local-semantic is activated or declined, and the offer must say that the plugin calls the TypeSafe service, needs TYPESAFE_API_KEY, and is declined by the agent without asking when that key is not set.

## Context

Jev is a hosted plugin that works where a project already holds a TypeSafe key; local semantics is no longer offered, so it is not an alternative to any offer. Projects that already hold a TypeSafe key can use the hosted classifier instead of the large local model. Without a key the hosted one cannot run, so the agent declines it rather than asking, and that decline is no statement about the offline plugin.

## Why this changed

Jev is a hosted plugin that works where a project already holds a TypeSafe key; local semantics is no longer offered, so it is not an alternative to any offer. Projects that already hold a TypeSafe key can use the hosted classifier instead of the large local model. Without a key the hosted one cannot run, so the agent declines it rather than asking, and that decline is no statement about the offline plugin.
