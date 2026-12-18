---
"@getkibi/opencode": patch
---

<!-- release: internal -->

**The OpenCode plugin's config writes are type-checked against the OpenCode SDK.** The skills and bootstrap settings the plugin writes use the SDK's `Config` types, so a shape the host would not accept fails the build.
