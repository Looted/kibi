---
title: The merge train refuses a pull request over the size limit unless it is overridden
status: active
expects: success
tags:
  - ci
origin:
  kind: agent
  recorded_at: '2026-12-18T14:46:27.715Z'
id: SCEN-ci-merge-train-size-limit
type: scenario
---
A labelled pull request with passing checks changes 4,000 lines outside the excluded paths while the limit is 2,500. The merge train does not board it, comments once asking for a split or the override label, and boards it after it is split under the limit or labelled. A pull request that changes 5,000 lines of knowledge base files only is not held.