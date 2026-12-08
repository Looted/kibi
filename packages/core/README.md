# @getkibi/core

The Prolog knowledge-base core of [Kibi](https://getkibi.dev/): the entity and relationship schema, validation rules, inference, contradiction and proof checks that `@getkibi/cli` and `@getkibi/mcp` run against a repository's `.kb/` directory.

This package ships Prolog sources only (`src/kb.pl` is the entry module). You do not call it directly; install it with the CLI and MCP server:

```bash
npm install --save-dev @getkibi/core @getkibi/cli @getkibi/mcp
```

The [entity schema](https://getkibi.dev/reference/entity-schema.html) and [inference rules](https://getkibi.dev/reference/inference-rules.html) references describe what it encodes.

## Links

- [Documentation](https://getkibi.dev/)
- [Source](https://github.com/Looted/kibi)
- [Issues](https://github.com/Looted/kibi/issues)

## License

AGPL-3.0-or-later
