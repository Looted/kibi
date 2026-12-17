---
"@getkibi/opencode": patch
---

<!-- release: fix -->

**On OpenCode 2.x the plugin now notes a stated rule and sends the idle reminders.** A prompt that states a rule ("totals must not be rounded") gets the same `kb_record` capture note after the first source edit as on OpenCode 1, and a session that changed source and recorded nothing is asked once to record the decision or run `kibi signoff` when it goes idle. Before this, OpenCode 2 sessions had neither, and nothing said so.

Technical summary: `registerSessionDecisionBridge` registers `session.hook("prompt")` (the admitted prompt's text goes to the v1 `chat.message` hook as a text part) and `session.hook("experimental.idle")` (a `session.idle` event goes to the v1 `event` hook, skipped while the idle payload lists background work, because OpenCode runs the hook again when that work ends). `legacyInputFromV2Context` supplies `sendPrompt`, which sends the reminder through `session.synthetic` (so it is not read back as a stated rule), else `session.prompt`. A session hook the host refuses is now named by `missingV2Domains` in the one notice Kibi prints at load, instead of only a missing `session` domain. The OpenCode 1.19 preview keeps its behaviour: no session domain, v1 hooks carry the decisions.
