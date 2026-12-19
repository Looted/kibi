---
title: On a merge commit the pre-commit mutation check mutates only the lines that differ from every parent
status: open
priority: should
required_evidence: tested
semantic_text: On a merge commit, the pre-commit mutation check must mutate only the lines that differ from each of the commit's parents, counting a staged test file as changed only when it too differs from each parent.
rationale: A merge stages everything the merged branch changed. Merging develop into a pull request branch put every module develop had changed in scope (39 modules for one merge), so the check ran for 90 to 120 minutes, timed out and blocked the commit, and develop merges were being committed with the hook skipped. What each side brings in unchanged was checked when that side committed it; only conflict resolutions and edits made while merging are new. The maintainer chose to scope the check to that instead of skipping the hook on merges.
origin:
  kind: agent
  approved_by: maintainer
  recorded_at: '2026-12-19T14:03:38.826Z'
tags:
  - mutation
  - pre-commit
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f214e991c702d66a39f98bc759d1fbb91f549a3390095e63c59c51aafb9b9912
semantic_inventory:
  - claim_key: CLAIM-2084A8CE73EDCBBC
    claim_text: On a merge commit, the pre-commit mutation check must mutate only the lines that differ from each of the commit's parents, counting a staged test file as changed only when it too differs from each parent
    role: normative
    status: modeled
    span:
      start: 0
      end: 203
    subjects:
      - kibi.repository.staged_mutation_check
logic_claims:
  - CLAIM-2084A8CE73EDCBBC
id: REQ-staged-mutation-merge-scope
type: req
---
On a merge commit, the pre-commit mutation check must mutate only the lines that differ from each of the commit's parents, counting a staged test file as changed only when it too differs from each parent.

## Context

A merge stages everything the merged branch changed. Merging develop into a pull request branch put every module develop had changed in scope (39 modules for one merge), so the check ran for 90 to 120 minutes, timed out and blocked the commit, and develop merges were being committed with the hook skipped. What each side brings in unchanged was checked when that side committed it; only conflict resolutions and edits made while merging are new. The maintainer chose to scope the check to that instead of skipping the hook on merges.
