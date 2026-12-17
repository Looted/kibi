---
"@getkibi/cli": minor
"@getkibi/mcp": minor
---

<!-- release: new -->

**Judge a pull request's commits where the pre-commit hook cannot be skipped.** `kibi check --changed --base origin/develop` (and `kb_check` with `changed: true` and `base`) runs the commit gate over every commit since the merge-base, as one commit, and exits 1 on what the hook would refuse. Declarations that already had no owner at the merge-base are listed as inherited and do not fail the check.

Technical summary: the range's final tree is checked out into a scratch repository whose `HEAD` is the merge-base and whose objects are the real repository's (through `alternates`), and `kibi check --staged` runs there with the unowned-symbol debt of the merge-base inherited: a declaration the base version already declared without a requirement owner is not judged, even when the range edits it, while a new declaration, a declaration a requirement owned at the base, an unreviewed firm edit and every other refusal still fail. The real index, `HEAD` and working tree are never written. A ref that names no commit, histories with no common commit (a shallow clone) and `--base` with paths are refused as `VALIDATION_FAILED`, which is not retryable. CI runs it on every pull request into `develop` as `ci-change-gate`, which `ci-required` needs.
