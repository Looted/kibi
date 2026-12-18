---
"@getkibi/cli": patch
---

<!-- release: fix -->

**`kibi doctor` compares the Codex and Cursor plugin versions too.** The check, now named Host plugins instead of OpenCode plugin, covered only OpenCode; it now reads the installed Codex and Cursor plugins and names the hosts it cannot version-check (Claude, ZCode, Antigravity, Vibe).
