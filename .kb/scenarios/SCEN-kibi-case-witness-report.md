---
title: Tests observe the cases and mutants of a bound and a contradicting observation is reported
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-17T15:52:56.152Z'
id: SCEN-kibi-case-witness-report
type: scenario
---
Steps:

1. Ground "An upload batch must hold at most 5 files" on files_per_batch lte 5, specified by an active scenario that assumes six files and expects rejection, and validated by two tests that run under kibi prove.
2. One test records the inputs it ran with recordCaseWitness (six files, rejection); the other appends plain kibi.case-witness.v1 JSON lines (four files and five files, success), the way a test in any language would.
3. kibi prove passes both tests and stores their observations on their receipts as case_witnesses.
4. kibi proof explain and kibi coverage --cases report that tests observed 1 of 1 rejection cases and name the test that observed each case and each surviving claim mutant. The cases stage status is the one it had before any test recorded anything.
5. A test that records six files accepted is reported as a contradicting witness for the case past the bound, and still changes no stage status.