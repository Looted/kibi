---
title: The schema 23 upgrade rewrites nothing and warns that older releases ignore domain_source
status: open
priority: should
firmness: default
required_evidence: tested
tags:
  - migration
semantic_text: The schema 23 upgrade must say in its note that Kibi releases before schema 23 ignore domain_source and check nothing.
rationale: A Kibi release that predates schema 23 ignores domain_source on a set fact, so it checks nothing about the members the fact names, and only kibi migrate says the schema is newer; the upgrade note must tell a mixed-version team to upgrade together. The field is optional, so the upgrade has nothing to rewrite.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 68b0c9ee282bd28e5c687fe8c1f60502a3a18935ce5a85698058b8591143f1d1
semantic_inventory:
  - claim_key: CLAIM-D5D87CE68D49DDBD
    claim_text: The schema 23 upgrade must say in its note that Kibi releases before schema 23 ignore domain_source and check nothing
    role: normative
    status: modeled
    span:
      start: 0
      end: 117
    subjects:
      - kibi.domain_coverage
logic_claims:
  - CLAIM-D5D87CE68D49DDBD
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-18, approving schema 23 for the domain coverage check: "Approve schema 23".'
  approved_by: maintainer
  recorded_at: '2026-12-18T18:38:20.139Z'
id: REQ-kibi-schema-23-domain-coverage
type: req
---
The schema 23 upgrade must say in its note that Kibi releases before schema 23 ignore domain_source and check nothing.

## Context

A Kibi release that predates schema 23 ignores domain_source on a set fact, so it checks nothing about the members the fact names, and only kibi migrate says the schema is newer. Raising the KB schema to 23 lets kibi migrate record the new generation once, and says in its note that everyone on the project needs this release or later. The field is optional, so the upgrade has nothing to rewrite. Stated by the maintainer's rule that a change to the shape of the records ships with a schema bump (hard rollout); approval pending.

## Source

> Maintainer rule relayed in the session task, 2026-12-18: a change to the shape of the records ships with a KB schema bump and a hard rollout.
