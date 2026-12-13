---
title: A requirement that leaves something out of its rule gets a required ask for the person's reason
status: active
expects: success
priority: must
tags:
  - capture
  - supersession
origin:
  kind: agent
  recorded_at: '2026-12-13T09:17:47.655Z'
id: SCEN-rests-on-exception-reason-asked
type: scenario
---
Given a person who said "Label every new bin. Don't touch the existing warehouse bins: there are only two and the night shift clears them by hand", when an agent records "Every new bin gets a label. Existing warehouse bins are left untouched." with kb_record or kb_upsert and a rests_on that holds no word of that, then the result has a required kb_upsert next action that quotes the left-out sentence and asks for the person's reason in their words; a rests_on entry in their words about the existing bins clears it. packages/agent-core/tests/assumption-text.test.ts, packages/cli/tests/operations-mutation/mutation/exception-footing.test.ts, packages/cli/tests/consumer/upsert-assumptions.test.ts and packages/cli/tests/consumer/record-supersede-assumptions.test.ts exercise it.
