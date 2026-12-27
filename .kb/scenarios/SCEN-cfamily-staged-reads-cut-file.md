---
title: 'A file that #if branches cut apart is read when every branch parses'
status: active
expects: success
text_ref: packages/cli/tests/commands/check-staged-cfamily-branches.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-27T10:16:54.683Z'
id: SCEN-cfamily-staged-reads-cut-file
type: scenario
---
Given a C++ file whose two `#if` branches each open the same function body, when the staged check runs, then the file is not refused as partly parsed and the function of each branch is named.