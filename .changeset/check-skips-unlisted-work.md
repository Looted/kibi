---
"@getkibi/cli": patch
"@getkibi/runtime": patch
"@getkibi/mcp": patch
---

<!-- release: performance -->

**`kb_check` answers a repeated call 20 to 25% faster.** On an onboarded 180-requirement KB (a 2,500-file TypeScript repository, project level `remember`, MCP over stdio) an unscoped `kb_check` after the first one took 1.20 s before and 0.89 s now (median of 3), and a `sourceFiles` check 1.04 s before and 0.83 s now; the first call of a session, which parses the repository's sources, went from 2.73 s to 2.27 s. The findings, quality diagnostics and plan are byte-identical.

Three pieces of work are no longer repeated. The check read and hashed every file of the working tree twice per call (once for the proof snapshot, once for the status plan); it now reads them once. At the `remember` level the check computed the coverage-depth review of every requirement, queried the proof receipts for it and then dropped the findings; it now leaves them out (a check with `maxDiagnostics` still computes them, because the cap counts them, and at the `test` level they are listed as before). The subject-duplicate rule compared every pair of subjects by tokenizing both again; each subject is now tokenized once, which saves about 95 ms per call on that KB.

Technical summary: `withCallScopedSnapshot` (new, `operations/call-scoped-snapshot.ts`) memoizes `context.git.workspaceSnapshot` per workspace root for one `executeCheck` and forgets a failed read; `collectFullKbQualityDiagnostics` takes `omitCoverageDepth`, which `executeCheck` sets at the `remember` level and which is ignored when `maxDiagnostics` is set; `subjectDuplicatePairs` derives a profile (key words, segments, compared words) per subject and `subjectSimilarity` answers through the same profile function. `kb_check` with `changed: true` is unchanged.
