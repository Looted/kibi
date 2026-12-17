---
"kibi-claude": patch
"kibi-zcode": patch
---

<!-- release: fix -->

**The Claude marketplace now installs in the Claude desktop app.** Add `Looted/kibi` as a marketplace there to install kibi-claude; ZCode users add `https://raw.githubusercontent.com/Looted/kibi/master/zcode-marketplace.json` as a marketplace to get kibi-zcode. If you added `Looted/kibi` in ZCode before, add this URL once and remove the old entry, which now lists only kibi-claude.

Technical summary: kibi-claude's hook runner, signoff display and MCP launcher moved from `bin/` to `lib/` because claude.ai refuses plugins that ship files in `bin/`, and `hooks/hooks.json`, `.mcp.json`, the build script and the package `files` follow. kibi-zcode moved out of `.claude-plugin/marketplace.json`, which claude.ai skips for lack of a Claude manifest, into `zcode-marketplace.json`, which ZCode adds by URL because it reads a repository's `.claude-plugin/marketplace.json` before any root `marketplace.json`; the ZCode install docs point there.
