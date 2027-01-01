---
title: A refused sibling verdict call is retried with every review it carried
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-30T13:37:56.312Z'
id: SCEN-retry-input-sibling-refusal
type: scenario
---
Given a kb_review_firm_edit dry run with three sibling verdicts that are each refused for a different reason, when it is sent, then its retry input holds all three reviews and dryRun as sent, with a placeholder for the requirement, the test and the note that the respective review lacks, and the retry is marked not ready.
