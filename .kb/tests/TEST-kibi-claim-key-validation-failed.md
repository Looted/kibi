---
title: An empty claim subject or property key fails with VALIDATION_FAILED
status: active
origin:
  kind: agent
  recorded_at: '2026-12-31T23:23:58.518Z'
id: TEST-kibi-claim-key-validation-failed
type: test
---
Calls both claim key normalizers with a value that has no usable characters and asserts the VALIDATION_FAILED code, so bad input is not reported as a Kibi fault.
