---
title: A Node host starts the project's own kibi-mcp from the launch plan
status: active
priority: must
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-23T22:49:50.276Z'
id: SCEN-shared-mcp-launch-plan
type: scenario
---
A Node host asks for the plan inside a workspace that installed Kibi and runs it; the project's own `kibi-mcp` script starts under the same Node executable, attached to the workspace root.