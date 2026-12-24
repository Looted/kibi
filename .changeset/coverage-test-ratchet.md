---
"@getkibi/cli": patch
---

<!-- release: internal -->

**Check for new coverage-only test files.** The repository's pre-commit hook and pull request CI fail when a file is added or renamed to `*.coverage.test.*` or `*-coverage.test.*`. Files under `coverage-isolates/` are exempt.
