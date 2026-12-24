---
title: A timestamp Kibi writes in YAML is in UTC with a Z designator, and others stay as written
status: open
firmness: default
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-24, on the reworded timestamp rule: "Narrow the rule".'
  approved_by: maintainer
  recorded_at: '2026-12-24T07:55:10.525Z'
rationale: Other readers of the file take a timestamp without a zone as local time, and rewriting values nobody changed would add unrelated lines to a small edit.
semantic_text: A timestamp Kibi writes in YAML must be in UTC with a Z designator; a timestamp it does not change stays as the author wrote it.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 0f951be09b79de73e4310d4e0912e5b7bd4b2ad25d7b93ab0e16fd3d9c34129a
semantic_inventory:
  - claim_key: CLAIM-E351FA78E02D36D1
    claim_text: A timestamp Kibi writes in YAML must be in UTC with a Z designator
    role: normative
    status: modeled
    span:
      start: 0
      end: 66
    subjects:
      - kibi.yaml.rewrite
  - claim_key: CLAIM-C1B4940107056115
    claim_text: a timestamp it does not change stays as the author wrote it
    role: descriptive
    status: modeled
    span:
      start: 68
      end: 127
    subjects:
      - kibi.yaml.rewrite
logic_claims:
  - CLAIM-E351FA78E02D36D1
  - CLAIM-C1B4940107056115
id: REQ-yaml-kibi-rewrites-keep-every-timestamp
type: req
approved_by: maintainer
required_evidence: tested
---
A timestamp Kibi writes in YAML must be in UTC with a Z designator; a timestamp it does not change stays as the author wrote it.

## Context

Other readers of the file take a timestamp without a zone as local time, and rewriting values nobody changed would add unrelated lines to a small edit. A coordinate refresh writes the whole symbol manifest, so it writes every timestamp in it.

## Source

> Maintainer decision, 2026-12-24, on the reworded timestamp rule: "Narrow the rule".