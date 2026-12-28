import type { Command } from "commander";
import { withExitCode } from "./cli-command.js";
import { resolveJsonFormat } from "./cli-json-alias.js";
import type { JsonInvocation } from "./cli-json-command.js";
import {
  commandSummary,
  getCliOperationMetadata,
} from "./cli-operation-metadata.js";
import { printOperationInputSchema } from "./cli-register-json.js";
import type { initCommand } from "./commands/init.js";
import type { migrateCommand } from "./commands/migrate.js";
import type { queryCommand } from "./commands/query.js";
import type { syncCommand } from "./commands/sync.js";
import {
  KB_OPTION_DESCRIPTION,
  applyKbOption,
} from "./dependencies/kb-dependency-cli.js";
import { noteCliDetail } from "./usage-telemetry.js";

async function runJsonInvocation(invocation: JsonInvocation): Promise<void> {
  const executor = await import("./cli-json-command.js");
  await executor.runJsonInvocation(invocation);
}

export function registerFoundationCommands(program: Command): void {
  program
    .command("init")
    .description(
      "Initialize Kibi repository infrastructure, hooks, and branch-local storage",
    )
    .option(
      "--no-hooks",
      "Do not install git hooks (hooks installed by default)",
    )
    .option(
      "--github",
      "Scaffold the GitHub Pages badge + requirement-health report workflow",
    )
    .option(
      "--badge-only",
      "With --github, publish only the badge (opt out of the full report)",
    )
    .option(
      "--print-hook <hook>",
      "Print a snippet that delegates an existing hook (pre-commit, post-checkout, post-merge, post-rewrite, pre-merge-commit, pre-push, or all) to kibi, and write nothing",
    )
    .option(
      "--format <format>",
      "With --print-hook: shell (default), lefthook, husky or pre-commit",
    )
    .option(
      "--auto-sync",
      "Compile a missing branch store on first use (default; recorded in package.json kibi.setup or .kb/setup.json)",
    )
    .option(
      "--no-auto-sync",
      "Answer from an uncompiled store with a 'run kibi sync' warning instead",
    )
    .option(
      "--prepare-hooks",
      "Install Kibi's git hooks from the package.json prepare script on every dependency install (default)",
    )
    .option("--no-prepare-hooks", "Leave the prepare script alone")
    .option(
      "--agent-instructions",
      "Keep a Kibi section in AGENTS.md and an @AGENTS.md import in CLAUDE.md (default)",
    )
    .option("--no-agent-instructions", "Write no agent instruction files")
    .option(
      "--ci-gate",
      "Add .github/workflows/kibi-check.yml, which runs kibi check on every pull request",
    )
    .option("--no-ci-gate", "Add no pull-request gate workflow (default)")
    .option(
      "--level <level>",
      "How hard Kibi holds the agent to its requirements: test (default; also asks for scenarios and linked tests) or remember (records requirements without them). Asked at a terminal when not given; recorded in package.json kibi.level or .kb/setup.json",
    )
    .option(
      "--change-level",
      "Allow changing an already recorded Kibi level when running non-interactively with --level",
    )
    .action(
      withExitCode(async (options: Parameters<typeof initCommand>[0]) =>
        (await import("./commands/init.js")).initCommand(options),
      ),
    );

  const hooks = program
    .command("hooks")
    .description("Manage Kibi's git hooks in this checkout");
  hooks
    .command("install")
    .description(
      "Install Kibi's git hooks in this checkout (run by the package.json prepare script that kibi init adds)",
    )
    .option(
      "--quiet",
      "Print only when hooks were installed and never fail: do nothing in CI, outside a Git work tree, before kibi init, or where a hook manager owns the hooks",
    )
    .action(
      withExitCode(
        async (options: { quiet?: boolean }) =>
          await (
            await import("./commands/hooks-install.js")
          ).hooksInstallCommand(options),
      ),
    );
  hooks
    .command("guard <hook> [args...]")
    .description(
      "Run by the pre-merge-commit and pre-push hooks: refuse a merge commit on, or a push to, the default branch while an assumption is open",
    )
    .action(
      withExitCode(
        async (hook: string, args: string[]) =>
          await (
            await import("./commands/assumption-guard.js")
          ).assumptionGuardCommand(hook, args),
      ),
    );

  program
    .command("migrate")
    .description("Preview or apply the structured migration plan")
    .option("--dry-run", "Preview migration changes without writing files")
    .option("--yes", "Apply migration changes without prompting")
    .option("--format <format>", "Output format: json|table", "table")
    .option("--json", "Alias for --format json")
    .option(
      "--apply-safe [sha256]",
      "Apply only explicitly approved deterministic migration actions of the plan with this hash",
    )
    .option(
      "--approved-plan-hash <sha256>",
      "Exact migration plan hash approved for --apply-safe (same as --apply-safe <sha256>)",
    )
    .option(
      "--backlog",
      "List every quality and coverage backlog action instead of counts per code",
    )
    .option(
      "--approved-action <id>",
      "Approve one migration action (repeatable through comma-separated IDs)",
      (value: string, previous: string[] = []) => [
        ...previous,
        ...value
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
      ],
    )
    .action(
      withExitCode(
        async (
          options: Parameters<typeof migrateCommand>[0] & { json?: boolean },
        ) =>
          (await import("./commands/migrate.js")).migrateCommand(
            resolveJsonFormat(options),
          ),
      ),
    );

  program
    .command("sync")
    .description("Sync entities from documents")
    .option("--validate-only", "Perform validation without mutations")
    .option(
      "--refresh-symbol-coordinates",
      "Refresh generated symbol coordinates",
    )
    .option(
      "--rebuild",
      "Rebuild branch snapshot from scratch (discards current KB)",
    )
    .action(
      withExitCode(async (options: Parameters<typeof syncCommand>[0]) => {
        const result = await (await import("./commands/sync.js")).syncCommand(
          options,
        );
        // How many sources were quarantined and why; never which.
        const { quarantined } = result;
        if (quarantined !== undefined && quarantined.length > 0) {
          const { quarantineCategory } = await import(
            "./commands/sync/quarantine.js"
          );
          noteCliDetail({
            quarantineCount: quarantined.length,
            quarantineCategory: quarantineCategory(quarantined) as string,
          });
        }
        return result;
      }),
    );

  program
    .command("query [type]")
    .alias("kb-query")
    .description(getCliOperationMetadata("kb_query").description)
    .summary(commandSummary(getCliOperationMetadata("kb_query").description))
    .option("--input <path>", "JSON input file (use - for stdin)")
    .option("--schema", "Print the JSON input schema and exit")
    .option("--id <id>", "Query specific entity by ID")
    .option("--tag <tag>", "Filter by tag")
    .option("--source <path>", "Filter by source file path (substring match)")
    .option("--relationships <id>", "Get relationships from entity")
    .option("--format <format>", "Output format: json|table", "json")
    .option("--json", "Alias for --format json")
    .option("--limit <n>", "Limit results", "100")
    .option("--offset <n>", "Skip results", "0")
    .option("--kb <name>", KB_OPTION_DESCRIPTION)
    .action(
      withExitCode(
        async (
          type: Parameters<typeof queryCommand>[0],
          options: Parameters<typeof queryCommand>[1] & {
            input?: string;
            schema?: boolean;
            json?: boolean;
            kb?: string;
          },
          command: Command,
        ) => {
          if (options.schema === true) {
            await printOperationInputSchema("kb_query");
            return undefined;
          }
          if (!applyKbOption(options)) return undefined;
          if (options.input !== undefined) {
            await runJsonInvocation({
              operationName: "kb_query",
              inputPath: options.input,
              command,
              positionals: [{ name: "type", value: type }],
            });
            return undefined;
          }
          return (await import("./commands/query.js")).queryCommand(
            type,
            resolveJsonFormat(options),
          );
        },
      ),
    );

  program
    .command("search [query]")
    .description(getCliOperationMetadata("kb_search").description)
    .summary(commandSummary(getCliOperationMetadata("kb_search").description))
    .option("--input <path>", "JSON input file (use - for stdin)")
    .option("--schema", "Print the JSON input schema and exit")
    .option("--type <type>", "Filter by entity type")
    .option("--format <format>", "Output format: json|table", "table")
    .option("--json", "Alias for --format json")
    .option(
      "--limit <n>",
      "Limit results (default: 5 decision cards, or 10 rows with --type)",
    )
    .option("--offset <n>", "Skip results", "0")
    .option("--kb <name>", KB_OPTION_DESCRIPTION)
    .action(async (query, options, command: Command) => {
      if (options.schema === true) {
        await printOperationInputSchema("kb_search");
        return;
      }
      if (!applyKbOption(options)) return;
      if (options.input !== undefined) {
        await runJsonInvocation({
          operationName: "kb_search",
          inputPath: options.input,
          command,
          positionals: [{ name: "query", value: query }],
        });
        return;
      }
      await (await import("./commands/search.js")).searchCommand(
        query,
        resolveJsonFormat(options),
      );
    });

  program
    .command("status")
    .description(getCliOperationMetadata("kb_status").description)
    .summary(commandSummary(getCliOperationMetadata("kb_status").description))
    .option("--input <path>", "JSON input file (use - for stdin)")
    .option("--schema", "Print the JSON input schema and exit")
    .option("--format <format>", "Output format: json|table", "table")
    .option("--json", "Alias for --format json")
    .option("--kb <name>", KB_OPTION_DESCRIPTION)
    .action(async (options, command: Command) => {
      if (options.schema === true) {
        await printOperationInputSchema("kb_status");
        return;
      }
      if (!applyKbOption(options)) return;
      if (options.input !== undefined) {
        await runJsonInvocation({
          operationName: "kb_status",
          inputPath: options.input,
          command,
        });
        return;
      }
      await (await import("./commands/status.js")).statusCommand(
        resolveJsonFormat(options),
      );
    });
}
