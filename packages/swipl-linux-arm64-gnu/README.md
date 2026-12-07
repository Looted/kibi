# @getkibi/swipl-linux-arm64-gnu

Relocatable SWI-Prolog 10.0.2 runtime for [Kibi](https://github.com/Looted/kibi) on Linux arm64 (glibc 2.28 or newer).

Do not depend on this package directly. `@getkibi/swipl` lists it as an optional
dependency, and `@getkibi/cli` and `@getkibi/runtime` resolve it through `@getkibi/swipl`.
The package manager installs it only on matching `os`, `cpu`, and `libc` values.

If `kibi doctor` reports that the bundled runtime is missing on this platform,
install it explicitly with `npm install --save-dev @getkibi/swipl-linux-arm64-gnu`. Common
causes are `--no-optional` / `--omit=optional` installs and pnpm
`supportedArchitectures` settings that exclude this platform.

## Contents

| Path | Purpose |
| --- | --- |
| `build-manifest.json` | Pipeline build manifest: SWI-Prolog version, `bin/swipl` SHA-256, relative SWI home, provenance |
| `bin/swipl` | SWI-Prolog executable |
| `lib/swipl/` | `SWI_HOME_DIR` for the bundled build (`lib/vendor/` holds relocated native dependencies) |
| `licenses/` | SWI-Prolog, OpenSSL, PCRE2, and zlib licence texts |

The binaries are not committed to git. The release workflow copies them from the
`swipl-<target>` pipeline archive and verifies the archive and binary checksums
before `npm pack`. `build-manifest.template.json` documents the manifest shape;
the real `build-manifest.json` is the pipeline's own file. The resolver refuses a
bundle whose manifest is malformed or whose binary checksum does not match.

The package has no install scripts.
