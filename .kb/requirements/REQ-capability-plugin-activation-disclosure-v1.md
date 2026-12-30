---
title: Explicit activation and network disclosure
status: open
tags:
  - plugins
semantic_text: A capability plugin must be activated only from explicit package.json kibi.plugins configuration, except the bundled search hints and search rerank plugins, which are on unless the project declines them. A bundled plugin that uses the network must say so in its provider stamp and its documentation. A capability plugin package must resolve from the project-local dependency graph and must not use a global installation. Plugin permission metadata must not be an allowed provider operation for sandbox enforcement.
logic_claims:
  - CLAIM-8106A383E3018577
  - CLAIM-E8D016AD43095510
  - CLAIM-D5F22EE18EE4D00D
  - CLAIM-5BAA13F7DBEB043C
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: dadce9203495c26ae5e5caddb9d9de537ea92072fe657971bf5c1f7c6b9a9be6
semantic_inventory:
  - claim_key: CLAIM-8106A383E3018577
    claim_text: A capability plugin must be activated only from explicit package.json kibi.plugins configuration, except the bundled search hints and search rerank plugins, which are on unless the project declines them
    role: exception
    status: modeled
    span:
      start: 0
      end: 202
  - claim_key: CLAIM-E8D016AD43095510
    claim_text: A bundled plugin that uses the network must say so in its provider stamp and its documentation
    role: normative
    status: modeled
    span:
      start: 204
      end: 298
  - claim_key: CLAIM-D5F22EE18EE4D00D
    claim_text: A capability plugin package must resolve from the project-local dependency graph and must not use a global installation
    role: normative
    status: modeled
    span:
      start: 300
      end: 419
  - claim_key: CLAIM-5BAA13F7DBEB043C
    claim_text: Plugin permission metadata must not be an allowed provider operation for sandbox enforcement
    role: normative
    status: modeled
    span:
      start: 421
      end: 513
id: REQ-capability-plugin-activation-disclosure-v1
type: req
proof_exempt: false
semantic_clauses:
  - A capability plugin must be activated only from explicit package.json kibi.plugins configuration, except the bundled search hints and search rerank plugins, which are on unless the project declines them.
  - A bundled plugin that uses the network must say so in its provider stamp and its documentation.
  - A capability plugin package must resolve from the project-local dependency graph and must not use a global installation.
  - Plugin permission metadata must not be an allowed provider operation for sandbox enforcement.
origin:
  kind: migration
  recorded_at: '2026-10-04T01:17:15.284Z'
  ref: 'kibi migrate v5->v6 Firmness relabelled to default until reviewed. Maintainer decision, 2026-12-30, on the card "Approve the search reranker rule wordings (now 7 blocks, 10 rules)?": "Approve all, rename third band".'
  approved_by: maintainer
firmness: default
required_evidence: tested
approved_by: maintainer
approval_ref: 'Maintainer decision, 2026-12-30, on the card "Approve the search reranker rule wordings (now 7 blocks, 10 rules)?": "Approve all, rename third band".'
---
# REQ-capability-plugin-activation-disclosure-v1

A capability plugin must be activated only from explicit package.json kibi.plugins configuration, except the bundled search hints and search rerank plugins, which are on unless the project declines them. A bundled plugin that uses the network must say so in its provider stamp and its documentation. A capability plugin package must resolve from the project-local dependency graph and must not use a global installation. Plugin permission metadata must not be an allowed provider operation for sandbox enforcement.

## Why
Activating a package grants it code-execution trust, so it must be an explicit, declared, project-local choice. Global installs and ambient packages are rejected. The plugins Kibi bundles are its own code, so the search hints and search rerank plugins are on by default, and one that uses the network has to say so. Permission metadata is disclosure for operators only, because Kibi can't sandbox a package after importing it. Source: docs/plugin-development.md, "Trust boundary".

## Source

> Maintainer decision, 2026-12-30, on the card "Approve the search reranker rule wordings (now 7 blocks, 10 rules)?": "Approve all, rename third band".