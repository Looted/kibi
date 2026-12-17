---
"@getkibi/cli": patch
---

<!-- release: fix -->

**`kibi doctor` says its plugin version check covers OpenCode only.** The check read "Host plugins" and printed a pass when no OpenCode install was found, which read as a pass for every host although only the OpenCode plugin is compared with the release. It is now called "OpenCode plugin", and each result says the plugins of the other hosts are not version-checked.

Technical summary: `checkHostPlugins` in `cli/src/commands/doctor.ts` renames the check and its messages; the other hosts keep their plugins in host-managed caches that `findHostPluginInstalls` does not read.
