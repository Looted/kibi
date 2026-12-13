---
"@getkibi/cli": patch
"@getkibi/runtime": patch
"@getkibi/mcp": patch
---

<!-- release: performance -->

**The commit gate and `kb_check` with `changed: true` run their SWI-Prolog checks side by side, so a check after a knowledge write takes about 2.3 s instead of 3.0 s.** On an onboarded 180-requirement KB (three edited sources, a requirement written just before, knowledge committed) the staged check took 3.0 s before and 2.3 s now (median of 3); the findings, messages and exit codes are byte-identical.

The gate used to start the consistency check, the evidence-floor check and the symbol-rule check one after another, each in its own SWI-Prolog process that costs about a second to start. It now starts them together and reads each result where it used to run, so findings keep their order and an early exit (a blocking finding, a drifted inventory, an error) still stops at the same point. Whatever was started and not used is awaited and removed before the command returns, so no process or scratch store outlives it. A gate that is refused before it needs the symbol rules starts one scratch store it does not use, which costs a little CPU on that path.

Technical summary: `createEarlyWork` (`traceability/early-work.ts`) starts a piece of work and returns a taker; `settle()` awaits everything started and discards the untaken results, and runs in a `finally` of the staged gate in `checkCommand`. `projectedTempKb` (`traceability/temp-kb.ts`) creates and projects a scratch store and removes it again if the projection fails.
