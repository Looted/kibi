---
title: The pre-commit mutation check must mutate only the lines a staged change adds or modifies in modules that a Stryker lane gates, run only the tests that lane maps to those modules, and block the commit when any of those mutants survives or is not covered
status: closed
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-18T15:37:55.483Z'
rationale: The Stryker lanes gate their modules at 100% but no lane runs automatically (the workflows are dispatch-only), so the gate drifted; the maintainer decided to enforce it at commit time, scoped to the change, instead of running the lanes on a schedule.
semantic_text: The pre-commit mutation check must mutate only the lines a staged change adds or modifies in modules that a Stryker lane gates, run only the tests that lane maps to those modules, and block the commit when any of those mutants survives or is not covered.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 0f5b7c06fc7fd3ae832465b2e2fd4656a10ad00132d0d9737a53410bcd14f3d4
semantic_inventory:
  - claim_key: CLAIM-0C9469B50341ABF3
    claim_text: The pre-commit mutation check must mutate only the lines a staged change adds or modifies in modules that a Stryker lane gates, run only the tests that lane maps to those modules, and block the commit when any of those mutants survives or is not covered
    role: normative
    status: missing
    span:
      start: 0
      end: 253
    subjects:
      - kibi.repository.staged_mutation_check
logic_claims:
  - CLAIM-0C9469B50341ABF3
id: REQ-pre-commit-mutation-check-mutate-only
type: req
priority: should
required_evidence: tested
---
The pre-commit mutation check must mutate only the lines a staged change adds or modifies in modules that a Stryker lane gates, run only the tests that lane maps to those modules, and block the commit when any of those mutants survives or is not covered.

## Context

The Stryker lanes gate their modules at 100% but no lane runs automatically (the workflows are dispatch-only), so the gate drifted; the maintainer decided to enforce it at commit time, scoped to the change, instead of running the lanes on a schedule.
