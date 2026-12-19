---
title: A requirement that names members of a code-read domain must cover every member
status: open
priority: should
firmness: firm
required_evidence: tested
tags:
  - proof
semantic_text: 'A requirement that names members of a domain Kibi reads from the code (operations, hosts, routes, statuses) must cover every member: the commit gate and kibi check report it when the domain gains a member it does not cover, and its proof passes only with a test witness for each member.'
rationale: Requirements that said every host, every operation or all routes went stale when the code gained a member their tests never exercised, and nothing reported it.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 786677fe2e24438ffd84e2d347d58e99415148635f3b3fa4747238efe032d3cb
semantic_inventory:
  - claim_key: CLAIM-1AF2053FFCEE182A
    claim_text: 'A requirement that names members of a domain Kibi reads from the code (operations, hosts, routes, statuses) must cover every member: the commit gate and kibi check report it when the domain gains a member it does not cover, and its proof passes only with a test witness for each member'
    role: normative
    status: modeled
    span:
      start: 0
      end: 285
    subjects:
      - kibi.domain_coverage
logic_claims:
  - CLAIM-1AF2053FFCEE182A
origin:
  kind: human
  ref: 'Maintainer decision on 2026-12-18 approving this statement as worded, as a firm rule: "A requirement that names members of a domain Kibi reads from the code (operations, hosts, routes, statuses) must cover every member: the commit gate and kibi check report it when the domain gains a member it does not cover, and its proof passes only with a test witness for each member."'
  approved_by: maintainer
  recorded_at: '2026-12-18T18:22:07.055Z'
id: REQ-kibi-check-domain-member-coverage
type: req
---
A requirement that names members of a domain Kibi reads from the code (operations, hosts, routes, statuses) must cover every member: the commit gate and kibi check report it when the domain gains a member it does not cover, and its proof passes only with a test witness for each member.

## Context

Requirements that said every host, every operation or all routes went stale when the code gained a member their tests never exercised, and nothing reported it. Stated by the maintainer as the next step of the self-consistency work.

## Source

> Maintainer, 2026-12-18: A requirement that names members of a domain Kibi reads from the code (operations, hosts, routes, statuses) must cover every member: the commit gate and kibi check report it when the domain gains a member it does not cover, and its proof passes only with a test witness for each member.
