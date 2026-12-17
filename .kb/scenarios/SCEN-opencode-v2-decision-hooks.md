---
title: OpenCode 2.x notes a stated rule at the prompt hook and asks at the idle hook
status: active
origin:
  kind: agent
  recorded_at: '2026-12-17T19:00:00.000Z'
id: SCEN-opencode-v2-decision-hooks
type: scenario
---
Given a Kibi workspace in OpenCode 2.x whose computeTotal implements a firm requirement, when the person's prompt states a rule, the session prompt hook notes it and the next tool result carries the rule note; when the agent first writes computeTotal the write is stopped with the firm-edit notice; when the session goes idle without a recorded rule, the experimental.idle hook sends the capture request once as a synthetic message. A write of a file that did not exist before the call is reported as a new file, and a failed registration is appended to the log file the load notice names.