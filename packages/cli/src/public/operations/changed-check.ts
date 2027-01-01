import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { GitRequired, InputError, OperationError } from "../../cli-errors.js";
import { type FindingBlocks, tagBlocks } from "./finding-blocks.js";
import {
  RESULT_BUDGET_CHARS,
  type ResultTruncation,
  cutRowToBudget,
} from "./result-budget.js";
import type { OperationResult } from "./types.js";

/** What `kibi check --changed --format json` printed, and how it exited. */
export type ChangedGateRun = Readonly<{
  exitCode: number;
  stdout: string;
  /** What it printed on stderr: the generated-manifest check's problems. */
  stderr?: string;
}>;

/** Runs the commit gate over the working tree plus the index. */
export type ChangedGateRunner = (
  workspaceRoot: string,
  sourceFiles: readonly string[] | undefined,
  /** A ref to judge the commit range merge-base(base, HEAD)..HEAD from. */
  base?: string,
) => Promise<ChangedGateRun>;

type Finding = Readonly<Record<string, unknown>>;

/**
 * kb_check `changed:true`: the commit gate's verdict on what a commit of
 * every current change would hold. Every finding carries `blocks`.
 */
export type ChangedCheckContent = Readonly<{
  changed: true;
  /** True when `git commit` of these changes would pass the gate. */
  commitAllowed: boolean;
  violations: ReadonlyArray<Finding & { blocks: FindingBlocks }>;
  count: number;
  diagnostics: ReadonlyArray<Finding & { blocks: FindingBlocks }>;
  qualityDiagnostics: ReadonlyArray<Finding & { blocks: FindingBlocks }>;
  messages: readonly string[];
  /**
   * Steps that are not required: the kb_upsert that records the reason of
   * each firm requirement the change covers that records none.
   */
  nextActions?: ReadonlyArray<
    Readonly<{
      operation: string;
      input: unknown;
      reason: string;
      required: false;
    }>
  >;
  staged?: unknown;
  /** Warnings that never block the commit (a test that lost checks). */
  advisories?: ReadonlyArray<Finding & { blocks: FindingBlocks }>;
  ownerFindings?: unknown;
  /**
   * One ready kb_review_firm_edit input for every unreviewed firm edit
   * (`firm_edit_unreviewed`, never `firm_edit_breaks_rule`), note and
   * statementVersion left blank for the agent. Never cut to the budget.
   */
  firmEditReviewPlan?: unknown;
  /**
   * For each symbol of a firm-edit finding, the verdicts kb_review_firm_edit
   * accepts now and why. Never cut to the budget, like the plan.
   */
  firmEditReviewVerdicts?: unknown;
  operationalError?: string;
  /** Set when the result was cut to its size budget. */
  truncated?: true;
  truncation?: ChangedCheckTruncation;
}>;

/**
 * What a cut changed-check result left out. `omittedByRule` counts the
 * blocking violations past the listed page, per rule, and `lists` gives
 * the listed and total entries of every other list that was cut.
 */
export type ChangedCheckTruncation = ResultTruncation &
  Readonly<{
    omittedByRule?: Readonly<Record<string, number>>;
    lists?: Readonly<
      Record<string, Readonly<{ returned: number; total: number }>>
    >;
  }>;

/**
 * The refusal the child printed as an `Error [CODE]: message` line: outside
 * Git (`GIT_REQUIRED`), with a Git that cannot run (`GIT_NOT_AVAILABLE`), a
 * repository Git refuses to read (`GIT_REPOSITORY_UNREADABLE`) or a path it
 * cannot judge (`VALIDATION_FAILED`). None is a failed run, so none is
 * retryable.
 */
function changedGateRefusal(stderr: string): Error | undefined {
  const match =
    /^Error \[(GIT_REQUIRED|GIT_NOT_AVAILABLE|GIT_REPOSITORY_UNREADABLE|VALIDATION_FAILED)\]: ([\s\S]+)/m.exec(
      stderr,
    );
  if (match === null) return undefined;
  const [, code, detail] = match as unknown as [string, string, string];
  if (code === "GIT_REQUIRED") return new GitRequired(detail.trim());
  return code === "GIT_NOT_AVAILABLE" || code === "GIT_REPOSITORY_UNREADABLE"
    ? new OperationError(code, detail.trim(), false)
    : new InputError(code, detail.trim());
}

