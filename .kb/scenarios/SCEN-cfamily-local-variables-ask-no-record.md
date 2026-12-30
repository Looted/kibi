---
title: Variables built with arguments in function bodies ask for no symbol record
status: active
expects: success
text_ref: documentation/tests/e2e/packed/cfamily-local-variables.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-30T05:49:50.042Z'
id: SCEN-cfamily-local-variables-ask-no-record
type: scenario
---
Given C, C++, Objective-C and Objective-C++ files whose function, method, function-try-block and gtest bodies build variables with arguments, some with attributes after the parentheses, when they are staged for the installed Kibi's staged check, then it asks for a symbol record for each function, method and class and for none of those variables.