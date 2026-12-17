---
title: A firm requirement comes with the other requirements on its code path
status: active
expects: success
priority: should
tags:
  - firmness
  - search
  - hooks
origin:
  kind: agent
  recorded_at: '2026-12-10T16:27:56.488Z'
id: SCEN-firm-requirement-other-rules-on-code-path
type: scenario
---
Given a firm requirement about refund amounts implemented by a symbol in refunds.ts, and two other current requirements, an audit rule and a fee rule, implemented by other symbols of the same file (a third is implemented by a function the refund code calls), when an agent looks the firm requirement up with kb_query, takes it as the first kb_search result or records a firm-edit review of it, then the result also lists the other requirements, each with its statement, its reason and how the code path reaches it, and its next actions ask the person one question that names every one the change touches. At most five are listed, ranked as the read hooks rank their rows, and the listing stays within its character budget. packages/cli/tests/public/operations/other-rules-results.test.ts and packages/agent-core/tests/other-rules.test.ts exercise it.
