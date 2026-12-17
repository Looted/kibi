---
title: ^^("^^(\"Every agent host's hooks must count an applied kb_supersede (a call with approvedPlanHash, or kibi…\",'http://www.w3.org/2001/XMLSchema#string')",'http://www.w3.org/2001/XMLSchema#string')
status: open
firmness: default
origin:
  kind: agent
  ref: 'Owner decision 2026-12-17: asked "Approve the 17 new requirements the bug-hunt fixes add?", answered "Approve all 17".'
  approved_by: maintainer
  recorded_at: '2026-12-17T08:09:57.239Z'
rationale: A session that superseded a requirement was told at Stop that it recorded nothing, which blocked the turn on Codex, and got no signoff reminder for the requirement it wrote.
semantic_text: Every agent host's hooks must count an applied kb_supersede (a call with approvedPlanHash, or kibi supersede) as a KB write that records a requirement, and must not count a plan-only call or a dry run.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 70945d0d03c999318cda64cc556d78204b4591e99f1d667fc109814f568cd630
semantic_inventory:
  - claim_key: CLAIM-661EDFA817B512B0
    claim_text: Every agent host's hooks must count an applied kb_supersede (a call with approvedPlanHash, or kibi supersede) as a KB write that records a requirement, and must not count a plan-only call or a dry run
    role: normative
    status: modeled
    span:
      start: 0
      end: 200
    subjects:
      - kibi.agent_hooks.kb_write_count
logic_claims:
  - CLAIM-661EDFA817B512B0
id: REQ-every-agent-host-s-hooks-count
type: req
required_evidence: tested
---
Every agent host's hooks must count an applied kb_supersede (a call with approvedPlanHash, or kibi supersede) as a KB write that records a requirement, and must not count a plan-only call or a dry run.

## Context

A session that superseded a requirement was told at Stop that it recorded nothing, which blocked the turn on Codex, and got no signoff reminder for the requirement it wrote.
