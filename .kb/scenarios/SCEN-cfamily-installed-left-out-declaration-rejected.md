---
title: A staged check that left out a C, C++ or C# declaration the tag queries miss would be caught
status: active
expects: rejection
tags:
  - negative-path
text_ref: documentation/tests/e2e/packed/cfamily-source-analysis.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-26T16:59:14.970Z'
id: SCEN-cfamily-installed-left-out-declaration-rejected
type: scenario
---
Given a changed file with a declaration that the grammar's tag queries leave out and no symbol record for it, when the installed staged check runs, then the commit is rejected and the declaration is named. A build that reported nothing for it would let the commit through, which the packed end-to-end test catches.