---
title: Kibi must start its SWI-Prolog engine in a workspace whose folder name has non-ASCII letters, whatever the process locale (POSIX, C or unset)
status: open
firmness: default
origin:
  kind: agent
  approved_by: maintainer
  ref: Maintainer approved the statement as written, 2026-12-20
  recorded_at: '2026-12-20T06:41:45.600Z'
rationale: SWI-Prolog 9 fails to initialise when its working directory has non-ASCII bytes and the process locale is not UTF-8, before it runs any goal, so every command in a workspace such as a folder named with accented letters ended with 'Prolog initialisation failed' when the CLI ran with LANG unset (a container, a service, a CI job). REQ-prolog-utf8-text keeps the text Kibi exchanges; this keeps the engine itself starting.
semantic_text: Kibi must start its SWI-Prolog engine in a workspace whose folder name has non-ASCII letters, whatever the process locale (POSIX, C or unset).
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: d99841d97105cb64886e234ea07f6ff8a45cf020dcb11219b9ed2d7dfb3eed39
semantic_inventory:
  - claim_key: CLAIM-696FA3B5172728A4
    claim_text: Kibi must start its SWI-Prolog engine in a workspace whose folder name has non-ASCII letters, whatever the process locale (POSIX, C or unset)
    role: normative
    status: modeled
    span:
      start: 0
      end: 141
logic_claims:
  - CLAIM-696FA3B5172728A4
id: REQ-kibi-start-swi-prolog-engine-workspace
type: req
required_evidence: tested
---
Kibi must start its SWI-Prolog engine in a workspace whose folder name has non-ASCII letters, whatever the process locale (POSIX, C or unset).

## Context

SWI-Prolog 9 fails to initialise when its working directory has non-ASCII bytes and the process locale is not UTF-8, before it runs any goal, so every command in a workspace such as a folder named with accented letters ended with 'Prolog initialisation failed' when the CLI ran with LANG unset (a container, a service, a CI job). REQ-prolog-utf8-text keeps the text Kibi exchanges; this keeps the engine itself starting.
