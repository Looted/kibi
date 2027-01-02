---
title: The upgrade corpus must run its cases through the installed pre-commit hook and kibi doctor with Kibi installed from the packed tarballs under npm, pnpm, Yarn and Bun, at the repository root and in a workspace member folder
status: open
firmness: default
origin:
  kind: agent
  ref: Maintainer decision, 2026-12-18, approving this statement as worded.
  approved_by: maintainer
  recorded_at: '2026-12-18T16:42:26.650Z'
rationale: Install-layout and package-manager defects escaped to a pre-release because the corpus ran without the real hook and doctor, with Kibi only at the repository root and under one package manager.
semantic_text: The upgrade corpus must run its cases through the installed pre-commit hook and kibi doctor with Kibi installed from the packed tarballs under npm, pnpm, Yarn and Bun, at the repository root and in a workspace member folder.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 25cfcd99c9e7486e500479a83756a778ff1d1af01a4f7089205a12dc4ea1eee5
semantic_inventory:
  - claim_key: CLAIM-F69BC68E7DA9E2A5
    claim_text: The upgrade corpus must run its cases through the installed pre-commit hook and kibi doctor with Kibi installed from the packed tarballs under npm, pnpm, Yarn and Bun, at the repository root and in a workspace member folder
    role: normative
    status: modeled
    span:
      start: 0
      end: 223
    subjects:
      - kibi.upgrade_corpus.install_matrix
logic_claims:
  - CLAIM-F69BC68E7DA9E2A5
id: REQ-upgrade-corpus-run-every-case-through
type: req
required_evidence: tested
---
The upgrade corpus must run its cases through the installed pre-commit hook and kibi doctor with Kibi installed from the packed tarballs under npm, pnpm, Yarn and Bun, at the repository root and in a workspace member folder.

## Context

Install-layout and package-manager defects escaped to a pre-release because the corpus ran without the real hook and doctor, with Kibi only at the repository root and under one package manager.
