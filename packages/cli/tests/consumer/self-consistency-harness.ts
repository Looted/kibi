import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { listSpecs } from "../../src/public/operations/catalog.js";
import {
  PATH_FORMS,
  type PathForm,
  moveToOddStems,
  outsideOf,
  pathPropertiesOf,
  recordDifferences,
  recordsOf,
  rewritePaths,
  spell,
} from "./self-consistency-variations.js";
import { type ConsumerWorkspace, type Json, KIBI_CLI } from "./workspace.js";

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

export const REPO_ROOT = path.resolve(import.meta.dir, "../../../..");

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
export function packageNames(): ReadonlySet<string> {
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
export function printedPackages(text: string): string[] {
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

/** Where two texts first differ, with the text around it from each. */
function firstDifference(left: string, right: string): string {
  let at = 0;
  while (at < left.length && left[at] === right[at]) at++;
  const around = (text: string) =>
    JSON.stringify(text.slice(Math.max(0, at - 60), at + 120));
  return `at ${at}: ${around(left)} against ${around(right)}`;
}

/** One operation of the catalog, as the harness reads it. */
export type CatalogEntry = Readonly<{
  name: string;
  cliName: string;
  writes: boolean;
  readOnlyEffects: boolean;
  /** Names of the properties its input schema declares for a file path. */
  pathProperties: readonly string[];
}>;

/** The operations of the operation catalog. */
export const catalog: readonly CatalogEntry[] = listSpecs().map((spec) => ({
  name: spec.name,
  cliName: spec.cliName,
  writes: (spec.declaredEffects ?? []).some(
    (effect) => effect.mutability === "write",
  ),
  readOnlyEffects: !spec.effects.some((effect) => effect.endsWith("write")),
  pathProperties: pathPropertiesOf(spec.businessInputSchema),
}));

/** The points of the workspace the harness moves off the conventional one. */
export type Variation = Readonly<{
  /**
   * Before each write, every authored document named after its id moves to a
   * name that is not (lower-cased, a slug, or in nested lane sub-folders).
   */
  oddStems?: boolean;
  /**
   * Every path in an input is sent as `./x`, with backslashes or as an
   * absolute path inside the workspace, in turn; the same write is also run
   * with the plain path (its records must be the same) and with an absolute
   * path outside the workspace (it must be refused, writing nothing).
   */
  pathForms?: boolean;
}>;

/**
 * Path properties that refuse an absolute path even when it is inside the
 * workspace, with the rule that says so: they are asked for in the plain
 * workspace-relative form only, so a spelling the harness sends for them
 * skips `absolute`, and the harness checks they still refuse it.
 */
export const ABSOLUTE_PATH_REFUSED: ReadonlyMap<string, string> = new Map([
  [
    "kb_upsert properties.sourceFile",
    "REQ-symbol-sourcefile-workspace-confinement: a symbol's sourceFile must be a workspace-relative path and absolute paths are refused",
  ],
  [
    "kb_upsert properties.proof_contract.witness.path",
    "a proof's witness is a workspace-relative path, as a symbol's sourceFile is",
  ],
  [
    "kb_upsert properties.proof_bindings[].source_file",
    "a proof binding's source file is a workspace-relative path, as a symbol's sourceFile is",
  ],
]);

export type HarnessOptions = Readonly<{
  /** Operations of the catalog: name, CLI route words, whether it writes. */
  catalog: readonly CatalogEntry[];
  variation?: Variation;
}>;

/** What a write step may carry besides its input. */
export type WriteOptions = {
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
};

/**
 * Runs operations through the CLI JSON route of one workspace, checks P1
 * after each write and P2 on everything that comes back.
 */
export class Harness {
  failures: string[] = [];
  tolerated: string[] = [];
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
  /** `operation property` pairs a path was sent in a spelling for. */
  pathsSpelled = new Set<string>();
  /** How many writes were compared with their plain and outside spellings. */
  spellingChecks = 0;
  private readonly spellingsSeen = new Set<string>();
  private readonly stemTurn = { next: 0 };
  private formTurn = 0;
  private inWrite = false;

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
    this.failures.push(entry);
  }

  /** One call through the public CLI route; P2 runs on what comes back. */
  call(
    label: string,
    operation: string,
    input: Json | undefined,
    options: { replay?: boolean; spelled?: boolean } = {},
  ): Json {
    const route = this.routeOf(operation);
    if (!route) throw new Error(`${label}: ${operation} is not in the catalog`);
    this.operationsCalled.add(operation);
    if (!this.inWrite) this.relocate();
    // A caller that spelled the paths itself (a write) says so.
    const sent =
      options.spelled === true ? input : this.spelled(operation, input).input;
    const started = Date.now();
    const result = this.ws.json(route, sent);
    this.spent.routes += Date.now() - started;
    const replayStarted = Date.now();
    if (options.replay !== false)
      this.inspect(label, { operation, input: sent, result });
    this.spent.replays += Date.now() - replayStarted;
    return result;
  }

  /**
   * The variation's odd file names: what the earlier writes left is
   * committed, as a person would, and then moved.
   */
  private relocate(): void {
    if (!this.options.variation?.oddStems) return;
    this.ws.git("add", "-A");
    this.commitIfChanged("before moving documents");
    moveToOddStems(this.ws, this.stemTurn);
  }

  /**
   * A write through the public route, with P1: findings before and after, in
   * the full check and the staged gate.
   */
  write(
    label: string,
    operation: string,
    input: Json | (() => Json),
    options: WriteOptions = {},
  ): Json {
    this.relocate();
    this.inWrite = true;
    try {
      return this.writeInPlace(label, operation, input, options);
    } finally {
      this.inWrite = false;
    }
  }

  private writeInPlace(
    label: string,
    operation: string,
    input: Json | (() => Json),
    options: WriteOptions = {},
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
    let result: Json;
    if (options.exec) result = this.executed(label, operation, options.exec);
    else {
      const plain = typeof input === "function" ? input() : input;
      const spelling = this.spelled(operation, plain);
      const compare =
        spelling.form === undefined
          ? undefined
          : this.compareSpellings(
              label,
              operation,
              plain,
              spelling.form,
              spelling.pairs,
              spelling.names,
            );
      result = this.call(label, operation, spelling.input, { spelled: true });
      compare?.(result);
    }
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

  /**
   * `input` with every path in it spelled in the next form of the turn
   * (when the variation asks for it and the operation takes a path), and the
   * form used.
   */
  private spelled(
    operation: string,
    input: Json | undefined,
  ): {
    input: Json | undefined;
    form: PathForm | undefined;
    /** Each path as sent, with the plain path it stands for. */
    pairs: Array<[string, string]>;
    /** The path properties that were spelled. */
    names: string[];
  } {
    const properties = this.pathProperties(operation);
    if (!this.options.variation?.pathForms || properties.size === 0)
      return { input, form: undefined, pairs: [], names: [] };
    // Which properties the input holds decides which forms it can be sent in.
    const present = new Set<string>();
    rewritePaths(input, properties, (value) => value, present);
    if (present.size === 0)
      return { input, form: undefined, pairs: [], names: [] };
    const refusesAbsolute = [...present].some((name) =>
      ABSOLUTE_PATH_REFUSED.has(`${operation} ${name}`),
    );
    const forms = PATH_FORMS.filter(
      (candidate) => !(refusesAbsolute && candidate === "absolute"),
    );
    const form = forms[this.formTurn % forms.length] as PathForm;
    const rewritten = new Set<string>();
    const pairs: Array<[string, string]> = [];
    const sent = rewritePaths(
      input,
      properties,
      (value) => {
        const spelling = spell(value, form, this.ws.root);
        pairs.push([spelling, value]);
        return spelling;
      },
      rewritten,
    ) as Json | undefined;
    this.formTurn++;
    for (const name of rewritten) this.pathsSpelled.add(`${operation} ${name}`);
    return { input: sent, form, pairs, names: [...rewritten].sort() };
  }

  private pathProperties(operation: string): ReadonlySet<string> {
    const spec = this.options.catalog.find((entry) => entry.name === operation);
    return new Set(spec?.pathProperties ?? []);
  }

  /**
   * Runs the same write with the plain spelling of every path, and with an
   * absolute path outside the workspace, in copies of the workspace as it is
   * now. Returns the comparison to make once the real write has run: the
   * spelled write must leave the same records and answer the same as the
   * plain one, and the outside path must be refused with nothing written.
   */
  private compareSpellings(
    label: string,
    operation: string,
    plain: Json | undefined,
    form: PathForm,
    pairs: ReadonlyArray<readonly [string, string]>,
    names: readonly string[],
  ): ((result: Json) => void) | undefined {
    const route = this.routeOf(operation) as string[];
    const properties = this.pathProperties(operation);
    // Each kind of input is compared once for each spelling and tried with
    // a path outside the workspace once: they cost a copy and routes each.
    const shape = `${operation} ${names.join(",")}`;
    const twinKey = `${shape} ${form}`;
    const outsideKey = `${shape} outside`;
    const needTwin = !this.spellingsSeen.has(twinKey);
    const needOutside = !this.spellingsSeen.has(outsideKey);
    if (!needTwin && !needOutside) return undefined;
    this.spellingsSeen.add(twinKey);
    this.spellingsSeen.add(outsideKey);
    this.spellingChecks++;
    let expected: { result: string; records: Map<string, string> } | undefined;
    const copy = this.ws.copy();
    try {
      if (needOutside)
        this.refusals(label, route, plain, names, copy, operation);
      if (needTwin) {
        const result = this.normal(copy.json(route, plain), [], copy.root);
        expected = { result, records: recordsOf(copy) };
      }
    } finally {
      copy.cleanup();
    }
    if (expected === undefined) return undefined;
    const plainWrite = expected;
    return (result) => {
      const written = recordDifferences(plainWrite.records, recordsOf(this.ws));
      if (written.length > 0)
        this.fail(
          label,
          `paths: the ${form} spelling left other records than the plain one: ${written.join("; ")}`,
        );
      const spelled = this.normal(result, pairs, this.ws.root);
      if (spelled !== plainWrite.result)
        this.fail(
          label,
          `paths: the ${form} spelling answered differently from the plain one:\n  ${firstDifference(spelled, plainWrite.result)}`,
        );
    };
  }

  /**
   * In a copy of the workspace: the input with an absolute path outside the
   * workspace must be refused with a validation error and write nothing; and
   * a path property that refuses an absolute path inside it must still.
   */
  private refusals(
    label: string,
    route: string[],
    plain: Json | undefined,
    names: readonly string[],
    copy: ConsumerWorkspace,
    operation: string,
  ): boolean {
    let clean = true;
    const cases: Array<[string, (value: string) => string, readonly string[]]> =
      [
        [
          "outside the workspace",
          (value) => outsideOf(value, copy.root),
          names,
        ],
      ];
    const refused = names.filter((name) =>
      ABSOLUTE_PATH_REFUSED.has(`${operation} ${name}`),
    );
    if (refused.length > 0)
      cases.push([
        "inside the workspace but absolute",
        (value) => spell(value, "absolute", copy.root),
        refused,
      ]);
    for (const [what, map, only] of cases) {
      const untouched = recordsOf(copy);
      const answer = copy.json(
        route,
        rewritePaths(plain, new Set(only), map) as Json,
      );
      const code = String((answer.error as Json | undefined)?.code ?? "");
      const message = String((answer.error as Json | undefined)?.message ?? "");
      if (answer.status !== "error") {
        clean = false;
        this.fail(
          label,
          `paths: an absolute path ${what} was accepted (${String(answer.status)})`,
        );
      }
      // A validation refusal: its code says so, or it names what is wrong with
      // the path (the upsert routes wrap theirs in OPERATION_FAILED).
      else if (
        !/VALIDATION|INVALID|INPUT/.test(code) &&
        !/validation|workspace-relative|inside the workspace|outside the workspace|inventory/i.test(
          message,
        )
      )
        this.fail(
          label,
          `paths: an absolute path ${what} was refused with ${code}, not a validation error: ${message.slice(0, 200)}`,
        );
      const left = recordDifferences(untouched, recordsOf(copy));
      if (answer.status === "error" && left.length > 0) {
        clean = false;
        this.fail(
          label,
          `paths: an absolute path ${what} was refused but the write left records: ${left.join("; ")}`,
        );
      }
    }
    return clean;
  }

  /** A result as text with timestamps, roots and spelled paths masked. */
  private normal(
    result: Json,
    pairs: ReadonlyArray<readonly [string, string]>,
    root: string,
  ): string {
    const escaped = (text: string) => JSON.stringify(text).slice(1, -1);
    let text = JSON.stringify({
      status: result.status,
      data: result.data,
      error: result.error,
    });
    for (const [spelling, value] of pairs)
      text = text.split(escaped(spelling)).join(escaped(value));
    return (
      text
        // Hashes of documents and payloads carry the time they were written.
        .replace(
          /"(payload_hash|beforeHash|afterHash|hash|workspaceSnapshot)":"[a-f0-9]{16,}"/g,
          '"$1":"<hash>"',
        )
        .replace(/"(\w*[Tt]ree)":"[a-f0-9]{40}"/g, '"$1":"<tree>"')
        .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g, "<time>")
        .split(escaped(root))
        .join("<root>")
    );
  }

  /** Report this harness's failures and tolerated findings through `owner`. */
  adopt(owner: Harness): this {
    this.failures = owner.failures;
    this.tolerated = owner.tolerated;
    this.operationsCalled = owner.operationsCalled;
    this.counts = owner.counts;
    this.replayed = owner.replayed;
    this.pathsSpelled = owner.pathsSpelled;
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
    const target = spec?.writes ? this.ws.copy() : this.ws;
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
    const target = this.ws.copy();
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
