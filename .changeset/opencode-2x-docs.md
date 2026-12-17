---
"@getkibi/opencode": patch
---

<!-- release: fix -->

**The OpenCode install guide and plugin README now describe OpenCode 1.x and 2.x accurately.** They said the firm-edit stop and the decision hooks were off on OpenCode 2, and that the plugin registers only skills there; both were out of date. They now say what 2.x supports, that the config key is `plugin` on 1.x and `plugins` on 2.x, and that the "load the project's installed version" re-export file loads nothing in a 2.x git worktree session, where an absolute directory entry in `plugins` works instead.

Technical summary: `docs/install.md`, `packages/opencode/README.md`, the root README, `docs-site/content` and `docs/cli-reference.md` updated; no code change.
