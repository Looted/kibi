---
title: ci-required fails a pull request when a mutant in the lines it changes in a gated module survives or is uncovered
status: open
priority: should
required_evidence: tested
firmness: default
tags:
  - ci
  - mutation
semantic_text: The ci-required check must fail a pull request when any mutant in the lines the pull request changes in a module a Stryker lane gates survives or is not covered by a test, judged over the pull request's own changes against its merge base with the base branch.
origin:
  kind: human
  ref: 'Maintainer decision, 2026-12-20: Add CI backstop (a CI job that mutation-tests each pull request''s changed lines).'
  approved_by: maintainer
  recorded_at: '2026-12-20T06:49:46.536Z'
approval_ref: 'Dec 20 2026 decision: Add CI backstop'
rationale: The commit-time mutation check blocks a surviving mutant only in a commit made with the hook installed. Commits made on branches cut before the hook existed, or with --no-verify, skipped it, and 74 surviving mutants reached develop in a day. Running the same check in CI over the pull request's own changes, against its merge base so what develop gained since is not charged to the branch, keeps those commits from landing.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 70172058a9d32921158f357b367c1b10cb6fc67c59a9b1e9ebe9e26261b2a711
semantic_inventory:
  - claim_key: CLAIM-058E0E43C2514011
    claim_text: The ci-required check must fail a pull request when any mutant in the lines the pull request changes in a module a Stryker lane gates survives or is not covered by a test, judged over the pull request's own changes against its merge base with the base branch
    role: normative
    status: modeled
    span:
      start: 0
      end: 258
logic_claims:
  - CLAIM-058E0E43C2514011
id: REQ-ci-staged-mutation-backstop
type: req
---
The ci-required check must fail a pull request when any mutant in the lines the pull request changes in a module a Stryker lane gates survives or is not covered by a test, judged over the pull request's own changes against its merge base with the base branch.

## Context

The commit-time mutation check blocks a surviving mutant only in a commit made with the hook installed. Commits made on branches cut before the hook existed, or with --no-verify, skipped it, and 74 surviving mutants reached develop in a day. Running the same check in CI over the pull request's own changes, against its merge base so what develop gained since is not charged to the branch, keeps those commits from landing.

## Source

> Maintainer decision, 2026-12-20: Add CI backstop (a CI job that mutation-tests each pull request's changed lines).