/**
 * A runner that starts `command` with `prefix` and then the `kibi check`
 * arguments, in the workspace root, with no stdin, and reads the JSON it
 * prints. It rejects when the child cannot start or prints nothing.
 */
export function createChangedGateRunner(
  command: string,
  prefix: readonly string[],
): ChangedGateRunner {
  return (workspaceRoot, sourceFiles, base) =>
    new Promise((resolve, reject) => {
      const child = spawn(
        command,
        [
          ...prefix,
          "check",
          "--changed",
          // A name starting with "-" would end the variadic list and be read
          // as an option of kibi check; "./" keeps it a path.
          ...(sourceFiles ?? []).map((file) =>
            file.startsWith("-") ? `./${file}` : file,
          ),
          ...(base === undefined ? [] : ["--base", base]),
          "--format",
          "json",
        ],
        {
          cwd: workspaceRoot,
          stdio: ["ignore", "pipe", "pipe"],
          // The caller records this run as one operation; the gate it
          // starts must not record a second one for the same call.
          env: { ...process.env, KIBI_TELEMETRY: "0" },
        },
      );
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (chunk) => {
        stdout += String(chunk);
      });
      child.stderr.on("data", (chunk) => {
        stderr += String(chunk);
      });
      child.on("error", reject);
      child.on("close", (code) => {
        if (stdout.trim() === "")
          reject(
            changedGateRefusal(stderr) ??
              new Error(
                `kibi check --changed printed no result (exit ${code}): ${stderr.trim().slice(0, 2000)}`,
              ),
          );
        // A child killed by a signal has no exit code: it did not pass.
        else resolve({ exitCode: code ?? 1, stdout, stderr });
      });
    });
}

/** How to start the kibi CLI: a command and the arguments before its own. */
type KibiCliLauncher = Readonly<{
  command: string;
  prefix: readonly string[];
}>;

/** Where the changed check looks for the kibi CLI; tests pass their own. */
export type CliProbe = Readonly<{
  /** The URL of the module asking, as import.meta.url gives it. */
  moduleUrl: string;
  exists: (file: string) => boolean;
  /** Resolves a package file from moduleUrl, or throws when not installed. */
  resolve: (specifier: string) => string;
  nodePath: string;
}>;

const defaultProbe: CliProbe = {
  moduleUrl: import.meta.url,
  exists: existsSync,
  resolve: (specifier) => createRequire(import.meta.url).resolve(specifier),
  nodePath: process.execPath,
};

/**
 * The kibi CLI the changed check starts. This module also runs bundled into
 * another package (the MCP server's runtime), where a path relative to the
 * module names no CLI, so the CLI is found, in order: beside this module
 * (kibi-cli's own source or dist), as the installed kibi-cli package, as
 * the workspace's project-local kibi-cli, and last as `kibi` on PATH.
 */
function resolveKibiCli(
  workspaceRoot: string,
  probe: CliProbe,
): KibiCliLauncher {
  const viaNode = (bin: string) => ({
    command: probe.nodePath,
    prefix: [bin],
  });
  const sibling = fileURLToPath(new URL("../../../bin/kibi", probe.moduleUrl));
  if (probe.exists(sibling)) return viaNode(sibling);
  // The CLI exports its bin, not its package.json; the forwarding kibi-cli
  // package exports a bin that runs it.
  for (const specifier of ["@getkibi/cli/bin/kibi", "kibi-cli/bin/kibi"]) {
    try {
      const bin = probe.resolve(specifier);
      if (probe.exists(bin)) return viaNode(bin);
    } catch {
      // Not installed beside this package under this name; look further.
    }
  }
  for (const local of [
    path.join(workspaceRoot, "node_modules", "@getkibi", "cli", "bin", "kibi"),
    path.join(workspaceRoot, "node_modules", "kibi-cli", "bin", "kibi"),
  ]) {
    if (probe.exists(local)) return viaNode(local);
  }
  return { command: "kibi", prefix: [] };
}

