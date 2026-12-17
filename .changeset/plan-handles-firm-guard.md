---
"@getkibi/cli": minor
"@getkibi/runtime": minor
---

<!-- release: new -->

**An approved plan is applied by its hash, and a firm requirement's statement is not rewritten without the person.** `kb_compile_intent` and the grounding plan `kb_suggest_predicates` returns now keep each plan they compile under `.kb/recovery/compile-plans/` (derived data, never committed) for seven days, and `kb_apply_plan` accepts `{ approvedPlanHash }` alone: it loads the kept plan with that hash and applies it through the same checks as before, including the live snapshot checks. A ready compile result carries `nextActions[0]` as exactly that short call. A plan body passed with the hash still has to match it, and an unknown or expired hash fails with a message that names the fix (compile again). Before, the whole plan had to be copied back into `kb_apply_plan`, and a plan that was retyped or trimmed failed its hash.

A `kb_compile_intent` update that would change the statement of a current firm requirement (one the person set, authored `firmness: firm` or read as firm from its origin) now returns status `needs_review`, never `ready`. `contradictionAnalysis` is `unresolved` with the reason `firm_requirement_change` naming the requirement, and the diagnostics ask the agent to show the person the current and the new statement and to supersede only with their agreement. `kb_apply_plan` refuses a `needs_review` plan. Before, such an update came back ready with `no_conflict` and rewrote the firm rule.

Technical summary: `plan-store.ts` writes and reads the kept plans; `executeApplyPlan` and `preflightApplyPlan` resolve a hash-only call to the stored plan before dispatch, and `compilePlanHash` leaves `nextActions` and `capabilityPlugins` out of the hashed body. `executeCompileIntent` reads the firm requirement's statement as the firm-edit gate does and compares it with the intent.
