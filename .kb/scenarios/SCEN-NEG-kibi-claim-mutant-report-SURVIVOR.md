---
title: A claim mutant no scenario tells apart is not reported killed
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T18:18:04.243Z'
id: SCEN-NEG-kibi-claim-mutant-report-SURVIVOR
type: scenario
---
Given a requirement whose claim bounds a batch at five files and whose only scenario refuses six files, when kibi coverage computes its proof, then the mutants that read the bound as exactly five or as fewer than five are reported survived, never killed, each with the assumption that would tell it apart (four files, five files) and the outcome the claim predicts there (success). The cases stage still passes.

This is the failure side of the report itself. packages/cli/tests/consumer/claim-mutants.test.ts "a scenario that tells a mutant apart from the claim kills it" exercises it.
