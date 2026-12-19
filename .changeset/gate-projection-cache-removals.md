---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: performance -->

**The commit gate's projection cache now survives a change that removes more than one entity.** Projecting such a change takes about a third of the time: median 297 ms instead of 908 ms with 2 of 700 requirements removed (projection-cache test fixture, 7 runs each). A changed-files check after two or more knowledge entities were deleted discarded the cached projection and rebuilt the whole scratch store, because the removal goals of one batch shared their Prolog variables and every removal after the first failed.

Technical summary: `buildEntityRemovalGoal` wraps each removal in `\+ \+ (...)`, so the variables one removal binds are free again for the next goal of the same query. A delta that removed several entities was reported as an `unusable` miss; it is now applied as a `delta`.
