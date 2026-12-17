---
"@getkibi/opencode": patch
---

<!-- release: fix -->

**`npm install @getkibi/opencode` no longer warns about the Node version.** The TUI toolkit `@opentui/core` (which needs Node 26.4 or newer) was a hard dependency, so every install on Node 22 to 26.3, the versions this plugin supports, printed an `EBADENGINE` warning. It is now an optional dependency: npm skips it where it cannot run, and OpenCode (Bun) installs it as before. Only the signoff card in OpenCode's terminal UI uses it; the plugin itself never loads it.

Technical summary: `@opentui/core` moves to `optionalDependencies` and `@opentui/solid` (which depends on `@opentui/core`, and is only used for JSX types in the build) to `devDependencies`; the server entry imports neither.
