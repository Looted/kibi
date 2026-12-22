---
"@getkibi/cli": patch
---

<!-- release: internal -->

**Diff-scoped PR mutation selector and coverage-test prohibition lint.** Added a CI ratchet forbidding newly added `*.coverage.test.*` files and a diff-scoped mutation target selector covering TypeScript and Prolog production sources on pull requests.

### Technical summary

- Added `scripts/check-no-new-coverage-tests.ts` rejecting newly added `*.coverage.test.*` files while permitting behavioral and obligation-driven tests. <!-- test: scripts/tests/slice18-ci-hardening.test.ts::forbids newly added *.coverage.test.* files while allowing behavioral tests -->
- Added `scripts/run-diff-mutation.ts` and `.github/workflows/mutation-pr.yml` selecting changed TypeScript and Prolog production targets (including `antigravity`, `vibe`, `plugin-treesitter`, and `core`) for diff-scoped PR mutation checks. <!-- test: scripts/tests/slice18-ci-hardening.test.ts::selects diff-scoped TypeScript and Prolog production targets across all packages -->
