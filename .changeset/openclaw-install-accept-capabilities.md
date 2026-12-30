---
"@getkibi/openclaw": patch
---

<!-- release: fix -->

**OpenClaw install command accepts the plugin's capabilities.** The install instructions now run `openclaw plugins install --accept-capabilities npm:@getkibi/openclaw`, which OpenClaw 2026.12.24 requires, and say that the warning about the plugin id `kibi-openclaw` differing from the npm name is expected.

Technical summary: README, docs/install.md and the package README add `--accept-capabilities` to the install command.
