import type { Command } from "commander";
import { withExitCode } from "./cli-command.js";
import { OperationError, codedErrorOf } from "./cli-errors.js";
import { noteCliErrorCategory } from "./usage-telemetry.js";

export function registerProofCommand(program: Command): void {
  program
    .command("prove")
    .description(
      "Run the configured proof producers and ingest valid kibi.proof-run.v1 evidence",
    )
    .option("--test <id>", "Prove a single test entity")
    .option(
      "--requirement <id>",
      "Prove every proof-bearing test behind a requirement",
    )
    .option(
      "--integration <ids>",
      "Prove only tests bound to these integrations (comma-separated)",
    )
    .option(
      "--integration-except <ids>",
      "With --all (or another selector), skip tests bound to these integrations (comma-separated)",
    )
    .option("--all", "Prove every proof-bearing test in the knowledge base")
    .option(
      "--stale",
      "Prove only the selected tests (all by default) without a current passing receipt",
    )
    .option(
      "--expiring-within <hours>",
      "Like --stale, judged as if the clock were <hours> (a positive whole number) later: also prove tests whose passing receipt will have aged out by then",
    )
    .option(
      "--resume",
      "Skip integrations an interrupted run with the same selector already ingested at this snapshot",
    )
    .option(
      "--shard <K/N>",
      "Prove only the K-th of N disjoint parts of the selected tests, so N parallel runs prove every test exactly once",
    )
    .option(
      "--list",
      "Print the selected test ids as JSON and exit without running them",
    )
    .action(
      withExitCode(
        async (options: {
          test?: string;
          requirement?: string;
          integration?: string;
          integrationExcept?: string;
          all?: boolean;
          stale?: boolean;
          expiringWithin?: string;
          resume?: boolean;
          shard?: string;
          list?: boolean;
        }) => {
          const mode = [
            options.test ? "test" : undefined,
            options.requirement ? "requirement" : undefined,
            options.integration ? "integration" : undefined,
            options.all ? "all" : undefined,
          ].filter(Boolean).length;
          if (mode > 1)
            throw new OperationError(
              "VALIDATION_FAILED",
              "prove: choose exactly one selector: --test, --requirement, --integration, or --all",
              false,
            );
          if (options.integrationExcept && mode === 0)
            throw new OperationError(
              "VALIDATION_FAILED",
              "prove: --integration-except requires a selector such as --all",
              false,
            );
          const { proveCommand, parseProveExpiringWithin, parseProveShard } =
            await import("./commands/prove.js");
          const expiringWithinHours =
            options.expiringWithin === undefined
              ? undefined
              : parseProveExpiringWithin(options.expiringWithin);
          try {
            return await proveCommand({
              ...(options.test === undefined ? {} : { testId: options.test }),
              ...(options.requirement === undefined
                ? {}
                : { requirement: options.requirement }),
              ...(options.integration === undefined
                ? {}
                : { integration: options.integration }),
              ...(options.integrationExcept === undefined
                ? {}
                : { integrationExcept: options.integrationExcept }),
              all: mode === 0,
              ...(options.stale ? { stale: true } : {}),
              ...(expiringWithinHours === undefined
                ? {}
                : { expiringWithinHours }),
              ...(options.resume ? { resume: true } : {}),
              ...(options.shard === undefined
                ? {}
                : {
                    shard: parseProveShard(options.shard),
                  }),
              ...(options.list ? { list: true } : {}),
            });
          } catch (error) {
            // A refused selector is named by its code, like every other coded
            // refusal on the CLI, so a caller can tell it from a crash.
            const refusal = codedErrorOf(error);
            if (refusal === null) throw error;
            noteCliErrorCategory(refusal.code);
            console.error(`Error [${refusal.code}]: ${refusal.message}`);
            return { exitCode: 1 };
          }
        },
      ),
    );

  const proof = program
    .command("proof")
    .description("Inspect proof integration and maintain proof evidence");
  proof
    .command("inspect")
    .description(
      "Detect test infrastructure, propose a proof integration and return the reviewed plan that writes .kb/proof/integrations.json",
    )
    .option(
      "--update <id>",
      "Plan adding or replacing this integration in an existing .kb/proof/integrations.json",
    )
    .option(
      "--command <command>",
      'Command the proposed integration runs instead of the detected one: space-separated words, or a JSON array of argv strings (e.g. \'["npx","vitest","run","tests/e2e"]\')',
    )
    .option("--json", "Emit structured JSON", false)
    .action(
      withExitCode(
        async (options: {
          json?: boolean;
          update?: string;
          command?: string;
        }) => {
          const command =
            options.command === undefined
              ? undefined
              : parseCommandOption(options.command);
          const result = await (
            await import("./proof/inspect.js")
          ).inspectProofEnvironment(process.cwd(), {
            ...(options.update === undefined ? {} : { update: options.update }),
            ...(command === undefined ? {} : { command }),
          });
          if (options.json) {
            process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
            return undefined;
          }
          process.stdout.write(renderInspection(result));
          return undefined;
        },
      ),
    );
  proof
    .command("run-steps")
    .description(
      "Run the declared steps of the proof-bearing tests kibi prove selected and write a per-test report, so a command integration fails only the tests whose own steps failed (use as the integration's command)",
    )
    .argument(
      "[steps-source]",
      "A directory of <test_id>.json files, each one {test_id, steps: [[argv...]]}, or a JSON array file of them (default: proof/steps, else proof/steps.json)",
    )
    .option(
      "--test <id...>",
      "Run these tests' steps (default: KIBI_PROOF_TEST_IDS, else every test in the source)",
    )
    .action(
      withExitCode(
        async (stepsFile: string | undefined, options: { test?: string[] }) => {
          const { runProofSteps } = await import("./proof/step-runner.js");
          return {
            exitCode: await runProofSteps({
              workspaceRoot: process.env.KIBI_PROOF_WORKSPACE ?? process.cwd(),
              ...(stepsFile === undefined ? {} : { stepsPath: stepsFile }),
              ...(options.test === undefined ? {} : { testIds: options.test }),
            }),
          };
        },
      ),
    );
  proof
    .command("explain")
    .description(
      "Project one requirement or symbol proof, labeling required_proofs, executable_for, and covered_by separately",
    )
    .argument("[id]", "Requirement (REQ-*) or symbol (SYM-*) ID")
    .option("--requirement <id>", "Explain a requirement ID")
    .option("--symbol <id>", "Explain a symbol ID")
    .option("--json", "Emit structured JSON", false)
    .action(
      withExitCode(
        async (
          id: string | undefined,
          options: { requirement?: string; symbol?: string; json?: boolean },
        ) => {
          return await (
            await import("./commands/proof-explain.js")
          ).proofExplainCommand({
            ...(id === undefined ? {} : { id }),
            ...(options.requirement === undefined
              ? {}
              : { requirement: options.requirement }),
            ...(options.symbol === undefined ? {} : { symbol: options.symbol }),
            json: options.json === true,
          });
        },
      ),
    );
  proof
    .command("replay-base")
    .description(
      "Report only: run the base revision's version of each test that verifies a firm requirement, and was edited together with the code its receipts cover, against the head code",
    )
    .option("--base <ref>", "The revision the change starts from")
    .option("--head <ref>", "The revision the change ends at (default HEAD)")
    .option(
      "--staged",
      "Judge the staged change instead: base is HEAD, head is the index content",
      false,
    )
    .option(
      "--dry-run",
      "List the tests that would be replayed without running them",
      false,
    )
    .option(
      "--test <id...>",
      "Replay only these tests (default: every test the range changes together with its covered code)",
    )
    .option(
      "--timeout <minutes>",
      "Longest a replayed test may run before it is reported not runnable (default 30)",
    )
    .option("--json", "Emit structured JSON", false)
    .action(
      withExitCode(
        async (options: {
          base?: string;
          head?: string;
          staged?: boolean;
          dryRun?: boolean;
          timeout?: string;
          test?: string[];
          json?: boolean;
        }) => {
          const { proofReplayBaseCommand, parseReplayTimeout } = await import(
            "./commands/proof-replay-base.js"
          );
          return await proofReplayBaseCommand({
            ...(options.base === undefined ? {} : { base: options.base }),
            ...(options.head === undefined ? {} : { head: options.head }),
            staged: options.staged === true,
            dryRun: options.dryRun === true,
            ...(options.test === undefined ? {} : { tests: options.test }),
            ...(options.timeout === undefined
              ? {}
              : { timeoutMinutes: parseReplayTimeout(options.timeout) }),
            json: options.json === true,
          });
        },
      ),
    );
  proof
    .command("prune")
    .description(
      "Shrink each test's proof_receipts history to its newest entries (re-proving the same snapshot appends duplicates; prune removes the superseded ones)",
    )
    .option("--test <id>", "Prune a single test entity")
    .option(
      "--keep <n>",
      "Number of newest receipts to keep per test (default 1)",
      "1",
    )
    .action(
      withExitCode(async (options: { test?: string; keep?: string }) => {
        return await (
          await import("./commands/proof-prune.js")
        ).proofPruneCommand({
          ...(options.test === undefined ? {} : { test: options.test }),
          ...(options.keep === undefined ? {} : { keep: options.keep }),
        });
      }),
    );
  proof
    .command("compact")
    .description(
      "Drop superseded proof receipts while keeping every receipt that decides current proof (newest per scope and contract for the live snapshot and current binding, plus the newest and newest passing receipt); coverage results are unchanged",
    )
    .option("--test <id>", "Compact a single test entity")
    .option("--dry-run", "Report what would be removed without writing", false)
    .option("--json", "Emit structured JSON", false)
    .action(
      withExitCode(
        async (options: {
          test?: string;
          dryRun?: boolean;
          json?: boolean;
        }) => {
          return await (
            await import("./commands/proof-compact.js")
          ).proofCompactCommand({
            ...(options.test === undefined ? {} : { test: options.test }),
            dryRun: options.dryRun === true,
            json: options.json === true,
          });
        },
      ),
    );
  proof
    .command("migrate-legacy")
    .description(
      "Remove legacy verification_receipts blocks from test documents that already carry a proof_contract",
    )
    .option("--test <id>", "Migrate a single test entity")
    .action(
      withExitCode(async (options: { test?: string }) => {
        return await (
          await import("./commands/proof-migrate-legacy.js")
        ).proofMigrateLegacyCommand({
          ...(options.test === undefined ? {} : { test: options.test }),
        });
      }),
    );
}

