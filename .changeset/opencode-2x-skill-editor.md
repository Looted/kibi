---
"@getkibi/opencode": patch
---

<!-- release: fix -->

**The OpenCode plugin loads on OpenCode 2.x again.** In 2026.12.2 the plugin crashed while OpenCode 2.4 and later loaded it ("draft.source is not a function") and OpenCode disabled it, so those users had no Kibi hooks at all. The plugin now loads, the firm-requirement edit hold and the requirement rows after reads work, and Kibi's skills are added through OpenCode 2's skill editor, once each. OpenCode 2 publishes its plugin API as `@opencode/plugin` (not `@opencode-ai/plugin`), and its skill editor takes skills one by one instead of a directory source.

Technical summary: `registerSkills` feature-detects the editor: `source` (the `@opencode-ai/plugin` 1.19 preview) adds the skills directory, `add` (`@opencode/plugin` 2.x `SkillEditor`) adds each bundled skill (`bundledSkills` in `kibi-skills.ts`, id and name from the front matter, absolute `SKILL.md` path, body as content) unless `list`/`get` already has it, and an editor with neither is left alone. Every transform callback Kibi registers (skill, agent, command) now goes through `guardTransform`, which logs a throw or rejection with its domain and swallows it, because `createV2Setup`'s `attempt` cannot catch an error raised later inside OpenCode and one bad domain disabled the whole plugin.
