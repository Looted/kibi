---
title: An agent records that the code contradicts a firm requirement, and the person decides which holds
status: active
expects: success
priority: must
tags:
  - firmness
  - hooks
  - check
origin:
  kind: agent
  recorded_at: '2026-12-02T19:52:41.868Z'
id: SCEN-firm-requirement-contradicted
type: scenario
---
Given an agent that reads code which already says something other than a current firm requirement, when it sends kb_review_firm_edit with verdict contradicted, the statement version and a note naming what the code does, then Kibi writes the observation under .kb/code-contradictions/; kb_search leads that requirement's card with the doubt, the hooks of every harness label it as contradicted, keeps is refused for it, and kb_check and kibi check --staged report firm-requirement-contradicted. When the person's words that the record stands come back in a holds verdict (requestQuote), or the requirement is superseded or its statement changes, the doubt closes and the checks pass again. packages/cli/tests/public-mutation/operations/firm-edit-review.mutation.test.ts, packages/cli/tests/consumer/code-contradiction.test.ts, packages/agent-core/tests/code-contradiction.test.ts and packages/cli/tests/public/operations/discovery-search-doubt.test.ts exercise it.