---
title: 'Pending changesets keep their claims: changeset claims link tests'
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-18T14:38:02.220Z'
id: SCEN-changeset-claims-link-tests
type: scenario
---
Given a pending changeset whose sentence claims the same output, a refusal with a CODE, behaviour on every host or an input it no longer needs, and an inline `<!-- test: path::test title -->` after it naming a test that asserts the claim through the CLI, MCP or a hook, when the pre-commit hook, `bun run release:check` or CI runs the check, it passes; for a refusal the test names the CODE, for a universal claim the test loops over the registry of hosts, operations or packages, and for an equivalence it compares with something older.

scripts/tests/changeset-claims.test.ts exercises each claim form, each link failure and the registry check; scripts/tests/check-changeset-claims.test.ts runs the pre-commit entry on a staged index; scripts/tests/kibi-release.test.ts shows `release:check` failing on an unlinked claim.
