---
title: A scenario that tells a claim mutant apart from the claim kills it
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-08T18:19:29.475Z'
id: SCEN-kibi-claim-mutant-report
type: scenario
---
Steps:

1. Ground "An upload batch must hold at most 5 files" on files_per_batch lte 5, specified by an active scenario that assumes six files and expects rejection.
2. kibi coverage reports six claim mutants for the cases stage: four killed by the six-file scenario, two survived (eq 5 with four files accepted, lt 5 with five files accepted), each with the assumption a scenario would state. The cases stage still passes.
3. kibi coverage --cases prints the mutant summary and each survivor.
4. Add active scenarios that assume five files and four files and expect success: every mutant is killed and the cases stage still passes.
