---
"@getkibi/cli": minor
"@getkibi/mcp": minor
"@getkibi/runtime": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
"@getkibi/opencode": patch
---

<!-- release: new -->

**Judge a pull request's commits where the pre-commit hook cannot be skipped.** `kibi check --changed --base origin/develop` (and `kb_check` with `changed: true` and `base`) runs the commit gate over every commit since the merge-base, as one commit, and exits 1 on exactly what `kibi check --staged` would refuse for that diff. <!-- test: packages/cli/tests/consumer/changed-check-base.test.ts::judges a one-commit range exactly as kibi check --staged judges the same diff, and writes nothing -->

Technical summary: the range's final tree is checked out into a scratch repository whose `HEAD` is the merge-base and whose objects are the real repository's (through `alternates`), and `kibi check --staged` runs there, so the verdict is the commit gate's own, including its rule that debt a commit does not touch stays non-blocking. The real index, `HEAD` and working tree are never written. A ref that names no commit, histories with no common commit (a shallow clone) and `--base` with paths are refused as `VALIDATION_FAILED`, which is not retryable. <!-- test: packages/cli/tests/consumer/changed-check-base.test.ts::refuses a base that names no commit, with its code and not as a failed run --> <!-- test: packages/cli/tests/consumer/changed-check-base.test.ts::refuses histories that share no commit, as a shallow clone has, with its code and not as a failed run --> <!-- test: packages/cli/tests/consumer/changed-check-base.test.ts::refuses --base with paths, with its code and not as a failed run --> CI runs it on every pull request into `develop` as `ci-change-gate`, which `ci-required` needs.
