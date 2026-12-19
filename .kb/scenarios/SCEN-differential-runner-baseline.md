---
title: The baseline is the last published release
status: active
origin:
  kind: agent
  recorded_at: '2026-12-18T15:29:46.708Z'
id: SCEN-differential-runner-baseline
type: scenario
---
Given npm serving package versions under the latest dist-tag while release.json on master already names newer ones, when the runner installs the served versions into the cache and runs the corpus, then the baseline is the served versions; given a scenario file whose id, findings or assertions are missing, the run refuses the corpus.