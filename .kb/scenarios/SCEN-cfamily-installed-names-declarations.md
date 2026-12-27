---
title: Installed Kibi names each C, C++ and C# declaration that has no symbol record
status: active
expects: success
text_ref: documentation/tests/e2e/packed/cfamily-source-analysis.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-26T16:58:21.139Z'
id: SCEN-cfamily-installed-names-declarations
type: scenario
---
Given a project whose changed C, C++ and C# files declare unions, type aliases, out-of-line definitions, specializations, enums and operators without symbol records, and a C file whose two #if branches do not parse together, when the installed staged check runs, then it names each of those declarations once, those of both branches too. Kibi also reports C# delegates, events and indexers, and a declaration it already reported keeps its locator; the unit tests of TEST-cfamily-declaration-symbols cover those two points.