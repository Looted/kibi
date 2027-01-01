---
"@getkibi/plugin-onboarding": patch
---

<!-- release: fix -->

**The onboarding plugin checks its model files when it loads them.** Their SHA-256 digests are compared with `integrity.json`, as at installation.
