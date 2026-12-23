---
title: For one release, the engine client on Windows must also wait for the PID file that a daemon of the previous release wrote under its old name
status: active
tags:
  - strict-modeling
  - engine
  - windows
claim_key: CLAIM-34464B9B24E2924F
claim_text: For one release, the engine client on Windows must also wait for the PID file that a daemon of the previous release wrote under its old name
text_ref: .kb/requirements/REQ-one-release-engine-client-windows-also.md
fact_kind: property_value
subject_key: kibi.engine.stop
property_key: previous_release_windows_pid_file_waited_for
operator: eq
value_type: bool
value_bool: true
canonical_key: kibi.engine.stop:previous_release_windows_pid_file_waited_for:eq:true
origin:
  kind: agent
  recorded_at: '2026-12-22T21:40:52.429Z'
id: FACT-engine-legacy-windows-pid-file-wait
type: fact
---
