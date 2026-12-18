---
title: Sync, check, the commit gate, query and search at awkward file names, paths, locales and file states
status: pending
verification_scope: end_to_end
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-12-18T12:58:43.332Z'
id: TEST-awkward-dimensions-consumer
type: test
---
Runs the same flows through the built CLI with document file names that differ from their ids, a path spelled in every form, a non-ASCII source file under every locale, and an untracked, quarantined or directory-replaced file; the verdicts equal the conventional ones. Test: packages/cli/tests/consumer/awkward-dimensions.test.ts.