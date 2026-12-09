---
"@getkibi/cli": patch
---

<!-- release: internal -->

**Smaller llms-full.txt, one opening line.** `llms-full.txt` on getkibi.dev now holds only the guide pages (about 230 KB instead of about 900 KB), so AI fetchers that cut off large files read it in full; the reference pages moved to the new `llms-reference.txt`. Kibi's opening line is now "Say what the software should do. Your agent won't forget why." on the landing page, llms.txt, the README and the brand guide.

Technical summary: `renderLlmsFullTxt` renders the `guide` section and the new `renderLlmsReferenceTxt` renders the `reference` section from one shared renderer; `docs-site/build.ts` writes both files, `llms.txt` points at both, and `README.md` links both. Neither file is listed in `sitemap.xml`, which lists `llms.txt` only. `SITE_TAGLINE` is the landing hero's wording and the hero heading is rendered from it.
