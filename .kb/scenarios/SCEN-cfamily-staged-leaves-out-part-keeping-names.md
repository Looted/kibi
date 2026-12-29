---
title: A part is left out where every declaration outside it keeps its locator
status: active
expects: success
text_ref: packages/cli/tests/commands/check-staged-cfamily-macros.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-27T20:41:01.458Z'
id: SCEN-cfamily-staged-leaves-out-part-keeping-names
type: scenario
---
Given a C++ file with a part that only its macros keep from parsing and whose leaving out keeps every declaration outside it, when a commit changes other lines and the staged check runs, then the change is judged as in any file.