# @getkibi/runtime

The first-party runtime surface for [Kibi](https://getkibi.dev/) operations. Kibi's adapters, including `@getkibi/mcp`, import operation contracts, the operation catalog and the dispatcher from this package instead of reaching into CLI internals. It also brings in the bundled SWI-Prolog runtime (`@getkibi/swipl`) and the default capability plugins (`@getkibi/plugin-builtin`).

It is an internal building block, installed as a dependency of `@getkibi/mcp`. Its exports are deliberately narrow and follow Kibi's own needs, so it is not a general-purpose API. To use Kibi, install `@getkibi/core`, `@getkibi/cli` and `@getkibi/mcp` as described in the [quick start](https://getkibi.dev/guide/quick-start.html).

## Links

- [Documentation](https://getkibi.dev/)
- [Source](https://github.com/Looted/kibi)
- [Issues](https://github.com/Looted/kibi/issues)

## License

AGPL-3.0-or-later
