---
"@getkibi/opencode": patch
---

<!-- release: fix -->

**The OpenCode v2 entry no longer fails when OpenCode starts it.** OpenCode 1.19 calls both plugin entries in one process. The v2 `setup` expected a `location`, `session` and `tool` domain that OpenCode's published v2 plugin API (`@opencode-ai/plugin` 1.19.6) does not have, so it threw before registering anything, and the skills never appeared on v2. It now runs on the domains that exist (`agent`, `skill`, `command`): the skills folder is registered, and where the v1 entry is not loaded in the process, Kibi's prompt guidance is added to each visible agent's system text. v2 has no tool before/after, prompt or idle hook, so the firm-requirement edit hold, requirement rows after reads and the rule-capture reminders work on OpenCode v1 only; when v2 is the only entry loaded, Kibi says so once in the log. The `/kibi-bootstrap` command is not added on v2, whose command registry cannot add commands.

Technical summary: `legacyInputFromV2Context` falls back to the working directory; `registerAgentGuidance` runs the legacy system-transform hook on each visible agent through `agent.transform`; `registerCommands` skips a draft with no `add`; `load-state.ts` records that the v1 entry ran, so the v2 setup adds only skills when it did. Checked by loading the packed plugin in OpenCode 1.19.6: `opencode run` fires the v1 hooks (`config`, `chat.message`, `experimental.chat.system.transform`, `chat.params`, `event`) and also calls `setup` with the domains `options, agent, aisdk, catalog, command, integration, plugin, reference, skill`.
