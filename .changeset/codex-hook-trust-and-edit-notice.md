---
"@getkibi/codex": patch
"@getkibi/cli": patch
---

<!-- release: fix -->

**After updating the Kibi Codex plugin, trust its hooks again in Codex.** Codex runs a plugin's hooks only once you trust them, and any plugin update turns them back to untrusted: start Codex interactively and choose "Trust all and continue" at the hooks review prompt. `codex exec` skips untrusted hooks without a message, so a session without the Kibi session brief means the hooks are not trusted yet. The README and install guide now say so, and `kibi doctor` warns ("Codex hook trust") when the plugin is enabled in Codex's `config.toml` and none of its hooks is trusted. The firm-requirement notice now says what is true on Codex: the edit is already applied when the notice arrives, so the agent checks it against the rule and reverts it or asks you if it breaks it (it used to say to ask before making the edit). The hook commands use `${PLUGIN_ROOT}`, which Codex itself substitutes, and the usage skill is listed in Codex as `kibi-usage` instead of "Kibi Usage".