/**
 * `--command` for `kibi proof inspect`: a JSON array of argv strings, or
 * space-separated words (no shell quoting; Kibi runs integrations with
 * `shell: false`).
 */
export function parseCommandOption(value: string): readonly string[] {
  const trimmed = value.trim();
  if (trimmed.startsWith("[")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new OperationError(
        "VALIDATION_FAILED",
        "--command must be a JSON array of argv strings or space-separated words.",
        false,
      );
    }
    if (
      !Array.isArray(parsed) ||
      parsed.length === 0 ||
      !parsed.every((entry) => typeof entry === "string" && entry !== "")
    )
      throw new OperationError(
        "VALIDATION_FAILED",
        "--command must be a JSON array of non-empty argv strings.",
        false,
      );
    return parsed as string[];
  }
  const words = trimmed.split(/\s+/).filter((word) => word !== "");
  if (words.length === 0)
    throw new OperationError(
      "VALIDATION_FAILED",
      "--command must not be empty.",
      false,
    );
  return words;
}

function renderInspection(result: unknown): string {
  const inspection = result as {
    languages: string[];
    buildSystems: string[];
    detectedRunners: string[];
    ciWorkflows: string[];
    currentIntegration: string | null;
    currentIntegrations?: {
      id: string;
      producer: string;
      command: string[];
    }[];
    recommendation: string;
    missing: string[];
    proposedIntegration?: {
      id: string;
      producer: string;
      command: string[];
    } | null;
    integrationPlan?: { planHash: string; actions: { id: string }[] } | null;
    integrationPlanReason?: string;
  };
  const lines: string[] = ["Proof environment", ""];
  if (inspection.languages.length > 0)
    lines.push(`Languages: ${inspection.languages.join(", ")}`);
  if (inspection.buildSystems.length > 0)
    lines.push(`Build systems: ${inspection.buildSystems.join(", ")}`);
  lines.push("");
  lines.push("Detected runners:");
  if (inspection.detectedRunners.length === 0) {
    lines.push("  (none detected)");
  } else {
    for (const runner of inspection.detectedRunners)
      lines.push(`  ✓ ${runner}`);
  }
  if (inspection.ciWorkflows.length > 0)
    lines.push(`CI workflows: ${inspection.ciWorkflows.join(", ")}`);
  lines.push("");
  const configured = inspection.currentIntegrations ?? [];
  if (configured.length === 0) {
    lines.push(
      `Current integration: ${inspection.currentIntegration ?? "none"}`,
    );
  } else {
    lines.push("Current integrations:");
    for (const entry of configured)
      lines.push(
        `  ${entry.id} (${entry.producer}: ${entry.command.join(" ")})`,
      );
  }
  lines.push("");
  lines.push(`Recommendation: ${inspection.recommendation}`);
  if (inspection.missing.length > 0) {
    lines.push("");
    lines.push("Missing:");
    for (const entry of inspection.missing) lines.push(`  - ${entry}`);
  }
  if (inspection.proposedIntegration) {
    const proposed = inspection.proposedIntegration;
    lines.push("");
    lines.push(
      `Proposed integration: ${proposed.id} (${proposed.producer}: ${proposed.command.join(" ")})`,
    );
  }
  if (inspection.integrationPlan) {
    const plan = inspection.integrationPlan;
    lines.push(
      `Integration plan: ${plan.planHash.slice(0, 12)} (actions: ${plan.actions.map((action) => action.id).join(", ")}); rerun with --json for the plan to pass to kb_apply_plan.`,
    );
    if (inspection.integrationPlanReason)
      lines.push(inspection.integrationPlanReason);
  } else if (inspection.integrationPlanReason) {
    lines.push("");
    lines.push(`Integration plan: none. ${inspection.integrationPlanReason}`);
  }
  return `${lines.join("\n")}\n`;
}
