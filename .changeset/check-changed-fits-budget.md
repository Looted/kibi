---
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**kibi check fits its result on large knowledge bases and working trees.** A `kb_check` with `changed: true` (and a check scoped to many source files) on a project with many findings no longer finishes the whole check and then refuses its result with `RESULT_TOO_LARGE`. It returns a result within the size budget, with the blocking findings first, the count of what was left out, a `RESULT_TRUNCATED` notice and a next action that pages on. The commit gate that `changed: true` starts no longer records a second telemetry event of its own, so one run records one outcome.

The changed check returned the commit gate's findings whole (the gate lists every finding, and each quality diagnostic can name every changed file), and the shared fitter has no cut for a `fitted` operation, so only the ceiling applied. `kb_check` now cuts that result itself: `violations` are listed from `offset` (the same paging as a rule selection) and the rest are counted by rule in `truncation.omittedByRule`, then `qualityDiagnostics`, `ownerFindings`, `diagnostics` and `staged.files` are listed blocking entries first, each cut list reports `returned` and `total` in `truncation.lists`, a single blocking entry larger than its share is cut to it, and `staged.diagnostics` (a repeat of `diagnostics`) is left out of a cut result. A check with `sourceFiles` keeps its impact lists (`impactDiagnostics`, `linkedEntities`, `extractedSymbols`, `nextActions`, `sourceFiles`) to two fifths of the budget, blocking impact diagnostics first, so many changed files cannot push it over the ceiling or crowd out the blocking findings. The gate child process now runs with `KIBI_TELEMETRY=0`, because the process that started it records the operation.
