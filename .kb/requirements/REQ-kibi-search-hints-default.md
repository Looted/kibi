---
title: Search hints are on by default and a project opts out through declinedPlugins
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - search
  - plugins
semantic_text: A project that configures no search hints provider and has not declined @getkibi/plugin-search-hints or kibi-plugin-search-hints shall get the bundled search hints provider. A project that lists @getkibi/plugin-search-hints or kibi-plugin-search-hints in kibi.declinedPlugins shall get no bundled search hints provider. A search hints provider that a project configures shall take the place of the bundled search hints provider.
semantic_clauses:
  - A project that configures no search hints provider and has not declined @getkibi/plugin-search-hints or kibi-plugin-search-hints shall get the bundled search hints provider.
  - A project that lists @getkibi/plugin-search-hints or kibi-plugin-search-hints in kibi.declinedPlugins shall get no bundled search hints provider.
  - A search hints provider that a project configures shall take the place of the bundled search hints provider.
logic_claims:
  - CLAIM-60C6CF4E8047F7F7
  - CLAIM-0DC69934AE57F02E
  - CLAIM-98496444EE368AA1
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 9cc95b1435134eed601eb19495688569fbae5e01c3ce288424875b81b1a2fc63
semantic_inventory:
  - claim_key: CLAIM-60C6CF4E8047F7F7
    claim_text: A project that configures no search hints provider and has not declined @getkibi/plugin-search-hints or kibi-plugin-search-hints shall get the bundled search hints provider
    role: normative
    status: modeled
    span:
      start: 0
      end: 172
  - claim_key: CLAIM-0DC69934AE57F02E
    claim_text: A project that lists @getkibi/plugin-search-hints or kibi-plugin-search-hints in kibi.declinedPlugins shall get no bundled search hints provider
    role: normative
    status: modeled
    span:
      start: 174
      end: 318
  - claim_key: CLAIM-98496444EE368AA1
    claim_text: A search hints provider that a project configures shall take the place of the bundled search hints provider
    role: normative
    status: modeled
    span:
      start: 320
      end: 427
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-11-24, on the question "Ship search hints on by default, or only offer them at every size?": "On by default, opt-out".'
  approved_by: maintainer
  recorded_at: '2026-11-24T08:21:34.406Z'
rationale: The maintainer chose to ship search hints on by default with an opt-out, so a question worded unlike the knowledge base gets suggestions instead of an empty answer.
id: REQ-kibi-search-hints-default
type: req
approval_ref: 'Maintainer decision, 2026-12-08: "Yes, update the four" (on restating four firm requirements to name the @getkibi packages after the move to the @getkibi npm scope, wording only)'
---
A project that configures no search hints provider and has not declined @getkibi/plugin-search-hints or kibi-plugin-search-hints shall get the bundled search hints provider. A project that lists @getkibi/plugin-search-hints or kibi-plugin-search-hints in kibi.declinedPlugins shall get no bundled search hints provider. A search hints provider that a project configures shall take the place of the bundled search hints provider.

## Context

The maintainer chose to ship search hints on by default with an opt-out, so a question worded unlike the knowledge base gets suggestions instead of an empty answer.

## Source

> Maintainer decision, 2026-11-24, on the question "Ship search hints on by default, or only offer them at every size?": "On by default, opt-out".
