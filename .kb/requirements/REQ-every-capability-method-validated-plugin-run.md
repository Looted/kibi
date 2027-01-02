---
title: Every capability method of a validated plugin must run with the capability object the plugin exported as its `this` value
status: open
firmness: default
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-22, approving the requirement that every capability method of a validated plugin runs with the exported capability object as its this value: "Approve the rule".'
  approved_by: maintainer
  recorded_at: '2026-12-22T23:41:26.335Z'
rationale: A plugin may implement a capability as a class instance whose methods read instance state, and a validator that copies the bare method would break it.
semantic_text: Every capability method of a validated plugin must run with the capability object the plugin exported as its `this` value.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 8024a2827b3acc7dd7a8f150225f852c4baf41b2c79b377fa5969c9b3a82273c
semantic_inventory:
  - claim_key: CLAIM-AE93700E158BD712
    claim_text: Every capability method of a validated plugin must run with the capability object the plugin exported as its `this` value
    role: normative
    status: modeled
    span:
      start: 0
      end: 121
    subjects:
      - kibi.capability_plugins.validated_capability
logic_claims:
  - CLAIM-AE93700E158BD712
id: REQ-every-capability-method-validated-plugin-run
type: req
approved_by: maintainer
required_evidence: tested
---
Every capability method of a validated plugin must run with the capability object the plugin exported as its `this` value.

## Context

A plugin may implement a capability as a class instance whose methods read instance state, and a validator that copies the bare method would break it.
