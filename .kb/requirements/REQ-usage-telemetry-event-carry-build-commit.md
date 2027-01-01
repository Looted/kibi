---
title: Usage telemetry events name the commit the Kibi package was packed from
status: open
firmness: default
origin:
  kind: agent
  ref: 'Statement approved as written on 2027-01-01: "New rules are ok".'
  approved_by: maintainer
  recorded_at: '2026-12-31T23:13:33.165Z'
rationale: Maintainers need to tell which build of Kibi an event came from, since a version number does not name the exact source; a build commit names Kibi only, so events stay anonymous.
semantic_text: A usage telemetry event must carry build_commit, the commit of the Kibi source the sending package was packed from, or null when the package was not packed from a Git checkout, and Kibi must not read the workspace repository for it.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: a4ff5e4c7de38f2b82b804eac7a016f2634c55e258db9e905d5669bd3902c5ad
semantic_inventory:
  - claim_key: CLAIM-7E3346AD602FE8C0
    claim_text: A usage telemetry event must carry build_commit, the commit of the Kibi source the sending package was packed from, or null when the package was not packed from a Git checkout
    role: normative
    status: modeled
    span:
      start: 0
      end: 175
    subjects:
      - kibi.usage_telemetry
  - claim_key: CLAIM-3CC84381DCE5B5C6
    claim_text: Kibi must not read the workspace repository for it
    role: normative
    status: modeled
    span:
      start: 181
      end: 231
    subjects:
      - kibi.usage_telemetry
logic_claims:
  - CLAIM-7E3346AD602FE8C0
  - CLAIM-3CC84381DCE5B5C6
id: REQ-usage-telemetry-event-carry-build-commit
type: req
required_evidence: tested
---
A usage telemetry event must carry build_commit, the commit of the Kibi source the sending package was packed from, or null when the package was not packed from a Git checkout, and Kibi must not read the workspace repository for it.

## Context

Maintainers need to tell which build of Kibi an event came from, since a version number does not name the exact source; a build commit names Kibi only, so events stay anonymous.
