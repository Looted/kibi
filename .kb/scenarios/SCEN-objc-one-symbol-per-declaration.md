---
title: What an Objective-C file declares twice is one symbol
status: active
expects: success
text_ref: packages/plugin-treesitter/tests/objc.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-29T15:10:27.995Z'
id: SCEN-objc-one-symbol-per-declaration
type: scenario
---
Given an Objective-C file, when it declares a class with its `@interface`, a class extension and its `@implementation`, a category, a protocol, a method with several keywords, and a property with a getter written for it (also a getter with a name of its own, in a class extension or a category, or of a class property), then the class is listed once, the category as `Class(Category)`, the protocol as `protocol.Name`, the method by its whole selector and each property and its getter once.