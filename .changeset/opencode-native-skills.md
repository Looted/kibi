---
"@getkibi/opencode": minor
---

<!-- release: new -->

**Kibi's skills show up in OpenCode's skill list.** The OpenCode plugin now registers `kibi-usage`, `kibi-decisions`, `kibi-bootstrap` and the other bundled skills as native OpenCode skills, so an agent finds them without calling `kb_skills`. Update the plugin; nothing else to configure. OpenCode v1 gets them through its `skills.paths` setting and OpenCode v2 through its `skill` domain.

Technical summary: the plugin's `config` hook (now always registered; the `/kibi-bootstrap` command is still added only where the host supports it) adds the package's `skills` folder to `skills.paths` (the only shape OpenCode's configuration has; a `skills` setting of another shape is left alone), keeping the paths and URLs the user listed. On OpenCode v2, which has no config hook, `createV2Setup` registers the folder with `skill.transform` as a `{ type: "directory", path }` source. The folder is a generated mirror (`sync-agent-skills.ts --target opencode`, frontmatter `name` set to the skill id as OpenCode requires), shipped in the package and drift-checked in CI (`check:skills`).
