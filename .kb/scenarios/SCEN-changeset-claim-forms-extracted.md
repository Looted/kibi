---
title: A claim sentence is extracted
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-18T14:56:29.806Z'
id: SCEN-changeset-claim-forms-extracted
type: scenario
---
Given a pending changeset sentence such as "the same output as before", "refuses with `CODE`", "on every host" or "no longer needs `X`", when the check runs, it extracts one claim of that form and asks for its test; a sentence with a condition or a different noun ("the same edit", "every requirement") is no claim.

scripts/tests/changeset-claims.test.ts `claim forms` and `sentences and links` cover each pattern and the sentence and link splitting.
