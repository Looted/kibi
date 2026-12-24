---
title: Stop names each unchecked edited source file once
status: active
priority: must
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-23T22:49:28.308Z'
id: SCEN-shared-stop-reminder
type: scenario
---
The agent edits source files with an edit tool and with shell commands and runs no impact check for some of them; the next stop names those files and later stops stay quiet.