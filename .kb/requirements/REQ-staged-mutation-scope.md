---
title: The pre-commit mutation check mutates only the changed lines of lane-gated modules and runs only the lane's mapped tests
status: open
priority: should
required_evidence: tested
semantic_text: The pre-commit mutation check must mutate only the lines a staged change adds or modifies in modules that a Stryker lane gates, and run only the tests that lane maps to those modules.
rationale: 'Split from the combined requirement so the scope of the check is stated apart from its verdict: it mutates changed lines and runs the lane''s mapped tests, which keeps a commit to seconds instead of the hours a full lane takes. The Stryker lanes gate their modules at 100% but no lane runs automatically (the workflows are dispatch-only), so the gate drifted; the maintainer decided to enforce it at commit time, scoped to the change, instead of running the lanes on a schedule.'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 93213e7570478c98803fd0d80eb7725089aa775229073169c257c1fd0879db9a
semantic_inventory:
  - claim_key: CLAIM-2E6BCB6EC009E000
    claim_text: The pre-commit mutation check must mutate only the lines a staged change adds or modifies in modules that a Stryker lane gates, and run only the tests that lane maps to those modules
    role: normative
    status: modeled
    span:
      start: 0
      end: 182
    subjects:
      - kibi.repository.staged_mutation_check
logic_claims:
  - CLAIM-2E6BCB6EC009E000
origin:
  kind: agent
  approved_by: maintainer
  recorded_at: '2026-12-18T15:59:34.239Z'
id: REQ-staged-mutation-scope
type: req
---
The pre-commit mutation check must mutate only the lines a staged change adds or modifies in modules that a Stryker lane gates, and run only the tests that lane maps to those modules.

## Context

Split from the combined requirement so the scope of the check is stated apart from its verdict: it mutates changed lines and runs the lane's mapped tests, which keeps a commit to seconds instead of the hours a full lane takes. The Stryker lanes gate their modules at 100% but no lane runs automatically (the workflows are dispatch-only), so the gate drifted; the maintainer decided to enforce it at commit time, scoped to the change, instead of running the lanes on a schedule.

## Why this changed

Split from the combined requirement so the scope of the check is stated apart from its verdict: it mutates changed lines and runs the lane's mapped tests, which keeps a commit to seconds instead of the hours a full lane takes. The Stryker lanes gate their modules at 100% but no lane runs automatically (the workflows are dispatch-only), so the gate drifted; the maintainer decided to enforce it at commit time, scoped to the change, instead of running the lanes on a schedule.
