---
title: A pull request's commit range is judged as one commit by the commit gate
status: active
origin:
  kind: agent
  recorded_at: '2026-12-17T15:50:55.050Z'
id: SCEN-check-changed-base-range
type: scenario
---
Given a branch whose commits edit a function that already had no owner at the merge-base and add another function no requirement owns, when kibi check --changed --base main --json runs, then it exits 1 with exactly the owner findings kibi check --staged gives for the same diff squashed onto main (the edited function and the new one, not an untouched one), and leaves the real index, HEAD and working tree as they were; once those changes are gone the same range passes with exit 0.

## Context

The scenario of REQ-kibi-check-changed-base-ref-kb. A base that names no commit is refused with VALIDATION_FAILED, which is not retryable. Assumes the repository's history holds a commit shared by the base and HEAD, and the count of range verdicts that differ from the staged gate's is 0.