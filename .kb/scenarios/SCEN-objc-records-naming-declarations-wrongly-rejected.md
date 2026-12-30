---
title: Records that name Objective-C declarations apart or wrongly are rejected
status: active
expects: rejection
tags:
  - negative-path
text_ref: documentation/tests/e2e/packed/objc-declaration-names.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-29T22:18:49.884Z'
id: SCEN-objc-records-naming-declarations-wrongly-rejected
type: scenario
---
Given symbol records that name a method of a `.m` file by its first word or without its sign, a property's getter apart from it and a class by its position, when they are staged with the file for the installed Kibi's staged check, then the commit is rejected, each record is refused, and the refusals list the locators the file declares, among them `Gadget.move:by:`, `Gadget.+shared`, `Gadget.on` and `Gadget`.