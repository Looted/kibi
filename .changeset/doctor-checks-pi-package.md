---
"@getkibi/cli": patch
---

<!-- release: fix -->

**`kibi doctor` compares the Pi package version too.** The Host plugins check reads the `@getkibi/pi` install in Pi's agent directory and in the project's `.pi`, and names the command that brings an outdated one to the release. <!-- test: packages/cli/tests/plugins/host-plugin-install.test.ts::finds the Pi package in the agent directory and the project -->
