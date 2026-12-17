---
"kibi-claude": patch
"kibi-zcode": patch
---

<!-- release: fix -->

**The Claude marketplace now installs in the Claude desktop app.** Add `Looted/kibi` as a marketplace there to install kibi-claude; ZCode users add the same repository and get kibi-zcode from a ZCode-only `marketplace.json` at the repository root.

Technical summary: kibi-claude's hook runner, signoff display and MCP launcher moved from `bin/` to `lib/` because claude.ai refuses plugins that ship files in `bin/`, and `hooks/hooks.json`, `.mcp.json`, the build script and the package `files` follow. kibi-zcode moved out of `.claude-plugin/marketplace.json`, which claude.ai skips for lack of a Claude manifest, into the root `marketplace.json`, and the ZCode install docs point there.
