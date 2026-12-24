---
title: At stop, the shared hook engine must remind the agent once about each source file edited through an edit tool or an in-place shell command that no later successful impact check covered.
status: active
fact_kind: property_value
subject_key: kibi.agent_core.stop_reminder
property_key: unchecked_edited_files_not_reminded_exactly_once
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-C4BF0364E435CD11
claim_text: At stop, the shared hook engine must remind the agent once about each source file edited through an edit tool or an in-place shell command that no later successful impact check covered.
text_ref: REQ-stop-shared-hook-engine-remind-agent
origin:
  kind: agent
  recorded_at: '2026-12-23T22:49:24.658Z'
id: FACT-stop-reminder-edits-not-reminded-once
type: fact
---
Counts source files edited through an edit tool or in place in the shell, with no later successful impact check, that the Stop reminder leaves out or names again without a new edit; zero means each is named once.