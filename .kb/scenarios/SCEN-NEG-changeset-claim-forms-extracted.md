---
title: A sentence that fits no claim form is no claim
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T15:03:38.512Z'
id: SCEN-NEG-changeset-claim-forms-extracted
type: scenario
---
Given a pending changeset sentence with a condition or another noun ("the same edit made again", "every requirement", "no longer spawns git"), when the check runs, it extracts no claim and asks for no test; when the sentence contains a claim keyword such as "no longer" or "identical", it prints a note naming the sentence and still passes.
