---
title: A project that plans no bootstrap again still hears which optional plugins fit it
status: open
priority: must
firmness: firm
origin:
  kind: human
  ref: Approve as written
  approved_by: maintainer
  recorded_at: '2026-12-25T01:11:04.821Z'
approved_by: maintainer
semantic_text: When a project's repository fits an optional Kibi plugin that its package.json neither activates in kibi.plugins nor lists in kibi.declinedPlugins, kb_status, kibi status and kibi doctor shall name the plugin, the reason it fits, and how to enable or decline it, using the same fit rules as the bootstrap plugin offers. The session-start context of every Kibi host and the Kibi MCP server's initialize instructions shall carry that offer at most once per workspace for each Kibi release. The offer shall tell the agent to ask the person once, together with its other questions, and to record the answer in kibi.plugins or kibi.declinedPlugins, so an answered offer is never shown again.
required_evidence: tested
rationale: Plugins that fit a project were offered only during bootstrap planning, which a project bootstrapped before an upgrade never runs again, so upgraded projects never learned about new plugins. The maintainer chose that the agent asks the person once, batched with its other questions, rather than enabling plugins itself (they add a large experimental dependency).
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: b0d15f5c750ac8236409e107b276cd326fa9392c0808931d6d302ef07a538842
semantic_inventory:
  - claim_key: CLAIM-507A40D0AFEBD3CC
    claim_text: When a project's repository fits an optional Kibi plugin that its package.json neither activates in kibi.plugins nor lists in kibi.declinedPlugins, kb_status, kibi status
    role: condition
    status: modeled
    span:
      start: 0
      end: 170
  - claim_key: CLAIM-4C1AEB1FD568759C
    claim_text: kibi doctor shall name the plugin, the reason it fits, and how to enable or decline it, using the same fit rules as the bootstrap plugin offers
    role: normative
    status: modeled
    span:
      start: 175
      end: 318
  - claim_key: CLAIM-7D3C9F7CFFAEA191
    claim_text: The session-start context of every Kibi host and the Kibi MCP server's initialize instructions shall carry that offer at most once per workspace for each Kibi release
    role: normative
    status: modeled
    span:
      start: 320
      end: 486
  - claim_key: CLAIM-B338675430D0DD57
    claim_text: The offer shall tell the agent to ask the person once, together with its other questions, and to record the answer in kibi.plugins or kibi.declinedPlugins, so an answered offer is never shown again
    role: normative
    status: modeled
    span:
      start: 488
      end: 685
logic_claims:
  - CLAIM-507A40D0AFEBD3CC
  - CLAIM-4C1AEB1FD568759C
  - CLAIM-7D3C9F7CFFAEA191
  - CLAIM-B338675430D0DD57
id: REQ-kibi-plugin-offer-upgraded-project
type: req
---
When a project's repository fits an optional Kibi plugin that its package.json neither activates in kibi.plugins nor lists in kibi.declinedPlugins, kb_status, kibi status and kibi doctor shall name the plugin, the reason it fits, and how to enable or decline it, using the same fit rules as the bootstrap plugin offers. The session-start context of every Kibi host and the Kibi MCP server's initialize instructions shall carry that offer at most once per workspace for each Kibi release. The offer shall tell the agent to ask the person once, together with its other questions, and to record the answer in kibi.plugins or kibi.declinedPlugins, so an answered offer is never shown again.

## Context

Plugins that fit a project were offered only during bootstrap planning. A project bootstrapped before an upgrade never plans a bootstrap again, so it never learned about new plugins. The agent asks the person once, batched with its other questions, rather than enabling a plugin itself, because the plugins add large experimental dependencies.

## Source

Approved as written by the maintainer.
