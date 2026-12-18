---
title: The base version of an edited test is run on the head code and classified
status: active
text_ref: Given a firm requirement whose test and covered code both changed between two revisions, when kibi proof replay-base --base <ref> --json runs, then the test as it was at the base revision runs against the head code and is reported passes when it still passes, fails when it fails and not_runnable when it cannot be built or loaded, and the command exits zero.
origin:
  kind: agent
  recorded_at: '2026-12-17T10:05:08.966Z'
id: SCEN-kibi-proof-replay-base-report
type: scenario
---
Given a firm requirement whose test and covered code both changed between two revisions, when kibi proof replay-base --base <ref> --json runs, then the test as it was at the base revision runs against the head code and is reported passes when it still passes, fails when it fails and not_runnable when it cannot be built or loaded, and the command exits zero.

This is the success side of the replay. packages/cli/tests/consumer/proof-replay-base.test.ts drives the built binary through it.
