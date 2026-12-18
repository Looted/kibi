---
title: Agent host hooks derive KB write routes from the catalog's kbEffect class
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-17T16:05:26.920Z'
  ref: Maintainer decision, 2026-12-17, approving this statement as worded.
  approved_by: maintainer
rationale: Hooks that tested one tool name missed other write routes (kb_record, kb_supersede, kb_apply_plan), so a session could record a requirement and still be told it recorded nothing.
semantic_text: Every agent host's hooks must derive which tool calls write the KB or record a requirement from the kbEffect class that each catalog operation spec declares.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 101ec1874e3a74285b2f439fcf4506faf203596421092c98abcdee58a5e990fd
semantic_inventory:
  - claim_key: CLAIM-34232A474C8CEB59
    claim_text: Every agent host's hooks must derive which tool calls write the KB or record a requirement from the kbEffect class that each catalog operation spec declares
    role: normative
    status: modeled
    span:
      start: 0
      end: 156
logic_claims:
  - CLAIM-34232A474C8CEB59
id: REQ-every-operation-spec-catalog-declare-required
type: req
semantic_clauses:
  - Every agent host's hooks must derive which tool calls write the KB or record a requirement from the kbEffect class that each catalog operation spec declares.
required_evidence: tested
---
Every agent host's hooks must derive which tool calls write the KB or record a requirement from the kbEffect class that each catalog operation spec declares.

## Context

Hooks that tested one tool name missed the other write routes (kb_record, an applied kb_supersede, kb_apply_plan), so a session could record a requirement and still be told it recorded nothing. Every operation spec declares kbEffect (read, writes-kb or writes-requirement), and a generated registry in agent-core carries it to the hosts.
