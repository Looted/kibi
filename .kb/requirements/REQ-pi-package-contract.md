---
title: The @getkibi/pi package ships the Pi extension and the canonical Kibi skills
status: open
priority: must
firmness: default
required_evidence: tested
semantic_text: The @getkibi/pi package must declare its extension and the canonical Kibi skills in a Pi package manifest.
rationale: Pi installs extensions and skills from a package's manifest, so a package that leaves one out gives a session no Kibi hooks or no workflow guidance.
origin:
  kind: agent
  ref: Maintainer decision on 2026-12-25, choosing "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".
  approved_by: maintainer
  recorded_at: '2026-12-25T04:45:44.496Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 1547443228497f49d7a3d82908c8a6b4944d3266db1d50221efa2e65d57631da
semantic_inventory:
  - claim_key: CLAIM-CEA299AE8D9A2389
    claim_text: The @getkibi/pi package must declare its extension and the canonical Kibi skills in a Pi package manifest
    role: normative
    status: modeled
    span:
      start: 0
      end: 105
    subjects:
      - kibi.pi.package
logic_claims:
  - CLAIM-CEA299AE8D9A2389
id: REQ-pi-package-contract
type: req
approved_by: maintainer
---
The @getkibi/pi package must declare its extension and the canonical Kibi skills in a Pi package manifest.

## Context

Pi installs extensions and skills from a package's manifest, so a package that leaves one out gives a session no Kibi hooks or no workflow guidance. Pi support was asked for by the maintainer.

## Source

> Maintainer decision on 2026-12-25, choosing "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".
