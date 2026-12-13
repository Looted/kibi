---
"@getkibi/opencode": minor
---

<!-- release: new -->

**Kibi's skills show up in OpenCode's skill list.** The OpenCode plugin now registers `kibi-usage`, `kibi-decisions`, `kibi-bootstrap` and the other bundled skills as native OpenCode skills, so an agent finds them without calling `kb_skills`. Update the plugin; nothing else to configure.

Technical summary: the plugin's `config` hook (now always registered; the `/kibi-bootstrap` command is still added only where the host supports it) adds the package's `skills` folder to the `skills` setting, as a list entry or in `paths` of the object form, keeping what the user listed. The folder is a generated mirror (`sync-agent-skills.ts --target opencode`, frontmatter `name` set to the skill id as OpenCode requires), shipped in the package and drift-checked in CI (`check:skills`).
