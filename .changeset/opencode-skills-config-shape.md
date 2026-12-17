---
"@getkibi/opencode": patch
---

<!-- release: fix -->

**Kibi's skills are registered in the shape OpenCode reads.** With no `skills` setting, the plugin wrote a list that OpenCode's configuration does not have (`skills` is `{ paths, urls }`), so the bundled skills did not appear in the skill list. It now writes `skills.paths`, and on OpenCode v2 it registers the skills folder through the `skill` domain, which v2 reads instead of the config hook.

Technical summary: `registerKibiSkills` writes the object form only and leaves a list or other shape alone; `createV2Setup` calls `skill.transform` with a `{ type: "directory", path }` source (`skillDirectorySource`). Not run against a real OpenCode; the shapes are those of `@opencode-ai/sdk` and `@opencode-ai/plugin` 1.19.6.
