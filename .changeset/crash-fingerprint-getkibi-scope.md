---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
---

<!-- release: fix -->

**Crash reports keep their fingerprint under the @getkibi scope.** Anonymous crash reports from an installed release name the Kibi file and function where the crash happened again, so the same crash groups into one report across the package rename. Frames under `node_modules/@getkibi/<name>/` now report under the same `kibi-<name>` label as source checkouts and the legacy unscoped `node_modules/kibi-<name>/` shims, on POSIX and Windows paths alike. Before this, every crash from an installed `@getkibi` package was reported without a frame or fingerprint.
