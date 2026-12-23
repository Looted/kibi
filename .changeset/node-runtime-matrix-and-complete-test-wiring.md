---
"@getkibi/core": patch
---

<!-- release: internal -->

**Complete Prolog suite coverage, zero-orphan test enforcement, and a Node.js 22/24 runtime matrix.** Pull-request CI now runs every Prolog `.plt` file in one pass, fails when a test file is run by no pull-request job or proof step, and exercises the packed CLI, `kibi-engine` daemon, `kibi-mcp` stdio server and `@getkibi/runtime` ESM entrypoint under Node.js 22 and 24 on Linux and Windows.

- `scripts/run-prolog-coverage.pl` adds recursive `--test-dir` discovery and single-pass `.cov` annotation indexing, so `test:coverage:prolog` runs all of `packages/core/tests` without the retry loop in `.github/workflows/ci.yml`. An error printed while a suite loads now fails the run and names the suite; warnings do not. <!-- test: packages/core/tests/prolog-coverage-runner.test.ts::a warning while loading a suite does not fail the run -->
- `scripts/ci-test-ownership.ts` reads ownership from the commands CI runs (workflow `run:` scripts triggered by `pull_request`, and the proofs `kibi prove --all` selects), so a path that is only mentioned does not count. A job or step whose `if:` cannot be decided to hold on a pull request owns nothing. <!-- test: scripts/tests/no-orphan-tests.test.ts::a job or step whose `if:` never holds on a pull request owns nothing --> The bundled SWI-Prolog e2e suite stays release-only and is listed as such.
- `scripts/node-runtime-contract-smoke.mjs` feeds hook payloads to the Codex and Cursor runners from the packed tarballs and to the `kibi-claude`, `kibi-zcode`, `kibi-antigravity` and `kibi-vibe` runners committed in the checkout; OpenCode is covered by an ESM import. The script's argument, payload and output checks are in `scripts/node-runtime-contract.mjs`. The Windows legs use the Chocolatey SWI-Prolog, installed with retries.
