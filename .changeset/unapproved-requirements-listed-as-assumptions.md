---
"@getkibi/agent-core": minor
"@getkibi/cli": minor
---

<!-- release: behaviour -->

**An unapproved requirement is decided before the pull request.** A must requirement an agent wrote that code implements and nobody approved for 14 days no longer waits unseen until CI: when the branch's change adds it or moves its status, priority, firmness, required evidence or origin, it is listed with the open assumptions, so no pull request is opened, nothing is pushed to the default branch and `kibi check` reports it until the requirement records `origin.approved_by`. <!-- test: packages/agent-core/tests/unapproved-requirements.test.ts::is listed with the question, recommendation and rollback -->

### Technical summary

- `openAssumptions` adds a derived item of kind `unapproved_requirement` for each such requirement. Nothing is written for it. <!-- test: packages/agent-core/tests/unapproved-requirements.test.ts::closes when the approval is recorded -->
- The branch's change is read against the pull request's base in CI (`GITHUB_BASE_REF`), else the default branch. A checkout without that history, such as a shallow clone, lists only uncommitted changes. <!-- test: packages/agent-core/tests/unapproved-requirements.test.ts::prefers the pull request's base, then the remote's default -->