/**
 * The default runner: the kibi CLI (see resolveKibiCli) in a child process,
 * so the scratch index (GIT_INDEX_FILE) never touches a long-lived server's
 * environment and the verdict is the gate's own.
 */
export function runChangedGate(
  workspaceRoot: string,
  sourceFiles: readonly string[] | undefined,
  base?: string,
  probe: Partial<CliProbe> = {},
): Promise<ChangedGateRun> {
  const cli = resolveKibiCli(workspaceRoot, { ...defaultProbe, ...probe });
  return createChangedGateRunner(cli.command, cli.prefix)(
    workspaceRoot,
    sourceFiles,
    base,
  );
}

function list(value: unknown): Finding[] {
  return Array.isArray(value) ? (value as Finding[]) : [];
}

/** Reads the gate's JSON and tags each finding with what it stops. */
export function changedCheckContent(run: ChangedGateRun): ChangedCheckContent {
  // split always yields at least one line.
  const lastLine = run.stdout.trim().split("\n").pop() as string;
  const parsed = JSON.parse(lastLine) as {
    structuredContent?: Record<string, unknown>;
  };
  const gate = parsed.structuredContent ?? {};
  const violations = tagBlocks(list(gate.violations), "commit", true);
  const messages = Array.isArray(gate.messages)
    ? (gate.messages as unknown[]).map(String)
    : [];
  // A refusal no finding explains came from a check that reports on stderr
  // (the generated-manifest check the pre-commit hook also runs).
  const refusal =
    run.exitCode === 0
      ? []
      : (run.stderr ?? "")
          .split("\n")
          .map((line) => line.trim())
          .filter(
            (line) =>
              line !== "" &&
              line !== gate.operationalError &&
              !messages.includes(line),
          );
  const diagnostics = tagBlocks(list(gate.diagnostics), "commit");
  const qualityDiagnostics = tagBlocks(list(gate.qualityDiagnostics), "commit");
  const reasonSteps = [...diagnostics, ...qualityDiagnostics].flatMap(
    (finding) => {
      const evidence = finding.evidence as
        | { reasonInput?: unknown }
        | undefined;
      return finding.id === "firm_reason_missing" &&
        evidence?.reasonInput !== undefined
        ? [
            {
              operation: "kb_upsert",
              input: evidence.reasonInput,
              reason: String(finding.message),
              required: false as const,
            },
          ]
        : [];
    },
  );
  return {
    changed: true,
    commitAllowed: run.exitCode === 0,
    violations,
    count: violations.length,
    diagnostics,
    qualityDiagnostics,
    messages: [...messages, ...refusal],
    ...(reasonSteps.length > 0 ? { nextActions: reasonSteps } : {}),
    ...(gate.staged !== undefined ? { staged: gate.staged } : {}),
    ...(list(gate.advisories).length > 0
      ? { advisories: tagBlocks(list(gate.advisories), "commit") }
      : {}),
    ...(gate.ownerFindings !== undefined
      ? { ownerFindings: gate.ownerFindings }
      : {}),
    ...(gate.firmEditReviewPlan !== undefined
      ? { firmEditReviewPlan: gate.firmEditReviewPlan }
      : {}),
    ...(gate.firmEditReviewVerdicts !== undefined
      ? { firmEditReviewVerdicts: gate.firmEditReviewVerdicts }
      : {}),
    ...(typeof gate.operationalError === "string"
      ? { operationalError: gate.operationalError }
      : {}),
  };
}

/** The one-paragraph text a host shows for the changed check. */
export function changedCheckSummary(content: ChangedCheckContent): string {
  const blocking = [
    ...content.violations,
    ...content.diagnostics,
    ...content.qualityDiagnostics,
  ].filter((finding) => finding.blocks === "commit").length;
  const head = content.commitAllowed
    ? "✓ A commit of these changes passes the commit gate."
    : blocking === 0
      ? "✗ A commit of these changes is refused:"
      : `✗ A commit of these changes is refused: ${blocking} ${blocking === 1 ? "finding blocks" : "findings block"} the commit.`;
  return [head, ...content.messages, content.operationalError ?? ""]
    .filter((line) => line !== "")
    .join("\n");
}

