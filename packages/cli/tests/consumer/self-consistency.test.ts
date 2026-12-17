import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  statSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { firmEditStatementVersion } from "@getkibi/agent-core/firm-edit-review";
import { listSpecs } from "../../src/public/operations/catalog.js";
import { parseCorpusFile, restoreScenario } from "../helpers/upgrade-corpus.js";
import {
  type ConsumerWorkspace,
  type Json,
  KIBI_CLI,
  QUOTA_SUBJECT,
  consumerWorkspaceAt,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * The self-consistency harness: what Kibi hands back is run against Kibi.
 *
 * Two properties, checked for every operation of the operation catalog:
 *
 * - P1: after a successful write, `kibi check` and the staged gate
 *   (`kibi check --staged` after `git add -A`) report no finding the write
 *   itself caused.
 * - P2: every `nextActions[].input`, "Corrected input" and printed `kibi`
 *   command a result carries is executed in the state that produced it; it
 *   must not be refused with the error it was meant to fix, and every command
 *   and package it names must exist.
 *
 * Nothing here knows an operation by name: the operations, their effects and
 * their CLI routes come from the catalog, the commands from `kibi --help`
 * and the packages from the workspace's package.json files.
 */

const REPO_ROOT = path.resolve(import.meta.dir, "../../../..");

type Finding = Readonly<{
  rule: string;
  entityId: string;
  description: string;
  /** Where the check says the finding blocks: commit or merge. */
  blocks: string;
}>;

/** One result of a public route and what was asked of it. */
type Call = Readonly<{
  operation: string;
  input: Json | undefined;
  result: Json;
}>;

/** A known defect on develop that the suite tolerates until it is fixed. */
type KnownIssue = Readonly<{
  /** Stable id; the suite prints it and fails when it no longer reproduces. */
  id: string;
  /** Substring the failure message must contain. */
  match: string;
  finding: string;
}>;

type RuleInfo = Readonly<{ layer: string; category: string }>;

/** Rule name to layer and category, from the registry the check reads. */
function ruleRegistry(): ReadonlyMap<string, RuleInfo> {
  const file = path.join(REPO_ROOT, "packages/core/schema/rule-registry.json");
  const rules = (
    JSON.parse(readFileSync(file, "utf8")) as {
      rules: Array<{ name: string; layer: string; category: string }>;
    }
  ).rules;
  return new Map(
    rules.map((rule) => [
      rule.name,
      { layer: rule.layer, category: rule.category },
    ]),
  );
}

/** Rules whose finding names the modelling step the write already pointed at. */
const MODELLING_RULES: ReadonlySet<string> = new Set([
  "claim-subject-missing",
  "claim-subject-undefined",
  "related-requirement-unmodeled",
]);

/** Every name a workspace package publishes (not the bins it installs). */
function packageNames(): ReadonlySet<string> {
  return manifestNames().packages;
}

/** Every command a workspace package installs. */
function binNames(): ReadonlySet<string> {
  return manifestNames().bins;
}

function manifestNames(): {
  packages: ReadonlySet<string>;
  bins: ReadonlySet<string>;
} {
  const names = new Set<string>();
  const bins = new Set<string>();
  const listing = execFileSync(
    "git",
    ["ls-files", "packages/*/package.json", "package.json"],
    { cwd: REPO_ROOT, encoding: "utf8" },
  )
    .split("\n")
    .filter(Boolean);
  for (const file of listing) {
    const manifest = JSON.parse(
      readFileSync(path.join(REPO_ROOT, file), "utf8"),
    ) as { name?: string; bin?: string | Record<string, string> };
    if (manifest.name) names.add(manifest.name);
    if (manifest.bin && typeof manifest.bin === "object")
      for (const bin of Object.keys(manifest.bin)) bins.add(bin);
  }
  return { packages: names, bins };
}

function helpOf(args: readonly string[]): string {
  try {
    return execFileSync("node", [KIBI_CLI, ...args, "--help"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return "";
  }
}

/** The command names `kibi --help` lists, with their aliases. */
function cliCommands(): ReadonlySet<string> {
  return commandsListed(helpOf([]));
}

function commandsListed(help: string): ReadonlySet<string> {
  const names = new Set<string>();
  let inCommands = false;
  for (const line of help.split("\n")) {
    if (/^Commands:/.test(line)) {
      inCommands = true;
      continue;
    }
    if (!inCommands) continue;
    const match = /^ {2}([a-z][\w|-]*)/.exec(line);
    if (match) for (const name of (match[1] ?? "").split("|")) names.add(name);
  }
  return names;
}

const subcommandCache = new Map<string, ReadonlySet<string>>();
function subcommands(command: string): ReadonlySet<string> {
  let known = subcommandCache.get(command);
  if (!known) {
    known = commandsListed(helpOf([command]));
    subcommandCache.set(command, known);
  }
  return known;
}

/** Placeholder values a refusal leaves for the caller: `<the person's words>`. */
const PLACEHOLDER = /^<[^<>]+>$/;

function hasPlaceholder(value: unknown): boolean {
  if (typeof value === "string") return PLACEHOLDER.test(value.trim());
  if (Array.isArray(value)) return value.some(hasPlaceholder);
  if (value !== null && typeof value === "object")
    return Object.values(value).some(hasPlaceholder);
  return false;
}

const FILLERS: Readonly<Record<string, string>> = {
  quote: "the maintainer said so in the planning call on the first of March",
  why: "The maintainer asked for this change in the planning call because the earlier rule caused repeated support requests.",
  note: "Reviewed the change against the statement; the rule still holds.",
};

/** Fill each placeholder with ordinary words, as the caller would. */
function fillPlaceholders(value: unknown, field = ""): unknown {
  if (typeof value === "string" && PLACEHOLDER.test(value.trim()))
    return FILLERS[field] ?? value;
  if (Array.isArray(value))
    return value.map((entry) => fillPlaceholders(entry, field));
  if (value !== null && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        fillPlaceholders(entry, key),
      ]),
    );
  return value;
}

/** `nextActions` of a result, its envelope's and any nested in its data. */
function nextActionsOf(
  value: unknown,
  into: Array<{ operation: string; input?: Json; required: boolean }> = [],
): Array<{ operation: string; input?: Json; required: boolean }> {
  if (Array.isArray(value))
    for (const entry of value) nextActionsOf(entry, into);
  else if (value !== null && typeof value === "object")
    for (const [key, entry] of Object.entries(value)) {
      if (key === "nextActions" && Array.isArray(entry))
        for (const action of entry)
          if (action && typeof (action as Json).operation === "string")
            into.push(
              action as { operation: string; input?: Json; required: boolean },
            );
      nextActionsOf(entry, into);
    }
  return into;
}

/** Every string in a JSON value. */
function stringsOf(value: unknown, into: string[] = []): string[] {
  if (typeof value === "string") into.push(value);
  else if (Array.isArray(value))
    for (const entry of value) stringsOf(entry, into);
  else if (value !== null && typeof value === "object")
    for (const entry of Object.values(value)) stringsOf(entry, into);
  return into;
}

/** The balanced JSON object that starts at `from` in `text`, when it parses. */
function objectAt(text: string, from: number): Json | undefined {
  let depth = 0;
  let inString = false;
  for (let index = from; index < text.length; index++) {
    const char = text[index];
    if (inString) {
      if (char === "\\") index++;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === "{") depth++;
    else if (char === "}" && --depth === 0) {
      try {
        return JSON.parse(text.slice(from, index + 1)) as Json;
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

/** Inputs a message offers as the corrected or retried call. */
function correctedInputs(text: string): Json[] {
  const found: Json[] = [];
  const marker =
    /(?:corrected input|retry with|retry input|send this|call with)\b[^{]{0,80}(?=\{)/gi;
  for (const match of text.matchAll(marker)) {
    const input = objectAt(text, match.index + match[0].length);
    if (input) found.push(input);
  }
  return found;
}

/** `kibi ...` commands a text prints, in backticks or on a line of their own. */
function printedCommands(text: string): string[] {
  const commands = new Set<string>();
  for (const match of text.matchAll(
    /`((?:npx |bunx )?kibi(?:-mcp)? [^`\n]+)`/g,
  ))
    commands.add((match[1] ?? "").trim());
  for (const match of text.matchAll(
    /(?:^|\n)\s*(?:\$ |Run:? |run: )?((?:npx |bunx )?kibi [a-z][^\n`]*)/g,
  ))
    commands.add(
      (match[1] ?? "")
        .trim()
        .replace(/[.;,]$/, "")
        .replace(/\s+\(.*$/, ""),
    );
  return [...commands];
}

/** Packages a text tells the reader to install or run. */
function printedPackages(text: string): string[] {
  const found = new Set<string>();
  for (const match of text.matchAll(
    /\b(?:npm (?:i|install|add)|bun (?:add|install)|pnpm add|npx|bunx|yarn add)(?:\s+-{1,2}[\w-]+)*\s+((?:@[\w.-]+\/)?[a-z][\w.-]*)/g,
  ))
    found.add(match[1] ?? "");
  return [...found];
}

function shellWords(command: string): string[] {
  return [...command.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(
    (match) => match[1] ?? match[2] ?? match[3] ?? "",
  );
}

/** Copy of a workspace, so what a replay writes never reaches the next call. */
function copyWorkspace(ws: ConsumerWorkspace): ConsumerWorkspace {
  const root = realpathSync(
    mkdtempSync(path.join(os.tmpdir(), "kibi-self-consistency-replay-")),
  );
  cpSync(ws.root, root, { recursive: true });
  return consumerWorkspaceAt(root);
}

type HarnessOptions = Readonly<{
  /** Operations of the catalog: name, CLI route words, whether it writes. */
  catalog: ReadonlyArray<{
    name: string;
    cliName: string;
    writes: boolean;
    readOnlyEffects: boolean;
  }>;
  known: readonly KnownIssue[];
}>;

/**
 * Runs operations through the CLI JSON route of one workspace, checks P1
 * after each write and P2 on everything that comes back.
 */
class Harness {
  failures: string[] = [];
  tolerated: string[] = [];
  seenKnown = new Set<string>();
  replayed = new Set<string>();
  operationsCalled = new Set<string>();
  replayCount = 0;
  /** How many printed commands, packages and offered actions were checked. */
  counts = { commands: 0, packages: 0, actions: 0 };
  /** Milliseconds spent in routes, in P1 checks and in P2 replays. */
  readonly spent = { routes: 0, p1: 0, replays: 0 };
  private readonly registry = ruleRegistry();
  private readonly routes: Map<string, string[]>;
  private readonly cli = cliCommands();
  private readonly packages = packageNames();
  private baseline: Map<string, Finding> | undefined;
  private stagedBefore = new Map<string, Finding>();

  constructor(
    readonly ws: ConsumerWorkspace,
    private readonly options: HarnessOptions,
    /** Prefix naming the seed in messages. */
    readonly seed: string,
  ) {
    this.routes = new Map(
      options.catalog.map((spec) => [spec.name, spec.cliName.split(" ")]),
    );
  }

  /** Name accepted for a catalog operation: kb_name or CLI name. */
  private routeOf(operation: string): string[] | undefined {
    const direct = this.routes.get(operation);
    if (direct) return direct;
    for (const spec of this.options.catalog)
      if (spec.cliName === operation) return spec.cliName.split(" ");
    return undefined;
  }

  private fail(label: string, message: string): void {
    const entry = `[${this.seed}] ${label}: ${message}`;
    const known = this.options.known.find((issue) =>
      entry.includes(issue.match),
    );
    if (known) {
      this.seenKnown.add(known.id);
      this.tolerated.push(`${known.id}: ${entry}`);
    } else this.failures.push(entry);
  }

  /** One call through the public CLI route; P2 runs on what comes back. */
  call(
    label: string,
    operation: string,
    input: Json | undefined,
    options: { replay?: boolean } = {},
  ): Json {
    const route = this.routeOf(operation);
    if (!route) throw new Error(`${label}: ${operation} is not in the catalog`);
    this.operationsCalled.add(operation);
    const started = Date.now();
    const result = this.ws.json(route, input);
    this.spent.routes += Date.now() - started;
    const replayStarted = Date.now();
    if (options.replay !== false)
      this.inspect(label, { operation, input, result });
    this.spent.replays += Date.now() - replayStarted;
    return result;
  }

  /**
   * A write through the public route, with P1: findings before and after, in
   * the full check and the staged gate.
   */
  write(
    label: string,
    operation: string,
    input: Json | (() => Json),
    options: {
      /** Further calls of the same documented flow, run before the checks. */
      followedBy?: ReadonlyArray<{ operation: string; input: Json }>;
      /** Edits made after the baseline commit and before the write. */
      prepare?: () => void;
      /** The write is expected to be refused (nothing is checked after). */
      refused?: boolean;
      /** Called with the result before the checks. */
      after?: (result: Json) => void;
      /**
       * Runs the write through a CLI command that is the operation's public
       * route when it is not a JSON route (kibi prove for kb_ingest_proof).
       * Its output is read as a result: status, and text to inspect.
       */
      exec?: () => Json;
    } = {},
  ): Json {
    this.ws.git("add", "-A");
    this.commitIfChanged(`before ${label}`);
    options.prepare?.();
    // What the preparation alone leaves for the staged gate to say.
    let stagedBefore = new Map<string, Finding>();
    if (options.prepare) {
      this.ws.git("add", "-A");
      stagedBefore = this.findingsOf(
        this.ws.kibi(["check", "--staged", "--format", "json"]).stdout,
      );
    }
    this.stagedBefore = stagedBefore;
    const before = options.prepare
      ? this.fullFindings()
      : (this.baseline ?? this.fullFindings());
    const result = options.exec
      ? this.executed(label, operation, options.exec)
      : this.call(
          label,
          operation,
          typeof input === "function" ? input() : input,
        );
    options.after?.(result);
    const status = String(result.status);
    if (status === "error") {
      if (!options.refused)
        this.fail(
          label,
          `${operation} was refused: ${JSON.stringify((result as Json).error).slice(0, 400)}`,
        );
      this.baseline = undefined;
      return result;
    }
    for (const next of options.followedBy ?? []) {
      const followed = this.call(
        `${label} then ${next.operation}`,
        next.operation,
        next.input,
      );
      if (followed.status === "error")
        this.fail(
          label,
          `${next.operation} of the same flow was refused: ${JSON.stringify(followed.error).slice(0, 400)}`,
        );
    }
    const checking = Date.now();
    this.checkAfterWrite(label, result, before);
    this.spent.p1 += Date.now() - checking;
    return result;
  }

  /** Report this harness's failures and tolerated findings through `owner`. */
  adopt(owner: Harness): this {
    this.failures = owner.failures;
    this.tolerated = owner.tolerated;
    this.seenKnown = owner.seenKnown;
    this.operationsCalled = owner.operationsCalled;
    this.counts = owner.counts;
    this.replayed = owner.replayed;
    return this;
  }

  /** The next write measures its own baseline (the workspace changed). */
  reset(): void {
    this.baseline = undefined;
  }

  /** P2 over text a command printed (doctor, status and the like). */
  inspectText(label: string, text: string): void {
    this.inspectStrings(label, [text], undefined);
  }

  private executed(label: string, operation: string, exec: () => Json): Json {
    this.operationsCalled.add(operation);
    const result = exec();
    this.inspectText(label, JSON.stringify(result));
    return result;
  }

  commitIfChanged(message: string): void {
    if (this.ws.git("status", "--porcelain") !== "")
      this.ws.git("commit", "-q", "-m", message);
  }

  fullFindings(): Map<string, Finding> {
    return this.findingsOf(this.ws.kibi(["check", "--format", "json"]).stdout);
  }

  private findingsOf(stdout: string): Map<string, Finding> {
    const findings = new Map<string, Finding>();
    let parsed: { structuredContent?: { violations?: Json[] } };
    try {
      parsed = JSON.parse(stdout);
    } catch {
      return findings;
    }
    for (const violation of parsed.structuredContent?.violations ?? []) {
      const finding = {
        rule: String(violation.rule ?? violation.id ?? "(unnamed)"),
        entityId: String(
          violation.entityId ?? violation.source ?? violation.file ?? "(none)",
        ),
        blocks: String(violation.blocks ?? ""),
        description: String(
          violation.description ??
            violation.message ??
            JSON.stringify(violation).slice(0, 300),
        ),
      };
      findings.set(`${finding.rule} ${finding.entityId}`, finding);
    }
    return findings;
  }

  /** `rule entityId` of each violation a write's own verdict lists. */
  private verdictKeys(result: Json): Set<string> | undefined {
    const verdict = (result.data as Json | null)?.verdict as
      | { violations?: Json[] }
      | undefined;
    if (!verdict) return undefined;
    return new Set(
      (verdict.violations ?? []).map(
        (violation) =>
          `${String(violation.rule)} ${String(violation.entityId)}`,
      ),
    );
  }

  /** Whether a finding is work the write itself pointed at. */
  private openWork(finding: Finding, result: Json): boolean {
    if (this.verdictKeys(result)?.has(`${finding.rule} ${finding.entityId}`))
      return true;
    const info = this.registry.get(finding.rule);
    // Proof, coverage and evidence rules close with tests and runs.
    if (info?.layer === "verification") return true;
    if (MODELLING_RULES.has(finding.rule)) {
      const text = JSON.stringify(result);
      return /kb_model|kb_suggest_predicates|modeled|modelled/.test(text);
    }
    return false;
  }

  private checkAfterWrite(
    label: string,
    result: Json,
    before: Map<string, Finding>,
  ): void {
    const after = this.fullFindings();
    this.baseline = after;
    for (const [key, finding] of after) {
      if (before.has(key)) continue;
      if (this.openWork(finding, result)) {
        this.tolerated.push(
          `[${this.seed}] ${label}: open work ${finding.rule} ${finding.entityId}`,
        );
        continue;
      }
      this.fail(
        label,
        `P1 full check: the write caused ${finding.rule} on ${finding.entityId}: ${finding.description.slice(0, 240)}`,
      );
    }
    this.ws.git("add", "-A");
    const staged = this.findingsOf(
      this.ws.kibi(["check", "--staged", "--format", "json"]).stdout,
    );
    for (const [key, finding] of staged) {
      if (this.stagedBefore.has(key) || this.openWork(finding, result))
        continue;
      this.fail(
        label,
        `P1 staged gate: the write caused ${finding.rule} on ${finding.entityId}: ${finding.description.slice(0, 240)}`,
      );
    }
    const told = this.verdictKeys(result);
    if (told) {
      const allowed = ((result.data as Json).verdict as Json).commitAllowed;
      for (const [key, finding] of staged) {
        if (this.registry.get(finding.rule)?.layer === "verification") continue;
        if (!told.has(key))
          this.fail(
            label,
            `P1 verdict: the write's own verdict (commitAllowed ${String(allowed)}) leaves out ${finding.rule} on ${finding.entityId}, which the staged gate reports`,
          );
      }
    }
    // The full check must not know of a finding the gate waves through.
    for (const [key, finding] of after) {
      if (before.has(key) || this.openWork(finding, result)) continue;
      // A finding that only blocks a merge is not the commit gate's business.
      if (finding.blocks !== "commit") continue;
      if (!staged.has(key))
        this.fail(
          label,
          `P1 gate parity: kibi check reports ${finding.rule} on ${finding.entityId} but the staged gate does not`,
        );
    }
  }

  /** P2 over one result. */
  inspect(
    label: string,
    call: { operation: string; input: Json | undefined; result: Json },
  ): void {
    const { result } = call;
    const originalCode = (result.error as Json | undefined)?.code as
      | string
      | undefined;
    const nextActions = nextActionsOf(result);
    for (const action of nextActions) {
      this.replayAction(
        `${label} nextAction ${action.operation}`,
        call,
        action.operation,
        action.input,
        originalCode,
      );
    }
    this.inspectStrings(label, stringsOf(result), call, originalCode);
  }

  private inspectStrings(
    label: string,
    strings: readonly string[],
    call: { operation: string; input: Json | undefined } | undefined,
    originalCode?: string,
  ): void {
    for (const text of strings) {
      for (const input of correctedInputs(text)) {
        const operation =
          /\b(kb_[a-z_]+)\b[^{]{0,40}$/.exec(
            text.slice(0, text.indexOf("{")),
          )?.[1] ??
          call?.operation ??
          "kb_upsert";
        this.replayAction(
          `${label} Corrected input`,
          call ?? { operation, input: undefined },
          operation,
          input,
          originalCode,
        );
      }
      for (const command of printedCommands(text)) {
        this.counts.commands++;
        this.replayCommand(`${label} printed command`, command, text);
      }
      for (const name of printedPackages(text)) {
        this.counts.packages++;
        if (!this.packages.has(name) && !/^(kibi|npm|bun|node)$/.test(name))
          this.fail(
            label,
            `P2 package: a text tells the reader to use ${name}, which is not a package of this repository`,
          );
      }
    }
  }

  private replayAction(
    label: string,
    origin: { operation: string; input: Json | undefined },
    operation: string,
    input: Json | undefined,
    originalCode: string | undefined,
  ): void {
    this.counts.actions++;
    // A step for the person, not a call.
    if (operation === "ask_person") return;
    // A kibi command named as the step: it must exist and run.
    if (/^kibi(?: |$)/.test(operation)) {
      this.replayCommand(label, operation, "");
      return;
    }
    const route = this.routeOf(operation);
    if (!route) {
      this.fail(
        label,
        `P2: names ${operation}, which is not an operation of the catalog`,
      );
      return;
    }
    // A step that names an operation and no input is guidance, not a call.
    if (input === undefined) return;
    const filled = fillPlaceholders(input) as Json | undefined;
    // A value only the caller has (an id, a kind) cannot be replayed.
    if (hasPlaceholder(filled)) return;
    const placeholders = hasPlaceholder(input);
    const key = JSON.stringify([operation, filled]);
    if (this.replayed.has(key)) return;
    this.replayed.add(key);
    this.replayCount++;
    const spec = this.options.catalog.find((entry) => entry.name === operation);
    const target = spec?.writes ? copyWorkspace(this.ws) : this.ws;
    try {
      const result = target.json(route, filled) as Json;
      if (result.status !== "error") return;
      const error = result.error as Json;
      const code = String(error.code);
      const detail = `${code}: ${String(error.message).slice(0, 300)}`;
      if (originalCode !== undefined && code === originalCode)
        this.fail(
          label,
          `P2: replay was refused with the same error as the call it answers (${detail})`,
        );
      else if (
        !placeholders &&
        operation === origin.operation &&
        originalCode !== undefined
      )
        this.fail(
          label,
          `P2: the retry of a refused call is refused again (${detail})`,
        );
      else if (!placeholders && /VALIDATION|INVALID|INPUT/.test(code))
        this.fail(
          label,
          `P2: the input it offers fails validation (${detail})`,
        );
    } finally {
      if (target !== this.ws) target.cleanup();
    }
  }

  private replayCommand(label: string, command: string, context: string): void {
    const words = shellWords(command.replace(/^(?:npx|bunx) /, ""));
    const [bin, name, second] = words;
    if (bin === "kibi-mcp") {
      if (!binNames().has("kibi-mcp"))
        this.fail(
          label,
          `P2: \`${command}\` names a command that does not exist`,
        );
      return;
    }
    if (bin !== "kibi" || name === undefined) return;
    if (name.startsWith("-")) return;
    if (!this.cli.has(name)) {
      this.fail(
        label,
        `P2: \`${command}\` names the kibi command ${name}, which does not exist`,
      );
      return;
    }
    const nested = subcommands(name);
    if (
      nested.size > 0 &&
      second &&
      !second.startsWith("-") &&
      !/[<>]/.test(second) &&
      !nested.has(second)
    )
      this.fail(
        label,
        `P2: \`${command}\` names ${name} ${second}, which does not exist`,
      );
    if (/[<>]/.test(command) || this.replayed.has(command)) return;
    this.replayed.add(command);
    this.replayCount++;
    const target = copyWorkspace(this.ws);
    try {
      const run = target.kibi(words.slice(1));
      const output = `${run.stdout}\n${run.stderr}`;
      if (
        run.status !== 0 &&
        /unknown (?:command|option)|too many arguments|missing required|required option|Did you mean/i.test(
          output,
        )
      )
        this.fail(
          label,
          `P2: \`${command}\` is not a valid call: ${output.trim().split("\n")[0]}`,
        );
      else if (
        run.status !== 0 &&
        output.includes(command) &&
        context.includes(command) &&
        output.split("\n")[0] === context.split("\n")[0]
      )
        this.fail(
          label,
          `P2: \`${command}\` prints the same instruction again`,
        );
    } finally {
      target.cleanup();
    }
  }
}

/**
 * Self-consistency: what Kibi writes and what it says is run against Kibi.
 *
 * Every operation of the catalog is driven through its public CLI route from
 * a seed workspace, and two properties are checked without any per-operation
 * code (the harness is the first half of this file):
 *
 * - P1: after a successful write, `kibi check` and the staged gate report no
 *   finding the write itself caused.
 * - P2: every `nextActions[].input`, "Corrected input" and printed command a
 *   result carries is executed in the state that produced it, is not refused
 *   with the error it answers, and names only commands and packages that
 *   exist.
 *
 * The operations come from the catalog. A write operation without a scenario
 * below fails the suite, so a new one cannot ship unchecked. The seed
 * deliberately differs from the repository's own habits: a requirement's file
 * name is not its id, and one requirement is firm.
 */

/**
 * Defects of develop the harness found. They are tolerated here, printed on
 * every run, and the suite fails when one stops reproducing so the entry is
 * removed with its fix. Do not add an entry for anything but a bug.
 */
const KNOWN_ISSUES: readonly KnownIssue[] = [
  {
    id: "upsert-supersede-lacks-why-section",
    match:
      "upsert replacement retry: P1 full check: the write caused supersedes-reason-missing",
    finding:
      "kb_upsert with a supersedes link and the documented why field (the retry the refusal itself offers) writes a requirement whose body has a Context section and no '## Why this changed'; kibi check reports supersedes-reason-missing and the staged gate says nothing.",
  },
  {
    id: "upsert-supersede-dropsReason-lacks-why-section",
    match:
      "upsert replacement with dropsReason: P1 full check: the write caused supersedes-reason-missing",
    finding:
      "kb_upsert with a supersedes link, dropsReason and why writes a requirement without '## Why this changed'; kibi check reports supersedes-reason-missing.",
  },
  {
    id: "record-supersede-leaves-old-open",
    match:
      "record replacement dropping a reason: P1 full check: the write caused superseded-requirement-open",
    finding:
      "kb_record with supersedes and dropsReason leaves the replaced requirement open (superseded-requirement-open) and no nextAction closes it.",
  },
  {
    id: "record-supersede-lacks-why-section",
    match:
      "record replacement dropping a reason: P1 full check: the write caused supersedes-reason-missing",
    finding:
      "kb_record with supersedes writes the new requirement without a '## Why this changed' section; kibi check reports supersedes-reason-missing.",
  },
  {
    id: "supersede-accepts-short-why-with-dropsReason",
    match:
      "supersede firm apply: P1 full check: the write caused supersedes-reason-missing",
    finding:
      "kb_supersede with dropsReason accepts a why of 11 words although the schema says at least 12; kibi check then reports supersedes-reason-missing on the new requirement.",
  },
];

const SPECS = listSpecs();
const catalog = SPECS.map((spec) => ({
  name: spec.name,
  cliName: spec.cliName,
  writes: (spec.declaredEffects ?? []).some(
    (effect) => effect.mutability === "write",
  ),
  readOnlyEffects: !spec.effects.some((effect) => effect.endsWith("write")),
}));

/** Operations the scenarios below drive as writes (see `scenario`). */
const SCENARIO_OPERATIONS = new Set<string>();
function scenario(operation: string): void {
  SCENARIO_OPERATIONS.add(operation);
}

const PROOF_COMMAND = `import { writeFileSync } from "node:fs";
const selected = JSON.parse(process.env.KIBI_PROOF_TEST_IDS ?? "[]");
const tests = selected.map((testId) => ({
  test_id: testId,
  outcome: "passed",
  steps: [{ step_index: 1, command: ["node", "scripts/proof.mjs", testId], outcome: "passed", exit_code: 0 }],
}));
const reportPath = process.env.KIBI_PROOF_TEST_REPORT;
if (reportPath) writeFileSync(reportPath, JSON.stringify({ version: "kibi.proof-test-report.v1", tests }));
process.exit(0);
`;

const INTAKE = `export function acceptMail(sender: string): boolean {
  return sender.endsWith("@example.org");
}

export function rejectForwarded(subject: string): boolean {
  return subject.startsWith("Fwd:");
}
`;
const LEDGER = `export function retainLedger(years: number): number {
  return Math.max(years, 7);
}

export function exportLedger(rows: number[]): string {
  return rows.join(",");
}
`;

const WHY_SENDERS =
  "Forged mail reached the archive last quarter and the cleanup took a week of the support team.";
const WHY_NARROW =
  "Forwarded mail kept slipping through the sender check, so the owners asked for a stricter rule.";

let ws: ConsumerWorkspace;
let h: Harness;

function succeedsWith(result: Json): Json {
  return result.data as Json;
}

beforeAll(() => {
  ws = createConsumerWorkspace("kibi-self-consistency-");
  ws.write("src/intake.ts", INTAKE);
  ws.write("src/ledger.ts", LEDGER);
  ws.write(
    ".kb/proof/integrations.json",
    `${JSON.stringify(
      {
        version: "kibi.proof-integration.v1",
        integrations: [
          {
            id: "seed-proof",
            producer: "command",
            command: ["node", "scripts/proof.mjs"],
            targets: ["default"],
          },
        ],
      },
      null,
      2,
    )}\n`,
  );
  ws.write("scripts/proof.mjs", PROOF_COMMAND);
  ws.write(
    ".kibi/impact-policy.json",
    `${JSON.stringify(
      {
        contractVersion: "kibi.impact-policy.v1",
        id: "review-policy",
        version: "1",
        allowUnsupportedReview: true,
        allowedPartial: [],
        notApplicablePaths: [],
      },
      null,
      2,
    )}\n`,
  );
  ws.write(".kb/facts/FACT-QUOTA-SUBJECT.md", QUOTA_SUBJECT);
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", "seed");
  ws.sync();
  h = new Harness(ws, { catalog, known: KNOWN_ISSUES }, "ledger");
}, 300_000);

afterAll(() => ws?.cleanup());

/** The failures of the steps so far, as one assertion with the whole list. */
function expectClean(): void {
  const failures = h.failures.splice(0);
  expect(failures.join("\n\n") || "no failures").toBe("no failures");
}

function requirementInput(
  id: string,
  statement: string,
  why: string,
  extra: Json = {},
  properties: Json = {},
): Json {
  return {
    type: "req",
    id,
    properties: {
      title: statement.replace(/\.$/, ""),
      status: "open",
      origin: { kind: "agent", ref: "Team chat" },
      ...properties,
    },
    document: { body: `${statement}\n` },
    why,
    ...extra,
  };
}

function moveToOddStem(id: string, stem: string): void {
  // A written file is committed before it moves, as a person would.
  ws.git("add", "-A");
  h.commitIfChanged(`before moving ${id}`);
  ws.git("mv", `.kb/requirements/${id}.md`, `.kb/requirements/${stem}.md`);
  ws.sync();
  h.reset();
}

describe("the operation catalog is covered", () => {
  test("every write operation has a scenario (checked at the end)", () => {
    expect(catalog.filter((spec) => spec.writes).length).toBeGreaterThan(5);
  });
});

describe("kb_upsert", () => {
  test("a new requirement with its reason", () => {
    scenario("kb_upsert");
    h.write(
      "upsert new requirement",
      "kb_upsert",
      requirementInput(
        "REQ-intake-allowed-senders",
        "Intake mail is accepted only from allowed senders.",
        WHY_SENDERS,
      ),
    );
    expectClean();
  }, 300_000);

  test("a requirement whose file name is not its id", () => {
    h.write(
      "upsert firm requirement",
      "kb_upsert",
      requirementInput(
        "REQ-ledger-retention",
        "Ledger rows are retained for at least seven years.",
        "Auditors need seven years of ledger history, the owner said in the review.",
        {},
        {
          firmness: "firm",
          origin: {
            kind: "human",
            ref: "keep the ledger for seven years, the auditors insist",
          },
        },
      ),
    );
    moveToOddStem("REQ-ledger-retention", "ledger-seven-year-rule");
    h.write("update requirement under an odd file name", "kb_upsert", {
      type: "req",
      id: "REQ-ledger-retention",
      properties: { tags: ["retention"] },
    });
    expectClean();
  }, 300_000);

  test("a scenario, a test with a proof contract, and link-only writes", () => {
    h.write("upsert scenario and test", "kb_upsert", {
      type: "scenario",
      id: "SCEN-intake-forged-mail",
      properties: {
        title: "Forged mail is turned away at intake",
        status: "active",
        priority: "must",
        expects: "success",
      },
      document: {
        body: "Given mail from a sender outside the allowed list, when it reaches intake, then it is refused.\n",
      },
    });
    h.write("upsert test with proof contract", "kb_upsert", {
      type: "test",
      id: "TEST-intake-forged-mail",
      properties: {
        title: "Intake refuses forged mail",
        status: "passing",
        verification_scope: "end_to_end",
        verification_perspective: "consumer",
        proof_contract: {
          version: "kibi.proof-contract.v1",
          integration: "seed-proof",
          required_proofs: [
            { symbol_id: "SYM-intake-forged-proof", target: "default" },
          ],
          success_policy: "all_required_first_attempt",
        },
      },
      document: {
        body: "Sends mail from an outside sender through intake and records a receipt that it was refused.\n",
      },
    });
    h.write("upsert link only", "kb_upsert", {
      type: "scenario",
      id: "SCEN-intake-forged-mail",
      relationships: [
        {
          type: "verified_by",
          from: "SCEN-intake-forged-mail",
          to: "TEST-intake-forged-mail",
        },
      ],
    });
    h.write("upsert link requirement to scenario", "kb_upsert", {
      type: "req",
      id: "REQ-intake-allowed-senders",
      relationships: [
        {
          type: "specified_by",
          from: "REQ-intake-allowed-senders",
          to: "SCEN-intake-forged-mail",
        },
      ],
    });
    expectClean();
  }, 300_000);

  test("a replacement through upsert: refused without the reason, then the retry", () => {
    const input = requirementInput(
      "REQ-intake-no-forwarded",
      "Intake mail is accepted only from allowed senders and never when forwarded.",
      WHY_NARROW,
      {
        relationships: [
          {
            type: "supersedes",
            from: "REQ-intake-no-forwarded",
            to: "REQ-intake-allowed-senders",
          },
        ],
      },
    );
    const refused = h.write(
      "upsert replacement without old reason",
      "kb_upsert",
      input,
      {
        refused: true,
      },
    );
    expect(refused.status, JSON.stringify(refused)).toBe("error");
    const retry = (refused.nextActions as Array<{ input: Json }>)[0]?.input;
    expect(retry, JSON.stringify(refused)).toBeDefined();
    // The documented flow: the replacement, then the old requirement closed.
    h.write("upsert replacement retry", "kb_upsert", retry as Json, {
      followedBy: [
        {
          operation: "kb_upsert",
          input: {
            type: "req",
            id: "REQ-intake-allowed-senders",
            properties: { status: "closed" },
          },
        },
      ],
    });
    expectClean();
  }, 300_000);

  test("a replacement that drops the reason on the person's words", () => {
    h.write(
      "upsert requirement to be dropped",
      "kb_upsert",
      requirementInput(
        "REQ-intake-subject-lines",
        "Intake rejects mail whose subject line is empty.",
        "Empty subjects made the archive search useless for the support team, owners said.",
      ),
    );
    h.write(
      "upsert replacement with dropsReason",
      "kb_upsert",
      requirementInput(
        "REQ-intake-subject-lines-lenient",
        "Intake accepts mail with an empty subject line and files it under no subject.",
        "Support now searches by sender, so an empty subject no longer matters to them.",
        {
          dropsReason:
            "the subject search reason is gone, support searches by sender now",
          relationships: [
            {
              type: "supersedes",
              from: "REQ-intake-subject-lines-lenient",
              to: "REQ-intake-subject-lines",
            },
          ],
        },
        {
          origin: {
            kind: "human",
            ref: "the subject search reason is gone, support searches by sender now",
          },
        },
      ),
      {
        followedBy: [
          {
            operation: "kb_upsert",
            input: {
              type: "req",
              id: "REQ-intake-subject-lines",
              properties: { status: "closed" },
            },
          },
        ],
      },
    );
    expectClean();
  }, 300_000);

  test("a misplaced reason is refused with an input that works", () => {
    const refused = h.write(
      "upsert reason inside properties",
      "kb_upsert",
      requirementInput(
        "REQ-intake-empty-sender",
        "Intake rejects mail whose sender is empty.",
        WHY_SENDERS,
        { why: undefined },
        { why: WHY_SENDERS },
      ),
      { refused: true },
    );
    void refused;
    expectClean();
  }, 300_000);

  test("planned facts with documents, as kb_model returns them", () => {
    scenario("kb_upsert");
    const model = h.call("model requirement", "kb_model", {
      mode: "requirement",
      text: "A client may make at most 100 calls per window.",
      subjectKey: "client.call_quota",
      propertyKey: "remaining",
      operator: "lte",
      value: 100,
      confidence: 0.9,
      requirementId: "REQ-quota-cap",
    });
    const plan = (succeedsWith(model).applyPlan as Json[]) ?? [];
    expect(plan.length).toBeGreaterThan(1);
    const last = plan[plan.length - 1] as Json;
    const facts = plan.slice(0, -1).map((entry) => ({
      ...entry,
      document: {
        body: "A property of the client call quota the requirement constrains.\n",
      },
    }));
    h.write("upsert with plannedFacts documents", "kb_upsert", {
      ...last,
      why: "Gateway capacity is shared, so the owners capped the calls a client may make.",
      plannedFacts: facts,
    });
    expectClean();
  }, 300_000);
});

describe("kb_record", () => {
  test("a default rule, a firm rule, a replacement with dropsReason", () => {
    scenario("kb_record");
    h.write("record agent rule with code", "kb_record", {
      statement: "Forwarded mail must be rejected at intake.",
      why: WHY_NARROW,
      saidBy: "agent",
      code: [{ file: "src/intake.ts", symbol: "rejectForwarded" }],
    });
    const firm = h.write("record firm rule", "kb_record", {
      statement: "Ledger exports must list every row exactly once.",
      why: "Auditors reconcile the export against the database row by row.",
      saidBy: "user",
      quote: "every row exactly once, auditors reconcile the export",
      code: [{ file: "src/ledger.ts", symbol: "exportLedger" }],
    });
    const recorded = (succeedsWith(firm).id as string) ?? "";
    expect(recorded).toMatch(/^REQ-/);
    h.write("record replacement dropping a reason", "kb_record", {
      statement:
        "Ledger exports must list every row once and sort them by date.",
      why: "Auditors read the export top to bottom, so the order matters to them.",
      saidBy: "user",
      quote:
        "sort by date, and the old reason is gone since we reconcile elsewhere",
      supersedes: [recorded],
      dropsReason: "the old reason is gone since we reconcile elsewhere",
      code: [{ file: "src/ledger.ts", symbol: "exportLedger" }],
    });
    expectClean();
  }, 300_000);

  test("a reason sent inside properties", () => {
    const refused = h.write(
      "record reason inside properties",
      "kb_record",
      {
        statement: "Intake must log every refused sender.",
        properties: { why: WHY_SENDERS },
        saidBy: "agent",
        code: [{ file: "src/intake.ts", symbol: "acceptMail" }],
      },
      { refused: true },
    );
    void refused;
    expectClean();
  }, 300_000);
});

describe("kb_supersede", () => {
  test("a default requirement, in two calls", () => {
    scenario("kb_supersede");
    const input: Json = {
      from: "REQ-intake-no-forwarded",
      to: "REQ-intake-no-forwarded-or-bulk",
      statement:
        "Intake mail is accepted only from allowed senders and never when forwarded or bulk.",
      why: "Bulk mail from allowed senders flooded the archive, so the owners extended the rule to it.",
      origin: { kind: "agent", ref: "Team chat" },
    };
    const plan = h.call("supersede plan", "kb_supersede", input);
    const planned = succeedsWith(plan);
    expect(planned.outcome, JSON.stringify(plan)).toBe("plan_returned");
    h.write("supersede apply", "kb_supersede", {
      ...input,
      approvedPlanHash: planned.planHash,
    });
    expectClean();
  }, 300_000);

  test("a firm requirement under an odd file name, with the reason dropped and the firmness kept", () => {
    const input: Json = {
      from: "REQ-ledger-retention",
      to: "REQ-ledger-retention-twelve",
      statement: "Ledger rows are retained for at least twelve years.",
      why: "The regulator raised the retention period to twelve years for ledgers.",
      origin: {
        kind: "human",
        ref: "seven years no longer applies, the regulator now wants twelve",
      },
      dropsReason:
        "seven years no longer applies, the regulator now wants twelve",
      firmness: "firm",
    };
    const planned = succeedsWith(
      h.call("supersede firm plan", "kb_supersede", input),
    );
    h.write("supersede firm apply", "kb_supersede", {
      ...input,
      approvedPlanHash: planned.planHash,
    });
    expectClean();
  }, 300_000);

  test("a supersede that carries planned facts with documents", () => {
    const model = h.call("model requirement for supersede", "kb_model", {
      mode: "requirement",
      text: "A client may make at most 50 calls per window.",
      subjectKey: "client.call_quota",
      propertyKey: "remaining",
      operator: "lte",
      value: 50,
      confidence: 0.9,
      requirementId: "REQ-quota-cap-fifty",
    });
    const plan = (succeedsWith(model).applyPlan as Json[]) ?? [];
    const facts = plan.slice(0, -1).map((entry) => ({
      ...entry,
      document: { body: "A property of the client call quota.\n" },
    }));
    const input: Json = {
      from: "REQ-quota-cap",
      to: "REQ-quota-cap-fifty",
      statement: "A client may make at most 50 calls per window.",
      why: "Gateway load rose after launch, so the owners halved the calls a client may make.",
      origin: { kind: "agent", ref: "Team chat" },
      plannedFacts: facts,
    };
    const planned = succeedsWith(
      h.call("supersede planned facts plan", "kb_supersede", input),
    );
    h.write("supersede planned facts apply", "kb_supersede", {
      ...input,
      approvedPlanHash: planned.planHash,
    });
    expectClean();
  }, 300_000);
});

describe("kb_delete and kb_apply_plan", () => {
  test("a relationship, an authored entity through its plan, and a requirement", () => {
    scenario("kb_delete");
    scenario("kb_apply_plan");
    h.write("delete relationship", "kb_delete", {
      relationships: [
        {
          type: "specified_by",
          from: "REQ-intake-allowed-senders",
          to: "SCEN-intake-forged-mail",
        },
      ],
    });
    const deletion = h.call("delete authored scenario", "kb_delete", {
      ids: ["SCEN-intake-forged-mail"],
    });
    const data = succeedsWith(deletion);
    if (data.outcome === "plan_returned") {
      const next = (
        deletion.nextActions as Array<{ operation: string; input: Json }>
      )[0];
      expect(next?.operation).toBe("kb_apply_plan");
      h.write("apply deletion plan", "kb_apply_plan", next?.input as Json);
    }
    h.call("delete requirement", "kb_delete", {
      ids: ["REQ-intake-allowed-senders"],
    });
    expectClean();
  }, 300_000);

  test("a compiled intent", () => {
    const plan = succeedsWith(
      h.call("compile intent", "kb_compile_intent", {
        intent: "Checkout may happen only when the cart total is positive.",
        mode: "create",
        requirementId: "REQ-checkout-positive-total",
        context:
          "Seed rule for the self-consistency suite: checkout needs a positive cart total; no further reason is stated.",
        scenarioDrafts: [
          {
            id: "SCEN-checkout-free-order",
            title: "A fully discounted order is refused at checkout",
            body: "A customer applies a full discount so the cart total falls to zero and tries to check out, which the rule must refuse.",
          },
        ],
        testDrafts: [
          {
            id: "TEST-checkout-free-order",
            title: "Verify: a fully discounted order is refused",
            body: "Submits the zero total order through checkout and asserts it is refused.",
            scenarioIds: ["SCEN-checkout-free-order"],
          },
        ],
      }),
    );
    expect(plan.status).toBe("ready");
    h.write("apply compiled plan", "kb_apply_plan", {
      plan,
      approvedPlanHash: plan.planHash,
    });
    expectClean();
  }, 300_000);
});

describe("kb_ingest_proof", () => {
  test("a proof run through kibi prove", () => {
    scenario("kb_ingest_proof");
    // `kibi prove` is the documented producer of kb_ingest_proof input and
    // its public route: it runs the integration and ingests the artifact.
    h.write(
      "prove ingests the artifact",
      "kb_ingest_proof",
      {},
      {
        exec: () => {
          const run = ws.kibi([
            "prove",
            "--requirement",
            "REQ-intake-no-forwarded-or-bulk",
          ]);
          return {
            status: run.status === 0 ? "success" : "error",
            error: { code: "PROVE_FAILED", message: run.stderr || run.stdout },
            output: `${run.stdout}\n${run.stderr}`,
          };
        },
      },
    );
    expectClean();
  }, 300_000);
});

describe("kb_review_firm_edit and kb_author_impact_review", () => {
  test("a verdict on an edit of firm code", () => {
    scenario("kb_review_firm_edit");
    const statement = "Ledger retention is at least seven years.";
    const firmId = (
      succeedsWith(
        h.write("record firm rule on the retention code", "kb_record", {
          statement,
          why: "Auditors need the ledger for seven years, the owner said in the review.",
          saidBy: "user",
          quote: "retention is at least seven years, auditors insist",
          code: [{ file: "src/ledger.ts", symbol: "retainLedger" }],
        }),
      ) as Json
    ).id as string;
    expect(firmId).toMatch(/^REQ-/);
    h.write(
      "review firm edit",
      "kb_review_firm_edit",
      {
        reviews: [
          {
            requirementId: firmId,
            sourceFile: "src/ledger.ts",
            symbol: "retainLedger",
            verdict: "keeps",
            note: "The floor is written another way; still seven years at least.",
            statementVersion: firmEditStatementVersion(statement),
          },
        ],
      },
      {
        prepare: () => {
          ws.write(
            "src/ledger.ts",
            LEDGER.replace("Math.max(years, 7)", "Math.max(7, years)"),
          );
          ws.git("add", "src/ledger.ts");
        },
      },
    );
    expectClean();
  }, 300_000);

  test("an impact review of the staged snapshot", () => {
    scenario("kb_author_impact_review");
    h.write(
      "author impact review",
      "kb_author_impact_review",
      () => {
        const prepared = h.call(
          "prepare impact review",
          "kb_prepare_impact_review",
          { scope: { kind: "staged" } },
        );
        const fingerprint = (
          ((prepared.data as Json | null)?.recordHeaders as Json | undefined)
            ?.scope as Json | undefined
        )?.fingerprint;
        expect(
          fingerprint,
          JSON.stringify(prepared).slice(0, 600),
        ).toBeString();
        return {
          scope: { kind: "staged" },
          scopeFingerprint: fingerprint,
          reviewer: { id: "self-consistency" },
          files: [
            {
              path: "src/notes.ts",
              decision: {
                kind: "no_impact",
                reason: "A constant was added.",
                rationale: "No requirement is scoped to the file.",
              },
            },
          ],
        };
      },
      {
        prepare: () => {
          ws.write("src/notes.ts", "// A note the impact review decides on.\n");
          ws.git("add", "-A");
        },
      },
    );
    expectClean();
  }, 300_000);
});

describe("refusals of every operation", () => {
  test("empty and unknown input, and what the refusal offers", () => {
    for (const spec of SPECS) {
      // The one operation that reaches out of the machine.
      if (spec.effects.includes("network-read")) continue;
      h.call(`${spec.name} refusal`, spec.name, {});
    }
    expectClean();
  }, 300_000);
});

/** Text and JSON every read route of a workspace prints, run through P2. */
function readRoutes(harness: Harness, label: string): void {
  for (const args of [
    ["status"],
    ["check"],
    ["sync"],
    ["doctor"],
    ["migrate", "--yes"],
  ]) {
    const run = harness.ws.kibi(args);
    harness.inspectText(
      `${label} kibi ${args.join(" ")}`,
      `${run.stdout}\n${run.stderr}`,
    );
  }
  for (const [operation, input] of [
    ["kb_status", {}],
    ["kb_search", { query: "which rule governs intake of mail" }],
  ] as const)
    harness.call(`${label} ${operation}`, operation, input);
}

describe("fixes printed for an upgraded and a quarantined workspace", () => {
  const roots: ConsumerWorkspace[] = [];
  afterAll(() => {
    for (const workspace of roots) workspace.cleanup();
  });

  for (const [file, scenarioName] of [
    ["0.19.0.json", "legacy-committed"],
    ["2.47.1.json", "untracked-authored"],
  ] as const) {
    test(`a knowledge base written by ${file}, scenario ${scenarioName}`, () => {
      const corpus = parseCorpusFile(
        readFileSync(
          path.resolve(import.meta.dir, "../fixtures/upgrade-corpus", file),
          "utf8",
        ),
      );
      const root = realpathSync(
        mkdtempSync(path.join(os.tmpdir(), "kibi-self-consistency-upgrade-")),
      );
      restoreScenario(corpus, scenarioName, root);
      const upgraded = consumerWorkspaceAt(root);
      roots.push(upgraded);
      readRoutes(
        new Harness(
          upgraded,
          { catalog, known: KNOWN_ISSUES },
          `upgrade ${file}`,
        ).adopt(h),
        `${file}/${scenarioName}`,
      );
      expectClean();
    }, 300_000);
  }

  test("a source with invalid front matter is quarantined", () => {
    const quarantined = createConsumerWorkspace(
      "kibi-self-consistency-quarantine-",
    );
    roots.push(quarantined);
    quarantined.write("src/intake.ts", INTAKE);
    quarantined.write(
      ".kb/requirements/REQ-intake-broken.md",
      "---\nid: REQ-intake-broken\ntitle: [unclosed\nstatus: open\n---\nIntake mail is accepted only from allowed senders.\n",
    );
    quarantined.git("add", "-A");
    readRoutes(
      new Harness(
        quarantined,
        { catalog, known: KNOWN_ISSUES },
        "quarantine",
      ).adopt(h),
      "quarantine",
    );
    expectClean();
  }, 300_000);
});

describe("the detectors detect", () => {
  test("a command, a package and an operation that do not exist are reported", () => {
    const probe = new Harness(ws, { catalog, known: [] }, "detectors");
    probe.inspectText(
      "text",
      "Run `kibi frobnicate --now`, or `npm i -g kibi-mcp`, or `kibi supersede --nope-not-a-subcommand`.",
    );
    probe.inspect("result", {
      operation: "kb_check",
      input: {},
      result: {
        status: "success",
        nextActions: [
          { operation: "kb_does_not_exist", input: { a: 1 }, required: true },
        ],
      },
    });
    const text = probe.failures.join("\n");
    expect(text).toContain("names the kibi command frobnicate");
    expect(text).toContain("kibi-mcp, which is not a package");
    expect(text).toContain("kb_does_not_exist, which is not an operation");
  });
});

describe("printed text names things that exist", () => {
  test("install and run instructions in the product's own source", () => {
    const known = packageNames();
    const problems: string[] = [];
    const walk = (directory: string): void => {
      for (const name of readdirSync(directory)) {
        if (["node_modules", "dist", "tests", "build"].includes(name)) continue;
        const file = path.join(directory, name);
        if (statSync(file).isDirectory()) walk(file);
        else if (/\.(?:ts|md)$/.test(name) && !/\.test\./.test(name)) {
          for (const pkg of printedPackages(readFileSync(file, "utf8")))
            if (
              !known.has(pkg) &&
              !/^(kibi|npm|bun|node|tsx|typescript|and|cache|install|add)$/.test(
                pkg,
              )
            )
              problems.push(`${path.relative(process.cwd(), file)}: ${pkg}`);
        }
      }
    };
    walk(path.resolve(import.meta.dir, "../../src"));
    expect(problems.join("\n") || "none").toBe("none");
  });
});

describe("the harness closes its own loop", () => {
  test("every write operation had a scenario and ran", () => {
    const writes = catalog
      .filter((spec) => spec.writes)
      .map((spec) => spec.name);
    const uncovered = writes.filter(
      (name) => !SCENARIO_OPERATIONS.has(name) || !h.operationsCalled.has(name),
    );
    expect(
      uncovered,
      `write operations without a scenario: ${uncovered.join(", ")}`,
    ).toEqual([]);
  });

  test("known issues are printed and still reproduce", () => {
    for (const line of h.tolerated) console.log(`tolerated: ${line}`);
    console.log(
      `self-consistency: ${h.operationsCalled.size} operations called, ${h.counts.actions} offered actions, ${h.counts.commands} printed commands and ${h.counts.packages} printed package names checked, ${h.replayCount} replays, ${KNOWN_ISSUES.length} known issues; ms in routes ${h.spent.routes}, P1 ${h.spent.p1}, replays ${h.spent.replays}`,
    );
    const stale = KNOWN_ISSUES.filter((issue) => !h.seenKnown.has(issue.id));
    expect(stale.map((issue) => issue.id)).toEqual([]);
  });
});
