---
title: Doctor reports installed package provenance without requiring exported manifests
status: open
tags:
  - doctor
  - packaging
  - provenance
priority: must
semantic_text: When kibi doctor runs with JSON output on an installed consumer workspace, it must report the installed @getkibi/mcp package version by resolving the package entrypoint whenever the package does not export its package.json subpath. The doctor must not emit the package-provenance-unresolved migration action when every probed Kibi package resolves to an installed manifest. The package-provenance-unresolved migration action is reserved for packages that are genuinely absent from the install graph.
logic_claims:
  - CLAIM-6142695CE5DDEA05
  - CLAIM-BEE788A61C4A7D8B
  - CLAIM-4C2B0FF892A705D9
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f7e0e36ff32dc99d7b1acfc8c9c5e9645249cdd1fde3f26bace9bf9e5f08e50d
semantic_inventory:
  - claim_key: CLAIM-6142695CE5DDEA05
    claim_text: When kibi doctor runs with JSON output on an installed consumer workspace, it must report the installed @getkibi/mcp package version by resolving the package entrypoint whenever the package does not export its package.json subpath
    role: condition
    status: modeled
    span:
      start: 0
      end: 230
  - claim_key: CLAIM-BEE788A61C4A7D8B
    claim_text: The doctor must not emit the package-provenance-unresolved migration action when every probed Kibi package resolves to an installed manifest
    role: normative
    status: modeled
    span:
      start: 232
      end: 372
  - claim_key: CLAIM-4C2B0FF892A705D9
    claim_text: The package-provenance-unresolved migration action is reserved for packages that are genuinely absent from the install graph
    role: descriptive
    status: modeled
    span:
      start: 374
      end: 498
id: REQ-cli-doctor-packed-provenance
type: req
semantic_clauses:
  - When kibi doctor runs with JSON output on an installed consumer workspace, it must report the installed @getkibi/mcp package version by resolving the package entrypoint whenever the package does not export its package.json subpath
  - The doctor must not emit the package-provenance-unresolved migration action when every probed Kibi package resolves to an installed manifest
  - The package-provenance-unresolved migration action is reserved for packages that are genuinely absent from the install graph
origin:
  kind: migration
  ref: 'kibi migrate v5->v6 Firmness relabelled to default until reviewed. Maintainer decision, 2026-11-03, approving the requirements audit fixes (exact bundled skill sets, the kibi-provable-code skill requirement, requirement body cleanup, firmness relabelling and neutral origin references): "Yes, do both suggested." Maintainer decision, 2026-11-11, approving the entity context recovered from history in the KB gold-standard review (context batch 5): "Ok"'
  recorded_at: '2026-10-04T01:17:15.284Z'
firmness: default
required_evidence: tested
---
When kibi doctor runs with JSON output on an installed consumer workspace, it must report the installed @getkibi/mcp package version by resolving the package entrypoint whenever the package does not export its package.json subpath. The doctor must not emit the package-provenance-unresolved migration action when every probed Kibi package resolves to an installed manifest. The package-provenance-unresolved migration action is reserved for packages that are genuinely absent from the install graph.

## Why
Published `kibi-mcp` hides `./package.json` in its exports map. Doctor therefore couldn't read the installed version, and it told users with correct installs to fix their package provenance. Source: Commit "resolve packed MCP provenance".
