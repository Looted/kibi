---
title: The merge train boards a pull request only with a recorded review of its current head
status: active
expects: success
tags:
  - ci
origin:
  kind: agent
  recorded_at: '2026-12-18T14:46:20.582Z'
id: SCEN-ci-merge-train-review
type: scenario
---
A labelled pull request with passing checks has a comment from a repository member whose first line is Kibi review: pass followed by its head commit. The merge train boards it. After a commit that changes code, only a new review of the new head lets it board again; a merge of the base branch or a refresh of test receipts keeps the review.