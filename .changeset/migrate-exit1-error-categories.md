---
"@getkibi/cli": patch
---

<!-- release: fix -->

**Telemetry error categories for `kibi migrate` early exit-1 paths.** The four early `exitCode: 1` paths in `migrateCommand` (unresolved branch, missing `.kb/` lifecycle state, storage migration blockers, and newer KB schema) now record `migrate:*` error categories via `noteCliErrorCategory`, so usage telemetry classifies them as `rejected` instead of uncategorized errors.
