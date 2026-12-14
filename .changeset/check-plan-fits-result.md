---
"@getkibi/cli": patch
---

<!-- release: fix -->

**A check that asks for the full migration plan no longer fails when the plan is huge.** `kb_check` and `kibi check --input -` with `includeMigrationPlan: true` kept the whole plan however large it was, so a project with many findings produced a result over the tool-result ceiling and the finished check was refused with `RESULT_TOO_LARGE`. A plan that would take the result past the ceiling is now listed as its summary (`migrationPlanSummary`, with the action counts and the plan hash), the result says so in `truncation.hint`, and the findings are listed as for any other check. A plan that fits is still returned whole.

Technical summary: `fitScopedCheckToBudget` in `check-format-shared.ts` falls back to the summary when the fitted result with a kept plan is over `RESULT_CEILING_CHARS` less a margin.
