---
title: The pre-commit mutation check blocks the commit on a surviving or uncovered mutant or on its time limit
status: open
priority: should
required_evidence: tested
semantic_text: The pre-commit mutation check must block the commit when a mutant on those lines survives, when no test covers it, or when the check exceeds its time limit.
rationale: 'Split from the combined requirement so the verdict of the check is stated apart from its scope: a surviving or uncovered mutant, or a run that passes KIBI_STAGED_MUTATION_TIMEOUT, fails the commit (it fails closed). The Stryker lanes gate their modules at 100% but no lane runs automatically (the workflows are dispatch-only), so the gate drifted; the maintainer decided to enforce it at commit time, scoped to the change, instead of running the lanes on a schedule.'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 9bb4186682a570e3931dd0dc7a866d8ed02896a655b457e8f720db3e1dcc6a0d
semantic_inventory:
  - claim_key: CLAIM-D2ADC9A27D18988C
    claim_text: The pre-commit mutation check must block the commit when a mutant on those lines survives, when no test covers it, or when the check exceeds its time limit
    role: normative
    status: modeled
    span:
      start: 0
      end: 155
    subjects:
      - kibi.repository.staged_mutation_check
logic_claims:
  - CLAIM-D2ADC9A27D18988C
origin:
  kind: agent
  approved_by: maintainer
  recorded_at: '2026-12-18T15:59:38.461Z'
id: REQ-staged-mutation-blocks
type: req
---
The pre-commit mutation check must block the commit when a mutant on those lines survives, when no test covers it, or when the check exceeds its time limit.

## Context

Split from the combined requirement so the verdict of the check is stated apart from its scope: a surviving or uncovered mutant, or a run that passes KIBI_STAGED_MUTATION_TIMEOUT, fails the commit (it fails closed). The Stryker lanes gate their modules at 100% but no lane runs automatically (the workflows are dispatch-only), so the gate drifted; the maintainer decided to enforce it at commit time, scoped to the change, instead of running the lanes on a schedule.

## Why this changed

Split from the combined requirement so the verdict of the check is stated apart from its scope: a surviving or uncovered mutant, or a run that passes KIBI_STAGED_MUTATION_TIMEOUT, fails the commit (it fails closed). The Stryker lanes gate their modules at 100% but no lane runs automatically (the workflows are dispatch-only), so the gate drifted; the maintainer decided to enforce it at commit time, scoped to the change, instead of running the lanes on a schedule.
