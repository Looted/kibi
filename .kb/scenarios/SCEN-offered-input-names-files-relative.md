---
title: An offered call names workspace files relative to the workspace
status: active
priority: must
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-29T18:59:32.547Z'
id: SCEN-offered-input-names-files-relative
type: scenario
---
Given a caller who names a file of the workspace by its absolute path,

When Kibi offers a call back, as the next action of a plan, a retry of a refused write or a follow-up,

Then the offered input names that file by its workspace-relative path, so another checkout of the repository does not refuse it for the path. A path outside the workspace is offered as it was sent and stays refused.
