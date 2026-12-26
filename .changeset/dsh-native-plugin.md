---
"@getkibi/dsh": minor
"@getkibi/cli": patch
---

<!-- release: new -->

**Kibi works inside DeepSeek Harness.** The new `@getkibi/dsh` plugin (`dsh plugin --profile <name> add @getkibi/dsh`) gives an agent in a Kibi repository the session brief, the project's Kibi MCP server, the bundled skills, requirement context around reads, searches, edits and shell commands, and one reminder before a turn ends. It supports dsh `>=0.3.0-rc.4 <0.5.0`; dsh itself is a developer preview.

### Technical summary

- The plugin's notes are advice; the commit gate is what blocks.
- Outside a repository with a Kibi knowledge base it mounts nothing and says nothing. <!-- test: packages/dsh/tests/plugin.test.ts::stays silent outside a Kibi workspace and for calls with no agent -->
- `kibi doctor` compares the `@getkibi/dsh` version installed in each dsh profile (under `DSH_HOME`, or `~/.dsh`) with the release, and names the command that updates it. <!-- test: packages/cli/tests/plugins/host-plugin-install.test.ts::finds @getkibi/dsh in each profile, under DSH_HOME or ~/.dsh, and names the step -->
