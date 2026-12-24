---
title: A cancelled pull request CI run starts nothing but its required aggregate check
status: open
priority: should
tags:
  - ci
semantic_text: A cancelled pull request run of the Kibi CI workflows must start no further job or step except the required aggregate check.
rationale: A superseded run kept starting its jobs, holding its concurrency group and runners, so the run for the newer push waited for it. The aggregate check still runs because a skipped required check counts as passing.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 2555bde48e370dba206836540dd861b8e577c8b4a5c7674db7b3ee28355b0183
semantic_inventory:
  - claim_key: CLAIM-B592DD29AFC3FB13
    claim_text: A cancelled pull request run of the Kibi CI workflows must start no further job or step except the required aggregate check
    role: exception
    status: modeled
    span:
      start: 0
      end: 123
    subjects:
      - kibi.ci.cancelled_runs
logic_claims:
  - CLAIM-B592DD29AFC3FB13
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-24, on the new CI rule for cancelled pull request runs: "Approve the rule".'
  approved_by: maintainer
  recorded_at: '2026-12-24T13:48:38.128Z'
id: REQ-ci-cancelled-run-stops
type: req
pair_reviews: []
required_evidence: tested
approved_by: maintainer
---
A cancelled pull request run of the Kibi CI workflows must start no further job or step except the required aggregate check.

## Context

A superseded run kept starting its jobs, holding its concurrency group and runners, so the run for the newer push waited for it. The aggregate check still runs because a skipped required check counts as passing.
