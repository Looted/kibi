---
title: Portable Agent Plugin hooks give requirement context and never decide a tool call
status: open
priority: must
firmness: default
required_evidence: tested
origin:
  kind: human
  ref: 'Maintainer approval, 2026-12-25, of the proposal to move Kibi''s portable plugin to Agent Plugins 1.1 with hooks: "Yes, please do." Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".'
  approved_by: maintainer
  recorded_at: '2026-12-25T04:46:15.643Z'
rationale: Clients that load only the portable plugin had skills and MCP but no requirement context. Hooks warn and do not block, so that a session without a person keeps running and the commit gate stays the one gate.
semantic_text: In a Kibi workspace, the portable Agent Plugin hooks must give the agent the session brief, the rule note, the requirements behind the code a tool call read or changed, and one reminder before it stops, without approving or denying a tool call.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 2d261678eb88826ee50a5026a367510abd25d6a508fc8d18d7a1f34062252429
semantic_inventory:
  - claim_key: CLAIM-967B693331E1AF7C
    claim_text: In a Kibi workspace, the portable Agent Plugin hooks must give the agent the session brief, the rule note, the requirements behind the code a tool call read or changed, and one reminder before it stops, without approving or denying a tool call
    role: normative
    status: modeled
    span:
      start: 0
      end: 243
logic_claims:
  - CLAIM-967B693331E1AF7C
id: REQ-agent-plugin-portable-hooks
type: req
approved_by: maintainer
---
In a Kibi workspace, the portable Agent Plugin hooks must give the agent the session brief, the rule note, the requirements behind the code a tool call read or changed, and one reminder before it stops, without approving or denying a tool call.

## Context

Clients that load only the portable plugin had skills and MCP but no requirement context. Hooks warn and do not block, so that a session without a person keeps running and the commit gate stays the one gate.

## Source

> Maintainer approval, 2026-12-25, of the proposal to move Kibi's portable plugin to Agent Plugins 1.1 with hooks: "Yes, please do." Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".
