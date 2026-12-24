---
title: A test-like directory name below src is rejected as evidence of test code
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-23T23:35:29.757Z'
id: SCEN-NEG-kibi-hook-src-directory-name-rejected
type: scenario
---
Given a source file below src in a directory named specs, test or fixtures, with no other sign of being a test
When a hook sees an edit of it
Then the directory name is not accepted as making it test code, and the agent gets the source guidance