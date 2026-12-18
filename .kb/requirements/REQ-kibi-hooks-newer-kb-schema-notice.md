---
title: Kibi agent hooks give the upgrade message for a newer knowledge base and build nothing from it
status: open
priority: must
firmness: default
required_evidence: tested
tags:
  - migration
  - schema
  - hooks
semantic_text: In a workspace whose knowledge base uses a newer schema than it supports, every Kibi agent hook gives the agent the upgrade message at session start, or at the first prompt when the session start could not, and adds nothing else built from the knowledge base.
rationale: 'The hook side of REQ-kibi-refuse-newer-kb-schema: a hook that kept building snippets from a knowledge base it cannot read would show the agent a partial picture, so each hook says to upgrade once and then stays out of the way.'
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Refines REQ-kibi-refuse-newer-kb-schema, which the maintainer approved on 2026-12-18. Maintainer decision, 2026-12-18, approving this requirement as written: "Approve as written".'
  recorded_at: '2026-12-18T15:28:47.797Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 5b2a579431eac6a046a2cc63f33f9b1698dda6e8821bee86e06b04b7bdb35a55
semantic_inventory:
  - claim_key: CLAIM-A42AAF1F361B6563
    claim_text: In a workspace whose knowledge base uses a newer schema than it supports, every Kibi agent hook gives the agent the upgrade message at session start, or at the first prompt when the session start could not, and adds nothing else built from the knowledge base
    role: normative
    status: modeled
    span:
      start: 0
      end: 258
    subjects:
      - kibi.agent_hooks.newer_kb_notice
logic_claims:
  - CLAIM-A42AAF1F361B6563
id: REQ-kibi-hooks-newer-kb-schema-notice
type: req
---
In a workspace whose knowledge base uses a newer schema than it supports, every Kibi agent hook gives the agent the upgrade message at session start, or at the first prompt when the session start could not, and adds nothing else built from the knowledge base.

## Context

The hook side of REQ-kibi-refuse-newer-kb-schema: a hook that kept building snippets from a knowledge base it cannot read would show the agent a partial picture, so each hook says to upgrade once and then stays out of the way.

## Source

> Refines REQ-kibi-refuse-newer-kb-schema, which the maintainer approved on 2026-12-18. Maintainer decision, 2026-12-18, approving this requirement as written: "Approve as written".
