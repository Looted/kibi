---
title: Release packaging ships only verified, symlink-free bundled SWI-Prolog runtimes and a dry run that cannot publish
status: open
tags:
  - prolog
  - bundle
  - release
  - lane:strict
priority: must
text_ref: scripts/populate-swipl-platform-packages.mjs
semantic_text: Release packaging must populate each @getkibi/swipl platform package only from a SWI-Prolog archive whose SHA-256 sidecar, pinned provenance, and binary SHA-256 all verify. Release packaging must ship each platform package payload as regular files with no symbolic links. The release dry-run workflow must not be able to publish.
logic_claims:
  - CLAIM-CE4BE82482811353
  - CLAIM-7D4BAD0538477DBF
  - CLAIM-394EBFBE57F6F403
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: bd6ac8719f7b5a31636542dff944393be78e1994b1eaac37215f5cf415163adf
semantic_inventory:
  - claim_key: CLAIM-CE4BE82482811353
    claim_text: Release packaging must populate each @getkibi/swipl platform package only from a SWI-Prolog archive whose SHA-256 sidecar, pinned provenance, and binary SHA-256 all verify
    role: normative
    status: modeled
    span:
      start: 0
      end: 171
  - claim_key: CLAIM-7D4BAD0538477DBF
    claim_text: Release packaging must ship each platform package payload as regular files with no symbolic links
    role: normative
    status: modeled
    span:
      start: 173
      end: 270
  - claim_key: CLAIM-394EBFBE57F6F403
    claim_text: The release dry-run workflow must not be able to publish
    role: normative
    status: modeled
    span:
      start: 272
      end: 328
id: REQ-prolog-bundled-release
type: req
origin:
  kind: migration
  ref: 'kibi migrate v5->v6 Firmness relabelled to default until reviewed. Maintainer decision, 2026-11-03, approving the requirements audit fixes (exact bundled skill sets, the kibi-provable-code skill requirement, requirement body cleanup, firmness relabelling and neutral origin references): "Yes, do both suggested." Maintainer decision, 2026-11-11, approving the entity context recovered from history in the KB gold-standard review (context batch 4): "Ok"'
  recorded_at: '2026-10-04T01:17:15.284Z'
firmness: default
required_evidence: tested
---
Release packaging must populate each @getkibi/swipl platform package only from a SWI-Prolog archive whose SHA-256 sidecar, pinned provenance, and binary SHA-256 all verify. Release packaging must ship each platform package payload as regular files with no symbolic links. The release dry-run workflow must not be able to publish.

## Why
A bundle is native code shipped to every user, so it must be the exact bytes the release built. Each archive is bound to the release commit and run, and verified before packing. `npm pack` drops symlinks, so libraries loaded through symlinks are materialized as regular files. The dry run has no secrets and no publish step, so it can't publish by accident. Source: PR 299 phase 4.