const sizeOf = (value: unknown): number => JSON.stringify(value).length;

/** The messages and operational error a cut result still carries. */
const MESSAGES_SHOWN = 10;
const MESSAGE_CHARS = 400;
const OPERATIONAL_ERROR_CHARS = 2_000;

/**
 * The share of what is left of the budget each list may take, in the order
 * the lists are cut: blocking violations first, then the quality
 * diagnostics, the owner findings that repair them and the staged
 * diagnostics. The staged file records are last and take whatever remains.
 */
const LIST_SHARE = 0.5;

/**
 * `findings` with the ones that refuse the commit first, in their order.
 * With `leading` (the review plan is in the result), the blocking findings
 * it answers come before the other blocking ones: they carry the statement
 * and version a review is written against, and nothing else in the result
 * does.
 */
function blockingFirst<
  T extends { readonly blocks?: unknown; readonly id?: unknown },
>(findings: readonly T[], leading?: string): T[] {
  const blocking = findings.filter((finding) => finding.blocks === "commit");
  return [
    ...blocking.filter((finding) => finding.id === leading),
    ...blocking.filter((finding) => finding.id !== leading),
    ...findings.filter((finding) => finding.blocks !== "commit"),
  ];
}

function countByRule(violations: readonly Finding[]): Record<string, number> {
  const byRule: Record<string, number> = {};
  for (const violation of violations) {
    // A staged finding names its symbol, not a rule.
    const rule =
      typeof violation.rule === "string" ? violation.rule : "(no rule)";
    byRule[rule] = (byRule[rule] ?? 0) + 1;
  }
  return byRule;
}

const CHANGED_PAGE_HINT =
  "The commit gate's findings were cut to the size budget: blocking violations come first, those past the page are counted by rule, and every other list is cut after its blocking entries (staged.diagnostics, which repeats diagnostics, is left out). Call again with offset for the next violations, or narrow with sourceFiles.";
const CHANGED_LAST_PAGE_HINT =
  "The commit gate's findings were cut to the size budget: blocking entries come first and truncation.lists names how many entries each list left out (staged.diagnostics, which repeats diagnostics, is left out). Narrow with sourceFiles to see the rest.";

type SymbolRow = Readonly<{
  requirementId?: unknown;
  sourceFile?: unknown;
  symbol?: unknown;
}>;

const symbolKey = (row: SymbolRow): string =>
  JSON.stringify([row.requirementId, row.sourceFile, row.symbol]);

/**
 * The verdict rows of a result that is being cut: without their reasons, and,
 * when they would still take a large part of the budget, grouped by the
 * verdicts they name. A group points at its reviews by their position in the
 * plan, which is never cut, and spells out the symbols the plan leaves out.
 * No symbol loses its verdicts.
 */
function cutVerdicts(
  verdicts: unknown,
  plan: unknown,
  budget: number,
): { firmEditReviewVerdicts?: unknown } {
  if (!Array.isArray(verdicts)) return {};
  const rows = verdicts.map(
    ({ why: _why, ...row }: Record<string, unknown>) => row,
  );
  if (sizeOf(rows) <= budget / 6) return { firmEditReviewVerdicts: rows };
  const planned = (plan as { reviews?: readonly SymbolRow[] } | undefined)
    ?.reviews;
  const positions = new Map(
    planned?.map((review, index) => [symbolKey(review), index]),
  );
  const groups = new Map<
    string,
    { allowedVerdicts: unknown; plan: number[]; others: unknown[] }
  >();
  for (const { allowedVerdicts, ...row } of rows) {
    const key = JSON.stringify(allowedVerdicts);
    const group = groups.get(key) ?? { allowedVerdicts, plan: [], others: [] };
    groups.set(key, group);
    const position = positions.get(symbolKey(row));
    if (position === undefined) group.others.push(row);
    else group.plan.push(position);
  }
  return {
    firmEditReviewVerdicts: [...groups.values()].map(
      ({ allowedVerdicts, plan: at, others }) => ({
        allowedVerdicts,
        ...(at.length > 0 ? { plan: at } : {}),
        ...(others.length > 0 ? { others } : {}),
      }),
    ),
  };
}

