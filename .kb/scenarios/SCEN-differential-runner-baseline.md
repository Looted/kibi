---
title: The baseline is the last published release
status: active
origin:
  kind: agent
  recorded_at: '2026-12-18T15:29:46.708Z'
id: SCEN-differential-runner-baseline
type: scenario
---
Given release.json on master naming package versions, when the runner installs them into the cache and runs the corpus, then the baseline is those versions; given a scenario file whose id, findings or assertions are missing, the run refuses the corpus.
