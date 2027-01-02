---
title: The engine daemon must refuse a goal sent to its query method when the goal, or a meta-predicate argument or closure in it, calls a predicate that is not on the allow list or calls an unbound variable
status: open
firmness: default
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-23, on the listed rule wordings: "Approve all as listed".'
  approved_by: maintainer
  recorded_at: '2026-12-23T07:54:05.194Z'
rationale: The query method takes Prolog text, so without a structural check a socket client can run shell, database, file stream and temporary file predicates by wrapping them.
semantic_text: The engine daemon must refuse a goal sent to its query method when the goal, or a meta-predicate argument or closure in it, calls a predicate that is not on the allow list or calls an unbound variable.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 25e16797589dff7336f3e286a63601caf48537701bb4da5169eeec3dbf755d47
semantic_inventory:
  - claim_key: CLAIM-CB21DD991207341C
    claim_text: The engine daemon must refuse a goal sent to its query method when the goal, or a meta-predicate argument or closure in it, calls a predicate that is not on the allow list or calls an unbound variable
    role: normative
    status: modeled
    span:
      start: 0
      end: 200
    subjects:
      - kibi.engine.protocol
logic_claims:
  - CLAIM-CB21DD991207341C
id: REQ-engine-daemon-refuse-goal-sent-query
type: req
pair_reviews: []
required_evidence: tested
approved_by: maintainer
---
The engine daemon must refuse a goal sent to its query method when the goal, or a meta-predicate argument or closure in it, calls a predicate that is not on the allow list or calls an unbound variable.

## Context

The query method takes Prolog text, so without a structural check a socket client can run shell, database, file stream and temporary file predicates by wrapping them.