/**
 * The commit gate's result cut to the size budget. The gate lists every
 * finding, so a working tree with many changes returns more than a host can
 * carry; the result keeps what refuses the commit first: its violations
 * from `offset` (as many as the budget holds, at least one, with the offset
 * that continues), then each other list's blocking entries. What is left
 * out is counted, never silently dropped, and `count` keeps the full number
 * of violations.
 */
export function fitChangedCheckToBudget(
  content: ChangedCheckContent,
  offset = 0,
  budget: number = RESULT_BUDGET_CHARS,
): ChangedCheckContent {
  if (offset === 0 && sizeOf(content) <= budget) return content;
  const violations = content.violations.slice(offset);
  const ownerFindings = Array.isArray(content.ownerFindings)
    ? (content.ownerFindings as unknown[])
    : undefined;
  const leading =
    content.firmEditReviewPlan === undefined
      ? undefined
      : "firm_edit_unreviewed";
  const diagnostics = blockingFirst(content.diagnostics, leading);
  const qualityDiagnostics = blockingFirst(content.qualityDiagnostics, leading);
  const {
    files: stagedFileRecords,
    diagnostics: _repeated,
    ...stagedRest
  } = (content.staged ?? {}) as Record<string, unknown>;
  const stagedFiles = Array.isArray(stagedFileRecords)
    ? (stagedFileRecords as unknown[])
    : undefined;
  const messages = content.messages
    .slice(0, MESSAGES_SHOWN)
    .map((message) =>
      message.length > MESSAGE_CHARS
        ? `${message.slice(0, MESSAGE_CHARS)}…`
        : message,
    );
  // The marker is counted up front at its largest, so what it marks fits.
  const marker: ChangedCheckTruncation = {
    budgetChars: budget,
    returned: content.violations.length,
    total: content.violations.length,
    omitted: content.violations.length,
    nextOffset: content.violations.length,
    hint: CHANGED_PAGE_HINT,
    omittedByRule: countByRule(violations),
    lists: {
      messages: { returned: 0, total: content.messages.length },
      diagnostics: { returned: 0, total: diagnostics.length },
      qualityDiagnostics: { returned: 0, total: qualityDiagnostics.length },
      ownerFindings: { returned: 0, total: ownerFindings?.length ?? 0 },
      stagedFiles: { returned: 0, total: stagedFiles?.length ?? 0 },
    },
  };
  const stagedBase =
    content.staged === undefined
      ? {}
      : {
          staged: {
            ...stagedRest,
            ...(stagedFiles !== undefined
              ? { files: [], filesOmitted: stagedFiles.length }
              : {}),
          },
        };
  // firmEditReviewPlan and the verdicts of its reviews ride in the base
  // below: the lists give way to them, neither loses a symbol.
  const { firmEditReviewVerdicts: verdicts, ...uncut } = content;
  const base: ChangedCheckContent = {
    ...uncut,
    ...cutVerdicts(verdicts, uncut.firmEditReviewPlan, budget),
    violations: [],
    diagnostics: [],
    qualityDiagnostics: [],
    messages,
    ...(content.operationalError !== undefined
      ? {
          operationalError: content.operationalError.slice(
            0,
            OPERATIONAL_ERROR_CHARS,
          ),
        }
      : {}),
    ...(ownerFindings !== undefined ? { ownerFindings: [] } : {}),
    ...stagedBase,
    truncated: true,
    truncation: marker,
  };
  let remaining = budget - sizeOf(base);
  // The leading entries of `items` that fit in `share` of what is left. An
  // entry larger than the allowance on its own is cut to it when `mustList`
  // says it cannot be left out, so what refuses the commit stays visible.
  const take = <T>(
    items: readonly T[],
    share: number,
    mustList?: (first: T) => boolean,
  ): T[] => {
    const allowance = remaining * share;
    const kept: T[] = [];
    let used = 0;
    for (const item of items) {
      const cost = sizeOf(item) + 1;
      if (used + cost > allowance) break;
      used += cost;
      kept.push(item);
    }
    if (kept.length === 0 && items.length > 0 && mustList?.(items[0] as T)) {
      const cut = cutRowToBudget(items[0], Math.max(0, allowance - 1)) as T;
      kept.push(cut);
      used = sizeOf(cut) + 1;
    }
    remaining -= used;
    return kept;
  };
  const refusesCommit = (finding: { readonly blocks?: unknown }) =>
    finding.blocks === "commit";

  // Every page lists a violation, so the offset moves on.
  const listed = take(violations, LIST_SHARE, () => true);
  const next = offset + listed.length;
  const rest = content.violations.slice(next);
  const quality = take(qualityDiagnostics, LIST_SHARE, refusesCommit);
  const owner = take(ownerFindings ?? [], LIST_SHARE, (finding) =>
    refusesCommit(finding as { blocks?: unknown }),
  );
  const listedDiagnostics = take(diagnostics, LIST_SHARE, refusesCommit);
  // rationale: the staged file records are cut last and only read when
  // `stagedFiles` is defined, so what an absent list stands for is never seen.
  // Stryker disable next-line ArrayDeclaration
  const listedFiles = stagedFiles === undefined ? [] : take(stagedFiles, 1);

  const lists: Record<string, { returned: number; total: number }> = {};
  const cutList = (name: string, returned: number, total: number) => {
    if (returned < total) lists[name] = { returned, total };
  };
  cutList("messages", messages.length, content.messages.length);
  cutList("diagnostics", listedDiagnostics.length, diagnostics.length);
  cutList("qualityDiagnostics", quality.length, qualityDiagnostics.length);
  cutList("ownerFindings", owner.length, ownerFindings?.length ?? 0);
  cutList("stagedFiles", listedFiles.length, stagedFiles?.length ?? 0);
  const truncation: ChangedCheckTruncation = {
    budgetChars: budget,
    returned: listed.length,
    total: content.violations.length,
    omitted: Math.max(0, content.violations.length - next),
    ...(rest.length > 0 ? { nextOffset: next } : {}),
    hint: rest.length > 0 ? CHANGED_PAGE_HINT : CHANGED_LAST_PAGE_HINT,
    ...(rest.length > 0 ? { omittedByRule: countByRule(rest) } : {}),
    ...(Object.keys(lists).length > 0 ? { lists } : {}),
  };
  return {
    ...base,
    violations: listed,
    diagnostics: listedDiagnostics,
    qualityDiagnostics: quality,
    ...(ownerFindings !== undefined ? { ownerFindings: owner } : {}),
    ...(stagedFiles !== undefined
      ? {
          staged: {
            ...stagedRest,
            files: listedFiles,
            filesOmitted: stagedFiles.length - listedFiles.length,
          },
        }
      : {}),
    truncated: true,
    truncation,
  };
}

/**
 * Runs the commit gate's judgment over the working tree plus the index
 * (only `sourceFiles` and `.kb` when given), or with `base` over the commit
 * range merge-base(base, HEAD)..HEAD as one commit, and returns its findings,
 * each tagged with what it stops, cut to the size budget.
 */
export async function executeChangedCheck(
  workspaceRoot: string,
  sourceFiles: readonly string[] | undefined,
  runner: ChangedGateRunner = runChangedGate,
  offset = 0,
  base?: string,
): Promise<OperationResult<ChangedCheckContent>> {
  if (base !== undefined && sourceFiles !== undefined && sourceFiles.length > 0)
    throw new InputError(
      "VALIDATION_FAILED",
      "base judges the whole commit range; it cannot be limited to sourceFiles.",
    );
  const content = changedCheckContent(
    await runner(workspaceRoot, sourceFiles, base),
  );
  const fitted = fitChangedCheckToBudget(content, offset);
  return {
    content: [
      {
        type: "text",
        // The summary counts the whole verdict, before any list is cut.
        text: [changedCheckSummary(content), fitted.truncation?.hint ?? ""]
          .filter((line) => line !== "")
          .join("\n"),
      },
    ],
    structuredContent: fitted,
  };
}
