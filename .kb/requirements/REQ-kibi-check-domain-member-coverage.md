---
title: A requirement that names members of a code-read domain must cover every member
status: open
priority: should
firmness: default
required_evidence: tested
tags:
  - proof
  - umbrella
semantic_text: 'A requirement that names members of a domain Kibi reads from the code must cover every member: the commit gate and kibi check report it when the domain gains a member it does not cover, and its proof passes only with a test witness for each member.'
rationale: Requirements that said every host, every operation or all routes went stale when the code gained a member their tests never exercised, and nothing reported it.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: edb430f8630fdfdf10f320fbfe4cf26af6f7804c2a81d3b68136ec9fb2cb4355
semantic_inventory:
  - claim_key: CLAIM-B5D9263BBECF4F03
    claim_text: 'A requirement that names members of a domain Kibi reads from the code must cover every member: the commit gate and kibi check report it when the domain gains a member it does not cover, and its proof passes only with a test witness for each member'
    role: normative
    status: modeled
    span:
      start: 0
      end: 247
    subjects:
      - kibi.domain_coverage
logic_claims:
  - CLAIM-B5D9263BBECF4F03
origin:
  kind: agent
  recorded_at: '2026-12-18T14:52:15.072Z'
id: REQ-kibi-check-domain-member-coverage
type: req
---
A requirement that names members of a domain Kibi reads from the code must cover every member: the commit gate and kibi check report it when the domain gains a member it does not cover, and its proof passes only with a test witness for each member.

## Context

Requirements that said every host, every operation or all routes went stale when the code gained a member their tests never exercised, and nothing reported it. Stated by the maintainer as the next step of the self-consistency work.

## Source

> Maintainer, 2026-12-18: a requirement that names members of a domain Kibi reads from the code must cover every member; the commit gate and kibi check report it when the domain gains a member it does not cover, and its proof passes only with a test witness for each member.
