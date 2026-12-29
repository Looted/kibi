---
title: A class with an annotation macro is judged by the record that has its name
status: active
expects: success
text_ref: packages/cli/tests/commands/check-staged-cfamily-class-heads.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-27T19:16:08.532Z'
id: SCEN-cfamily-staged-names-annotated-class
type: scenario
---
Given a C++ class with an export macro before its name and a record titled with the class name, when a commit edits the class and the staged check runs, then the edit is judged by that record and the macro is not taken for a symbol.