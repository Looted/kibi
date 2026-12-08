---
title: Bootstrap offers kibi-plugin-ui when it finds UI components and remembers a decline
status: open
priority: must
tags:
  - bootstrap
  - plugins
  - ui
origin:
  kind: agent
  ref: 'Maintainer request, 2026-10-09: UI design plugin'
  approved_by: maintainer
  recorded_at: '2026-10-09T12:14:07.254Z'
rationale: Kibi aims to stay mostly configuration-less, so an optional plugin should be offered when the workspace shows it fits instead of requiring hand configuration.
semantic_text: The bootstrap plan must offer @getkibi/plugin-ui when production React or Angular component files exist. The bootstrap plan must not offer a plugin that package.json activates or lists in kibi.declinedPlugins. Project configuration validation must reject a kibi.declinedPlugins entry that is not a bare package name.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 470dbad486451ed412cb66dfba89f0109b1650810edcd823a9fda8cb965848f1
semantic_inventory:
  - claim_key: CLAIM-2B8BE14167F37842
    claim_text: The bootstrap plan must offer @getkibi/plugin-ui when production React or Angular component files exist
    role: normative
    status: modeled
    span:
      start: 0
      end: 103
  - claim_key: CLAIM-37B80ACA54E6C0C6
    claim_text: The bootstrap plan must not offer a plugin that package.json activates or lists in kibi.declinedPlugins
    role: normative
    status: modeled
    span:
      start: 105
      end: 208
  - claim_key: CLAIM-A988B560F7A5C46D
    claim_text: Project configuration validation must reject a kibi.declinedPlugins entry that is not a bare package name
    role: normative
    status: modeled
    span:
      start: 210
      end: 315
semantic_clauses:
  - The bootstrap plan must offer @getkibi/plugin-ui when production React or Angular component files exist.
  - The bootstrap plan must not offer a plugin that package.json activates or lists in kibi.declinedPlugins.
  - Project configuration validation must reject a kibi.declinedPlugins entry that is not a bare package name.
logic_claims:
  - CLAIM-2B8BE14167F37842
  - CLAIM-37B80ACA54E6C0C6
  - CLAIM-A988B560F7A5C46D
id: REQ-bootstrap-ui-plugin-offer
type: req
firmness: firm
approval_ref: 'Maintainer decision, 2026-12-08: "Yes, update the four" (on restating four firm requirements to name the @getkibi packages after the move to the @getkibi npm scope, wording only)'
---
The bootstrap plan must offer @getkibi/plugin-ui when production React or Angular component files exist. The bootstrap plan must not offer a plugin that package.json activates or lists in kibi.declinedPlugins. Project configuration validation must reject a kibi.declinedPlugins entry that is not a bare package name.

## Context

The project owner suggested that UI support should be an init or bootstrap question, such as detecting template files and asking whether to enable UI support, rather than a manual setting. The agreed design has kb_plan_bootstrap return pluginOffers and a plugin_offer action outside the plan hash, with the agent asking the human; a declined offer is recorded as package.json kibi.declinedPlugins so it is not offered again, and Kibi itself never edits package.json.

## Source

> So maybe this should be an init/bootstrap thing - html files detected in the proejct, do you want to enable the UI support kind of thing.

Project owner, UI design plugin discussion, 2026-10-09.
