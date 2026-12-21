---
"@getkibi/core": patch
---

<!-- release: internal -->

**Complete Prolog suite coverage, zero-orphan test enforcement, and Node.js 22/24 cross-platform runtime matrix.** Pull-request CI now executes the full set of Prolog `.plt` test files in a single deterministic pass, enforces automatic CI ownership across unit, end-to-end, and Prolog test files, and exercises the packed CLI, persistent `kibi-engine` daemon, `kibi-mcp` stdio server, `@getkibi/runtime` ESM entrypoints, and host hook bundles under Node.js 22 LTS and Node.js 24 on Linux and Windows.

- `scripts/run-prolog-coverage.pl` adds recursive `--test-dir` discovery and single-pass `.cov` annotation indexing so `test:coverage:prolog` runs the complete `packages/core/tests` `.plt` directory directly without retry loops in `.github/workflows/ci.yml` (maintainer approval: `/grill-me` Answer 10, _"Wire all 26 Prolog `.plt` suites without retries + zero-orphan-test CI check + Node 22/24 & Windows CI matrix legs"_).
- `test/root.test.ts`, `scripts/run-unit-coverage.ts`, `documentation/tests/e2e/tsconfig.local.json`, and `.github/workflows/ci.yml` wire previously unscheduled unit, subprocess, and packed end-to-end suites, guarded by `scripts/tests/no-orphan-tests.test.ts`.
- `scripts/node-runtime-contract-smoke.mjs` and the `ci-node-runtime-matrix` workflow job run packed CLI, persistent `kibi-engine` daemon, `kibi-mcp` stdio, `@getkibi/runtime` ESM, and host hook bundle checks under Node.js 22 and Node.js 24 on `ubuntu-latest` and `windows-2025`.
