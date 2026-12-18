---
title: A malformed or stale case witness is not counted as an observation
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-17T15:52:57.724Z'
id: SCEN-NEG-kibi-case-witness-report-STALE
type: scenario
---
Given a requirement whose claim bounds a batch at five files and a test that recorded an observation for it, when the observation is malformed, names a test outside the run, or sits on a receipt that is no longer fresh, then kibi coverage does not count it: the case and the surviving mutant it would have witnessed stay unobserved, no "Tests observed" line is printed for it, and the cases stage status does not change. A malformed or foreign line is reported as a case_witness_rejection on the kibi prove run and never fails the proof.

This is the failure side of the report itself. packages/cli/tests/consumer/case-witnesses.test.ts "malformed, foreign and stale observations do not count" exercises it.