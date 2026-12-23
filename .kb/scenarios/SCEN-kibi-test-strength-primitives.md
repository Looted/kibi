---
title: A green test run leaves an unasserted test and an uncalled arrow function
status: active
origin:
  kind: agent
  recorded_at: '2026-12-23T04:13:22.042Z'
id: SCEN-kibi-test-strength-primitives
type: scenario
---
Given a project whose test run passes, with one test that asserts nothing and an exported arrow function that no test calls
When a consumer passes the test file, the LCOV trace and the source to the exported functions
Then the unasserted test is reported, the arrow function is not counted as executed, and no mutation is planned inside a comment.