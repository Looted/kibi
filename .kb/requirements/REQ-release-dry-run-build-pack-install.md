---
title: The release dry run must build, pack and install the packages from a full clean clone that has no dist or node_modules, failing when a tarball lacks a file its package.json points at or when the install prints a peer-dependency, deprecated or engine warning
status: open
firmness: default
origin:
  kind: agent
  ref: Maintainer decision, 2026-12-18, approving this statement as worded.
  approved_by: maintainer
  recorded_at: '2026-12-18T16:42:33.772Z'
rationale: A release step that fails without dist, a deprecation-and-engine warning on install and a shallow-clone loop escaped to a pre-release because the dry run ran in a checkout that already had its build output.
semantic_text: The release dry run must build, pack and install the packages from a full clean clone that has no dist or node_modules, failing when a tarball lacks a file its package.json points at or when the install prints a peer-dependency, deprecated or engine warning.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 0c221b5870f991a9d00e21b1753310dbdfe33fface7edd954313525d65efb72c
semantic_inventory:
  - claim_key: CLAIM-2284616EF90C7594
    claim_text: The release dry run must build, pack and install the packages from a full clean clone that has no dist or node_modules, failing when a tarball lacks a file its package.json points at or when the install prints a peer-dependency, deprecated or engine warning
    role: normative
    status: modeled
    span:
      start: 0
      end: 257
    subjects:
      - kibi.release.dry_run_clean_clone
logic_claims:
  - CLAIM-2284616EF90C7594
id: REQ-release-dry-run-build-pack-install
type: req
required_evidence: tested
---
The release dry run must build, pack and install the packages from a full clean clone that has no dist or node_modules, failing when a tarball lacks a file its package.json points at or when the install prints a peer-dependency, deprecated or engine warning.

## Context

A release step that fails without dist, a deprecation-and-engine warning on install and a shallow-clone loop escaped to a pre-release because the dry run ran in a checkout that already had its build output.
