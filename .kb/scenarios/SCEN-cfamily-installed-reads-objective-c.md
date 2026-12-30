---
title: Objective-C declarations are read with their locators
status: active
expects: success
text_ref: documentation/tests/e2e/packed/cfamily-source-analysis.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-29T06:39:46.029Z'
id: SCEN-cfamily-installed-reads-objective-c
type: scenario
---
Given the installed plugin and the Objective-C grammar pack, when a `.m` file, or a `.h` header that declares a class or protocol, declares classes, methods and types, then the staged check names each with its locator.