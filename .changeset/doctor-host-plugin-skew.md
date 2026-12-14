---
"@getkibi/cli": patch
---

<!-- release: new -->

**`kibi doctor` warns when the OpenCode plugin is not the version of the installed Kibi release.** OpenCode installs its plugin into its own cache, so a pinned `@getkibi/opencode@<version>` entry or a stale cache stayed invisible to the release check, and an old plugin kept running next to a newer CLI. A new "Host plugins" check reads the plugin array of the OpenCode config files and OpenCode's plugin directories and, when a version differs from the one the release lists, names it and the step that fixes it: the entry to change, the command to run, or the CLI packages to update when the plugin is the newer one.
