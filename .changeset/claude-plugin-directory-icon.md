---
"kibi-claude": patch
---

<!-- release: fix -->

**The Claude plugin listing icon sits where the directory looks for it.** The kibi-claude plugin ships its square PNG at `.claude-plugin/icon.png`, and `plugin.json` points `icon` at that file.

Technical summary: Anthropic's plugin directory validator looks for `.claude-plugin/icon.png`. The previous `assets/logo.png` stays in the package so existing references keep working.
