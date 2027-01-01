---
title: A run's CLI, MCP and hook rows share one file in the diagnostic folder
status: active
origin:
  kind: agent
  recorded_at: '2027-01-01T10:21:35.169Z'
id: SCEN-diagnostic-run-logs
type: scenario
---
Given diagnostic mode on and KIBI_DIAGNOSTIC_DIR set, when the CLI, the MCP server and a host hook of one checkout write rows, then all are in one file of that folder and .kb/usage.log is not written. Given no folder, rows are in .kb/usage.log.
