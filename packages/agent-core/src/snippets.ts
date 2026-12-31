import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import {
  type EntityReason,
  type EntitySummary,
  type FactClaim,
  type IndexedSymbol,
  isCurrentFirmSummary,
  isRetiredStatus,
  proseExcerpt,
  readEntitySummary,
} from "./knowledge-index.js";

/** Most file names one Stop reminder lists; the rest wait for the next one. */
export const MAX_REMINDER_PATHS = 8;

export { isCurrentFirmSummary, isRetiredStatus };
import { chooseAssumptions, describeStillRestedOn } from "./assumption-text.js";
import { describeCodeChange, describeCodeChangeShort } from "./code-drift.js";
import { downstreamFirmRequirements } from "./downstream-consumers.js";
import { extractPatchTexts, parsePatchSections } from "./path-policy.js";
import { RECORD_REASON_ASK } from "./reason-text.js";
import type { RequirementHead } from "./requirement-candidates.js";

/**
 * Progressive-disclosure snippets shared by every host adapter.
 *
 * Each snippet is the first layer only: requirement IDs with titles, the
 * symbols that link them, what the lead requirement must keep true, why it
 * exists and the decision behind it (edits only), and the exact follow-up
 * call that opens the
 * next layer. Text is phrased as project facts rather than instructions (hosts
 * may treat imperative out-of-band text as a possible prompt injection) and
 * stays within a small budget so repeated reads never flood the context.
 */

const MAX_REQUIREMENTS = 4;
const MAX_SYMBOLS_PER_REQUIREMENT = 3;
const MAX_TESTS = 3;
const MAX_TITLE = 80;
const MAX_GROUNDING = 2;
const MAX_CLAIM = 160;
/** Characters of the lead requirement's reason on the Why line. */
export const MAX_WHY_CHARS = 240;
/** The Why line's reason when the snippet must shrink to fit. */
const SHORT_WHY_CHARS = 160;
/** The Why line's reason in the last layout, for long paths. */
const TIGHT_WHY_CHARS = 100;
/** Files larger than this are not scanned to locate an edit. */
const MAX_FOCUS_SCAN_BYTES = 2 * 1024 * 1024;
export const MAX_SNIPPET_CHARS = 1200;

export type LineRange = { start: number; end: number };

export type Summarize = (entityId: string) => EntitySummary;

export type SnippetInput = {
  relativePath: string;
  symbols: readonly IndexedSymbol[];
  surface: "read" | "edit";
  /** Lines the tool call targets (edit location or read window). */
  focus?: readonly LineRange[] | undefined;
  summarize: Summarize;
  /** Host context budget for this snippet; defaults to MAX_SNIPPET_CHARS. */
  maxChars?: number | undefined;
};

function truncate(text: string, limit: number): string {
  return text.length <= limit ? text : `${text.slice(0, limit - 1)}…`;
}

/** A symbol without a line is NaN here, and NaN overlaps nothing. */
function overlaps(symbol: IndexedSymbol, range: LineRange): boolean {
  const line = Number(symbol.line);
  return line <= range.end && Number(symbol.endLine ?? line) >= range.start;
}

/** Lines a focused symbol spans; every focused symbol has a line. */
function span(symbol: IndexedSymbol): number {
  return Number(symbol.endLine ?? symbol.line) - Number(symbol.line);
}

/** Symbols whose coordinates intersect the focus, innermost first. */
export function focusedSymbols(
  symbols: readonly IndexedSymbol[],
  focus: readonly LineRange[] | undefined,
): IndexedSymbol[] {
  if (!focus) return [];
  return symbols
    .filter((symbol) => focus.some((range) => overlaps(symbol, range)))
    .sort((left, right) => span(left) - span(right));
}

/**
 * Names of the symbols a read or edit has in view: those the focus touches,
 * else every symbol of the file (a whole-file view, or a focus no symbol
 * covers).
 */
export function symbolNamesInView(
  symbols: readonly IndexedSymbol[],
  focus: readonly LineRange[] | undefined,
): string[] {
  const focused = focusedSymbols(symbols, focus);
  return (focused.length > 0 ? focused : symbols).map((symbol) => symbol.title);
}

/** The file's lines, or undefined when it cannot be read or is too large. */
function readFocusLines(absolutePath: string): string[] | undefined {
  try {
    if (fs.statSync(absolutePath).size > MAX_FOCUS_SCAN_BYTES) return undefined;
    return fs.readFileSync(absolutePath, "utf8").split(/\r?\n/);
  } catch {
    return undefined;
  }
}

/** The index where `block` starts in `lines` at or after `from`, or -1. */
function findBlock(
  lines: readonly string[],
  block: readonly string[],
  from: number,
): number {
  const same = (at: number) =>
    block.every(
      (line, offset) => lines[at + offset]?.trimEnd() === line.trimEnd(),
    );
  for (let at = from; at + block.length <= lines.length; at += 1)
    if (same(at)) return at;
  return -1;
}

/**
 * The lines of the file an `apply_patch` section changes, found by locating
 * each hunk's context and removed lines in the file: the removed lines, or,
 * for lines only added, the context lines either side of the insertion.
 * Undefined when a hunk cannot be located.
 */
function patchSectionFocus(
  lines: readonly string[],
  patchLines: readonly string[],
): LineRange[] | undefined {
  const hunks: string[][] = [[]];
  for (const line of patchLines) {
    if (line.startsWith("@@")) hunks.push([]);
    else (hunks.at(-1) as string[]).push(line);
  }
  const ranges: LineRange[] = [];
  let cursor = 0;
  for (const hunk of hunks) {
    const body = hunk.filter(
      (line) => line !== "" && line !== "*** End of File",
    );
    const old = body
      .filter((line) => line.startsWith(" ") || line.startsWith("-"))
      .map((line) => line.slice(1));
    if (body.length === 0) continue;
    if (old.length === 0) return undefined;
    let start = findBlock(lines, old, cursor);
    if (start < 0) start = findBlock(lines, old, 0);
    if (start < 0) return undefined;
    cursor = start + old.length;
    // Walk the hunk, grouping each run of changed lines with where it lands
    // in the old text.
    let position = 0;
    let removed = 0;
    let changed = false;
    const close = () => {
      if (!changed) return;
      if (removed > 0) {
        ranges.push({
          start: start + position - removed + 1,
          end: start + position,
        });
      } else {
        // Added lines only: the old lines either side of the insertion.
        ranges.push({
          start: start + Math.max(position - 1, 0) + 1,
          end: start + Math.min(position, old.length - 1) + 1,
        });
      }
      removed = 0;
      changed = false;
    };
    for (const line of body) {
      if (line.startsWith("-")) {
        position += 1;
        removed += 1;
        changed = true;
      } else if (line.startsWith("+")) {
        changed = true;
      } else {
        close();
        position += 1;
      }
    }
    close();
  }
  return ranges.length > 0 ? ranges : undefined;
}

/**
 * The lines an `apply_patch` call changes in `absolutePath`: its `Update File`
 * sections for that file (relative paths resolve against `base`, else match
 * by their trailing path). Undefined for a patch that adds, deletes or moves
 * the file, or one whose location cannot be found.
 */
function patchFocus(
  absolutePath: string,
  toolInput: unknown,
  base: string | undefined,
): LineRange[] | undefined {
  const patches = extractPatchTexts(toolInput);
  if (patches.length === 0) return undefined;
  const target = path.resolve(absolutePath);
  const sections = patches.flatMap((patch) => parsePatchSections(patch) ?? []);
  const own = sections.filter((section) =>
    base === undefined
      ? target === path.resolve(section.path) ||
        target.endsWith(`${path.sep}${path.normalize(section.path)}`)
      : path.resolve(base, section.path) === target,
  );
  if (
    own.length === 0 ||
    own.some(
      (section) =>
        section.kind !== "Update" ||
        section.lines.some((line) => line.startsWith("*** Move to:")),
    )
  )
    return undefined;
  const lines = readFocusLines(absolutePath);
  if (!lines) return undefined;
  const ranges: LineRange[] = [];
  for (const section of own) {
    const focus = patchSectionFocus(lines, section.lines);
    if (!focus) return undefined;
    ranges.push(...focus);
  }
  return ranges;
}

/**
 * The lines of the file a whole-file `content` write changes: what is left
 * between the lines the old and new text share at the start and the end.
 * Undefined when the file cannot be read or the write changes nothing.
 */
function writeFocus(
  absolutePath: string,
  toolInput: unknown,
): LineRange[] | undefined {
  const content = (toolInput as { content?: unknown } | null)?.content;
  if (typeof content !== "string") return undefined;
  const before = readFocusLines(absolutePath);
  if (!before) return undefined;
  const after = content.split(/\r?\n/);
  let head = 0;
  while (
    head < before.length &&
    head < after.length &&
    before[head] === after[head]
  )
    head += 1;
  let tail = 0;
  while (
    tail < before.length - head &&
    tail < after.length - head &&
    before[before.length - 1 - tail] === after[after.length - 1 - tail]
  )
    tail += 1;
  if (head === before.length && head === after.length) return undefined;
  const start = head + 1;
  const end = before.length - tail;
  // Lines only added: the old lines either side of the insertion.
  return end >= start
    ? [{ start, end }]
    : [
        {
          start: Math.max(head, 1),
          end: Math.min(head + 1, before.length),
        },
      ];
}

/**
 * Lines an edit will replace, located in the current file content from the
 * edit's `old_string`/`oldString` (single edits and `edits` lists), from the
 * hunks of an `apply_patch` envelope, or from what a whole-file `content`
 * write changes. `base` is the directory relative patch paths resolve against.
 */
export function editFocus(
  absolutePath: string,
  toolInput: unknown,
  base?: string,
): LineRange[] | undefined {
  // Reading a field of a primitive yields undefined; only null and
  // undefined need replacing before fields are read.
  type Fields = Record<string, unknown>;
  const input = (toolInput ?? {}) as Fields;
  // rationale: a placeholder entry in place of no edits is a primitive, whose
  // fields read as undefined, so the empty list cannot be told apart.
  // Stryker disable next-line ArrayDeclaration
  const edits: unknown[] = Array.isArray(input.edits) ? input.edits : [];
  // An edit with replace_all (replaceAll) changes every occurrence.
  const usable = [input, ...edits.map((edit) => (edit ?? {}) as Fields)]
    .flatMap((record) =>
      [record.old_string, record.oldString].map((needle) => ({
        needle,
        all: record.replace_all === true || record.replaceAll === true,
      })),
    )
    .filter(
      (entry): entry is { needle: string; all: boolean } =>
        typeof entry.needle === "string" && entry.needle.length > 0,
    );
  // rationale: without needles the scan below finds nothing either; the
  // early return only saves reading the file.
  // Stryker disable next-line ConditionalExpression
  if (usable.length === 0)
    return (
      patchFocus(absolutePath, toolInput, base) ??
      writeFocus(absolutePath, toolInput)
    );

  let content: string;
  try {
    if (fs.statSync(absolutePath).size > MAX_FOCUS_SCAN_BYTES) return undefined;
    content = fs.readFileSync(absolutePath, "utf8");
  } catch {
    return undefined;
  }

  const ranges: LineRange[] = [];
  for (const { needle, all } of usable) {
    let offset = content.indexOf(needle);
    while (offset >= 0) {
      const start = content.slice(0, offset).split("\n").length;
      ranges.push({ start, end: start + needle.split("\n").length - 1 });
      if (!all) break;
      offset = content.indexOf(needle, offset + needle.length);
    }
  }
  return ranges.length > 0 ? ranges : undefined;
}

function formatList(items: readonly string[], limit: number): string {
  const shown = items.slice(0, limit).join(", ");
  return items.length > limit ? `${shown} +${items.length - limit}` : shown;
}

/**
 * `ID (status) [firmness]: title (rests on: …)`, with the status shown only when it is
 * retired and the firmness only on a current decision: `[firm: ask before
 * changing]` says what a firm rule asks of the agent where it reads it (a
 * firm rule the agent recorded the code as contradicting is in doubt, and
 * says so), and
 * `[exploratory]` marks a guess. An unlabeled current decision is `default`,
 * an agent's choice. With `supersededBy`, the status names the successor
 * (`(closed, superseded by REQ-b)`) and no firmness is shown.
 */
export function describeEntity(
  summary: EntitySummary,
  supersededBy?: string,
  maxTitle: number = MAX_TITLE,
  shortDoubt = false,
): string {
  const successor = supersededBy ?? summary.supersededBy;
  const retired = successor
    ? ` (${summary.status ?? "closed"}, superseded by ${successor})`
    : isRetiredStatus(summary.status)
      ? ` (${summary.status})`
      : "";
  // A retired decision binds nothing, however firmly it was once made.
  const firmness =
    !retired &&
    (summary.firmness === "firm" || summary.firmness === "exploratory")
      ? summary.firmness === "firm"
        ? summary.contradicted
          ? shortDoubt
            ? " [firm, contradicted]"
            : ` [firm, but the code contradicts it${summary.contradicted.madeBy ?? ""}: ask the person which holds]`
          : summary.codeChanged && shortDoubt
            ? ` [firm, in doubt: ${describeCodeChangeShort(summary.codeChanged)}]`
            : summary.codeChanged
              ? ` [firm, but in doubt: ${describeCodeChange(summary.codeChanged)}. Check the code and that change before relying on it, and do not cite it as support for a change: ask the person which holds]`
              : " [firm: ask before changing]"
        : " [exploratory]"
      : "";
  const notable = `${retired}${firmness}`;
  const title = displayTitle(summary);
  // What a current decision rests on goes wherever the decision is shown: a
  // stopgap that is easy to miss in its reason is what a later change breaks.
  const restsOn = retired
    ? ""
    : `${describeAssumptions(summary.restsOn, whyOption(summary))}${describeStillRestedOn(summary.stillRestedOn)}`;
  return title
    ? `${summary.id}${notable}: ${truncate(title, maxTitle)}${restsOn}`
    : `${summary.id}${notable}${restsOn}`;
}

/** The reason an assumption of `summary` must not repeat, when it records one. */
function whyOption(summary: EntitySummary): { why?: string } {
  const text = summary.why?.recorded ? summary.why.text : undefined;
  return text === undefined ? {} : { why: text };
}

/**
 * ` (rests on: "…"; "…")` for a decision that records what it rests on, or
 * "" for one that records nothing. Assumptions that carry a condition come
 * first and none is cut mid-clause ({@link chooseAssumptions}); `why` is the
 * reason an assumption must not merely repeat, and `maxChars` the room the
 * whole parenthesis may take.
 */
export function describeAssumptions(
  restsOn: readonly string[] | undefined,
  options: { why?: string; maxChars?: number; cuedOnly?: boolean } = {},
): string {
  const overhead = " (rests on: )".length;
  const { why, maxChars, cuedOnly } = options;
  // Less room than one short condition needs shows none rather than a stub.
  if (maxChars !== undefined && maxChars < MIN_ASSUMPTION_ROOM) return "";
  const chosen = chooseAssumptions(restsOn, {
    ...(cuedOnly ? { cuedOnly } : {}),
    ...(why !== undefined ? { why } : {}),
    ...(maxChars !== undefined ? { maxChars: maxChars - overhead } : {}),
  });
  if (chosen.items.length === 0) return "";
  const shown = chosen.items.map((value) => JSON.stringify(value)).join("; ");
  const more = chosen.more > 0 ? ` +${chosen.more} more` : "";
  // The condition comes before the count: a budget that has no room for
  // both drops `+N more`, not a clause.
  const withMore = ` (rests on: ${shown}${more})`;
  return maxChars === undefined || withMore.length <= maxChars
    ? withMore
    : ` (rests on: ${shown})`;
}

/** The least room a row's assumptions are shown in. */
const MIN_ASSUMPTION_ROOM = 40;

/**
 * The title, completed from the statement when an older title was cut at a
 * dot inside a name ("...call console" for "...call console.log").
 */
export function displayTitle(summary: EntitySummary): string | undefined {
  const { title, statement } = summary;
  if (!title || !statement?.startsWith(title)) return title;
  const rest = statement.slice(title.length);
  if (!/^\.\S/.test(rest)) return title;
  const end = rest.search(/[.!?](?:\s|$)/);
  // The rest starts with a dot and a non-space, so a stop is never at 0.
  return end === -1 ? statement : statement.slice(0, title.length + end);
}

function jsonString(value: string): string {
  return JSON.stringify(value);
}

/**
 * Discovery note for a source file none of whose symbols implement a
 * requirement. No link is not no rule, so the note names the current
 * requirements whose titles share the path's words, when there are any.
 */
export function unownedSourceNote(
  relativePath: string,
  candidates: readonly RequirementHead[] = [],
): string {
  const head = `Kibi: no symbol in ${relativePath} is linked to a requirement yet; that does not mean no recorded rule covers the behavior it implements.`;
  const search = `kb_search({query:"<behavior being changed>", sourceLocations:[{path:${jsonString(relativePath)}}]}) surfaces requirements that may already describe it; new behavior is recorded with kb_record (statement, why, who said it, code) as part of the change.`;
  // Fewer candidates rather than a note over the snippet budget.
  for (let shown = candidates.length; shown > 0; shown--) {
    const named = candidates
      .slice(0, shown)
      .map(
        (candidate) =>
          `${candidate.id}: ${truncate(candidate.title, MAX_TITLE)}`,
      );
    const note = [
      head,
      `Requirements whose titles share words with this path or the request: ${named.join("; ")}. kb_query({id:${jsonString((candidates[0] as RequirementHead).id)}}) shows whether one describes the behavior being changed; one that does is traced by an implements link from the symbol that implements it (for markup, the component that renders it).`,
      search,
    ].join("\n");
    if (note.length <= MAX_SNIPPET_CHARS) return note;
  }
  if (candidates.length > 0) return [head, search].join("\n");
  // Nothing found is not an all-clear: say that nothing recorded is known to
  // cover the file, and that what this change decides for it is recorded now.
  return [
    head,
    "No requirement title matches this file, so nothing recorded is known to cover it.",
    `kb_search({query:"<behavior being changed>", sourceLocations:[{path:${jsonString(relativePath)}}]}) finds a rule recorded under other words. A decision this change makes for this code (a rule the person states, a limit, who may do what) is recorded with kb_record (statement, why, who said it, code) before the work is reported done.`,
  ].join("\n");
}

/** Shown instead of the discovery note when the manifest itself could not be read. */
export function unreadableManifestNote(relativePath: string): string {
  return [
    "Kibi: the hook could not read .kb/symbols.yaml, so requirement snippets are unavailable this session.",
    `kb_query({sourceFile:${jsonString(relativePath)}}) still lists what ${relativePath} implements; \`kibi sync\` rewrites the manifest in the canonical block layout.`,
  ].join("\n");
}

/** The impact-check line that closes every edit snippet. */
function impactCheckLine(relativePath: string): string {
  return `Behavior changes here are traced to these requirements; kb_check({changed:true, sourceFiles:[${jsonString(relativePath)}]}) gives the commit gate's verdict on the edit.`;
}

/** Link types through which a requirement is grounded in semantic facts. */
export const GROUNDING_LINK_TYPES: readonly string[] = [
  "constrains",
  "requires_property",
  "requires_predicate",
  "requires_rule",
];

/** Set-valued properties whose claim reads as a verb on the members. */
const PROPERTY_VERBS: Readonly<Record<string, string>> = {
  calls: "call",
  imports: "import",
  reads: "read",
  uses: "use",
  throws: "throw",
};

/** How a scalar or set property is constrained, by fact operator. */
const OPERATOR_PHRASES: Readonly<Record<string, string>> = {
  eq: "must be",
  neq: "must not be",
  lt: "must be less than",
  lte: "must be at most",
  gt: "must be greater than",
  gte: "must be at least",
  matches: "must match",
  includes: "must include",
  subset_of: "must be within",
  excludes: "must not include",
};

function joinMembers(values: readonly string[], conjunction: string): string {
  // Claims always carry at least one member here.
  if (values.length === 1) return values[0] as string;
  return `${values.slice(0, -1).join(", ")} ${conjunction} ${values.at(-1)}`;
}

const MODAL =
  /^(.{1,100}?)\s+(?:must|may|can|cannot|should|shall|will|never)\b/i;

/** The claim's own subject words, before its modal verb, else the key's. */
function subjectPhrase(claim: FactClaim): string | undefined {
  // `String(undefined)` has no modal verb.
  const spoken = MODAL.exec(String(claim.claimText))?.[1];
  if (spoken) return spoken;
  return claim.subjectKey?.replace(/[._]+/g, " ").trim() || undefined;
}

/**
 * A property fact as a sentence naming its operator and members ("The greet
 * function must not call console.log"); a predicate or rule fact as the
 * claim text it models. Undefined for a subject fact and for a fact without
 * readable fields.
 */
export function factClaimSentence(summary: EntitySummary): string | undefined {
  const claim = summary.claim;
  if (!claim || claim.factKind === "subject") return undefined;
  const values = claim.values ?? [];
  if (claim.propertyKey && claim.operator && values.length > 0) {
    const subject = subjectPhrase(claim);
    if (!subject) return claim.claimText;
    // A property key is the author's word, "constructor" among them.
    const verb = Object.hasOwn(PROPERTY_VERBS, claim.propertyKey)
      ? PROPERTY_VERBS[claim.propertyKey]
      : undefined;
    const verbal = verb
      ? (
          {
            excludes: `must not ${verb} ${joinMembers(values, "or")}`,
            includes: `must ${verb} ${joinMembers(values, "and")}`,
            subset_of: `may ${verb} only ${joinMembers(values, "or")}`,
            eq: `must ${verb} exactly ${joinMembers(values, "and")}`,
          } as Record<string, string>
        )[claim.operator]
      : undefined;
    if (verbal) return `${subject} ${verbal}`;
    const phrase = OPERATOR_PHRASES[claim.operator];
    if (phrase) {
      const property = claim.propertyKey.replace(/_+/g, " ");
      const unit = claim.unit ? ` ${claim.unit}` : "";
      return `${subject}: ${property} ${phrase} ${values.join(", ")}${unit}`;
    }
  }
  return claim.claimText;
}

/** A fact's claim sentence, else its authored title; a subject fact adds nothing. */
function groundingText(summary: EntitySummary): string | undefined {
  if (summary.claim?.factKind === "subject") return undefined;
  return factClaimSentence(summary) ?? summary.title;
}

function withoutClosingStop(text: string): string {
  return text.replace(/[.\s]+$/, "");
}

/** How the Why line names where a reason was recorded. */
const REASON_LABELS: Readonly<
  Record<Extract<EntityReason, { recorded: true }>["from"], string>
> = {
  rationale: "rationale",
  why_this_changed: "Why this changed",
  section: "context section",
};

/**
 * The `Why:` line for a requirement: its recorded reason, at most
 * `maxChars` characters, labelled with where it was recorded and who it came
 * from and when; or that no reason is recorded. With `requirementId` the line
 * names the requirement, since a snippet lists several and an unnamed reason
 * reads as the last one's. Undefined when the requirement's document could
 * not be read whole.
 */
export function reasonLine(
  summary: EntitySummary,
  maxChars: number = MAX_WHY_CHARS,
  requirementId?: string,
): string | undefined {
  const why = summary.why;
  if (!why) return undefined;
  const of = requirementId ? ` for ${requirementId}` : "";
  if (!why.recorded)
    return `Why: no reason is recorded${of}.${summary.firmness === "firm" ? ` ${RECORD_REASON_ASK}` : ""}`;
  // A recorded reason always holds prose, so the excerpt is never empty.
  const text = proseExcerpt([why.text], maxChars) as string;
  const said = why.by ? `; ${why.by}${why.on ? `, ${why.on}` : ""}` : "";
  const owner = requirementId ? `${requirementId} ` : "";
  return `Why: ${withoutClosingStop(text)} (${owner}${REASON_LABELS[why.from]}${said}).`;
}

/**
 * What a requirement says must stay true, why it exists (its recorded
 * reason, unless `whyChars` is 0) and the decision behind it (a linked ADR),
 * read from its frontmatter links and relationship-shard records. Each linked fact is shown as the claim it models, with its
 * operator and members (a fact without typed fields by its title); without
 * one the requirement's own statement is shown. Fact IDs are internal and
 * never shown. A retired requirement is not current policy, so its grounding
 * is not presented as something to keep true.
 */
export function requirementGroundingLines(
  requirementId: string,
  summarize: Summarize,
  options: { maxFacts?: number; whyChars?: number } = {},
): string[] {
  const maxFacts = options.maxFacts ?? MAX_GROUNDING;
  const whyChars = options.whyChars ?? MAX_WHY_CHARS;
  const requirement = summarize(requirementId);
  if (
    isRetiredStatus(requirement.status) ||
    requirement.supersededBy !== undefined
  )
    return [];
  const links = requirement.links ?? [];
  const facts = [
    ...new Set(
      links
        .filter((link) => GROUNDING_LINK_TYPES.includes(link.type))
        .map((link) => link.target),
    ),
  ];
  const adrs = [
    ...new Set(
      links
        .filter((link) => link.target.startsWith("ADR-"))
        .map((link) => link.target),
    ),
  ];
  const lines: string[] = [];
  if (facts.length > 0) {
    const claims = [
      ...new Set(
        facts
          .map((id) => groundingText(summarize(id)))
          .filter((sentence): sentence is string => Boolean(sentence))
          .map(withoutClosingStop),
      ),
    ];
    const statement = requirement.statement
      ? withoutClosingStop(requirement.statement)
      : undefined;
    const shown =
      claims.length > 0
        ? claims.slice(0, maxFacts)
        : statement
          ? [statement]
          : [];
    const more =
      claims.length > maxFacts ? ` +${claims.length - maxFacts} more` : "";
    if (shown.length > 0) {
      lines.push(
        `${requirementId} must keep true: ${shown.map((claim) => truncate(claim, MAX_CLAIM)).join("; ")}${more}.`,
      );
    }
  }
  const why =
    whyChars > 0 ? reasonLine(requirement, whyChars, requirementId) : undefined;
  if (why) lines.push(why);
  const adr = adrs[0];
  if (adr) lines.push(`Decision: ${describeEntity(summarize(adr))}.`);
  return lines;
}

/** Requirement IDs a file's symbols implement, in manifest order. */
export function implementedRequirementIds(
  symbols: readonly IndexedSymbol[],
): string[] {
  return [...new Set(symbols.flatMap((symbol) => symbol.implements))];
}

/**
 * Memoized entity summaries for one hook process: titles, statuses and links
 * are read from the workspace once per entity however often a snippet asks.
 * A firm requirement's doubt (Git history, recorded contradictions) is read
 * only for the rows that ask for it.
 */
export function createEntitySummarizer(workspaceRoot: string): Summarize {
  const summaries = new Map<string, EntitySummary>();
  return (entityId) => {
    let summary = summaries.get(entityId);
    if (!summary) {
      summary = readEntitySummary(workspaceRoot, entityId, {
        lazyDoubt: true,
      });
      summaries.set(entityId, summary);
    }
    return summary;
  };
}

/**
 * Requirement -> symbol titles, with the requirement IDs ranked so the focus
 * symbols' owners lead, then the requirements with the most symbols.
 */
/**
 * The listed requirements that a current requirement supersedes (listed
 * here or recorded on the summary), each with its successor. A replaced requirement is `closed`,
 * which alone reads as current, so the snippet names its successor.
 */
function replacedAmong(
  requirementIds: readonly string[],
  summarize: Summarize,
): Map<string, string> {
  const listed = new Set(requirementIds);
  const replaced = new Map<string, string>();
  for (const id of requirementIds) {
    const summary = summarize(id);
    // A replaced requirement whose successor is not listed here.
    if (summary.supersededBy !== undefined && !replaced.has(id))
      replaced.set(id, summary.supersededBy);
    if (summary.status === "closed" || isRetiredStatus(summary.status))
      continue;
    for (const link of summary.links ?? [])
      if (
        link.type === "supersedes" &&
        link.target !== id &&
        listed.has(link.target) &&
        !replaced.has(link.target)
      )
        replaced.set(link.target, id);
  }
  return replaced;
}

/**
 * `requirementOwners` with each replaced requirement moved after the current
 * ones, so the lead requirement, whose grounding and reason the snippet
 * shows, is the one in force.
 */
function currentFirstOwners(
  symbols: readonly IndexedSymbol[],
  focus: readonly IndexedSymbol[],
  summarize: Summarize,
): {
  owners: Map<string, string[]>;
  requirementIds: string[];
  replaced: Map<string, string>;
} {
  const { owners, requirementIds } = requirementOwners(symbols, focus);
  const replaced = replacedAmong(requirementIds, summarize);
  return {
    owners,
    requirementIds: [
      ...requirementIds.filter((id) => !replaced.has(id)),
      ...requirementIds.filter((id) => replaced.has(id)),
    ],
    replaced,
  };
}

function requirementOwners(
  symbols: readonly IndexedSymbol[],
  focus: readonly IndexedSymbol[],
): { owners: Map<string, string[]>; requirementIds: string[] } {
  const owners = new Map<string, string[]>();
  const ordered = new Set([...focus, ...symbols]);
  for (const symbol of ordered) {
    for (const requirement of symbol.implements) {
      const titles = owners.get(requirement) ?? [];
      if (!titles.includes(symbol.title)) titles.push(symbol.title);
      owners.set(requirement, titles);
    }
  }
  const focusOwners = new Set(focus.flatMap((symbol) => symbol.implements));
  const requirementIds = [...owners.keys()].sort((left, right) => {
    const focusOrder =
      Number(focusOwners.has(right)) - Number(focusOwners.has(left));
    return focusOrder !== 0
      ? focusOrder
      : (owners.get(right) as string[]).length -
          (owners.get(left) as string[]).length;
  });
  return { owners, requirementIds };
}

/** How much a snippet shows; later layouts show less to fit the budget. */
type SnippetLayout = {
  requirements: number;
  facts: number;
  whyChars: number;
  tests: boolean;
  /** Name the ids of the requirements not shown in full. */
  moreIds: boolean;
};

/**
 * Layouts tried in turn until a snippet fits its budget: fewer requirements
 * and grounding claims go first, then a shorter reason, then the test lines,
 * so the Why line and the next-layer calls are not cut off the end.
 */
const SNIPPET_LAYOUTS: readonly SnippetLayout[] = [
  {
    requirements: MAX_REQUIREMENTS,
    facts: MAX_GROUNDING,
    whyChars: MAX_WHY_CHARS,
    tests: true,
    moreIds: true,
  },
  {
    requirements: 3,
    facts: MAX_GROUNDING,
    whyChars: MAX_WHY_CHARS,
    tests: true,
    moreIds: true,
  },
  {
    requirements: 2,
    facts: 1,
    whyChars: MAX_WHY_CHARS,
    tests: true,
    moreIds: true,
  },
  {
    requirements: 2,
    facts: 1,
    whyChars: SHORT_WHY_CHARS,
    tests: true,
    moreIds: true,
  },
  {
    requirements: 1,
    facts: 1,
    whyChars: SHORT_WHY_CHARS,
    tests: true,
    moreIds: true,
  },
  {
    requirements: 1,
    facts: 1,
    whyChars: SHORT_WHY_CHARS,
    tests: false,
    moreIds: true,
  },
  {
    requirements: 1,
    facts: 1,
    whyChars: TIGHT_WHY_CHARS,
    tests: false,
    moreIds: true,
  },
  {
    requirements: 1,
    facts: 1,
    whyChars: TIGHT_WHY_CHARS,
    tests: false,
    moreIds: false,
  },
];

/** The first layout whose text fits `maxChars`, else the last one cut to fit. */
function fitLayouts(
  compose: (layout: SnippetLayout) => string,
  maxChars: number,
): string {
  const texts = SNIPPET_LAYOUTS.map(compose);
  const fits = texts.find((text) => text.length <= maxChars);
  return fits ?? truncate(texts.at(-1) as string, maxChars);
}

/** Where an edit's downstream consumers are looked up, and the session whose read rows the note shares. */
export type DownstreamEditInput = {
  relativePath: string;
  summarize: Summarize;
  workspaceRoot: string;
  /** Workspace-relative source file -> symbols with relationships. */
  files: Readonly<Record<string, readonly IndexedSymbol[]>>;
  /** Where the once-per-session markers live; undefined shows every time. */
  stateDir: string | undefined;
  /** The key the read hooks scope their rows to (`sessionKey` of `readContext`). */
  sessionKey: string | undefined;
  /** Most characters the note may take; defaults to {@link MAX_SNIPPET_CHARS}. */
  maxChars?: number | undefined;
  /** Lines the edit targets; the symbols they touch rank the rows. Whole file when absent. */
  focus?: readonly LineRange[] | undefined;
};

/** Firm requirements of the code that imports an edited file, ready to show. */
export type DownstreamNote = { text: string; ids: readonly string[] };

const DOWNSTREAM_HEADER = "Downstream consumers with firm requirements:";
const MAX_DOWNSTREAM_TITLE = 60;
/** Most downstream rows an edit names. */
const MAX_DOWNSTREAM_EDIT_ROWS = 2;

/** The marker of a once-per-session slot, shared with the read rows (see `slotKey` in read-context). */
function readRowSlot(sessionKey: string | undefined, id: string): string {
  return [String(sessionKey), "read-row", id].join("\u0000");
}

/**
 * The firm requirements of code that imports the edited file, as a note
 * within `maxChars`, or undefined when none does, each was already shown (by
 * a read row or an earlier edit) or none fits. They live in the consumers,
 * so the edited file's own snippet never mentions them. Building the note
 * claims nothing: {@link claimDownstreamNote} does, once it is shown.
 */
export function downstreamEditNote(
  input: DownstreamEditInput,
): DownstreamNote | undefined {
  const maxChars = input.maxChars ?? MAX_SNIPPET_CHARS;
  const rows: string[] = [];
  const ids: string[] = [];
  let length = DOWNSTREAM_HEADER.length;
  for (const hit of downstreamFirmRequirements({
    workspaceRoot: input.workspaceRoot,
    relativePath: input.relativePath,
    files: input.files,
    summarize: input.summarize,
    maxResults: MAX_DOWNSTREAM_EDIT_ROWS,
    inView: symbolNamesInView(
      input.files[input.relativePath] ?? [],
      input.focus,
    ),
    contextTerms: [path.posix.basename(input.relativePath)],
  })) {
    if (snippetSlotTaken(input.stateDir, readRowSlot(input.sessionKey, hit.id)))
      continue;
    const row = `- ${describeEntity(input.summarize(hit.id), undefined, MAX_DOWNSTREAM_TITLE, true)} — used by ${truncate(hit.symbol, MAX_DOWNSTREAM_TITLE)} (${hit.relativePath})`;
    if (length + 1 + row.length > maxChars) continue;
    rows.push(row);
    ids.push(hit.id);
    length += 1 + row.length;
  }
  return rows.length > 0
    ? { text: [DOWNSTREAM_HEADER, ...rows].join("\n"), ids }
    : undefined;
}

/**
 * Marks the note's requirements as shown this session, so neither a read row
 * nor a later edit names them again. True when every one was still unshown;
 * a note a parallel hook already showed is not shown twice.
 */
export function claimDownstreamNote(
  note: DownstreamNote,
  slots: { stateDir: string | undefined; sessionKey: string | undefined },
): boolean {
  let fresh = true;
  for (const id of note.ids)
    if (!claimSnippetSlot(slots.stateDir, readRowSlot(slots.sessionKey, id)))
      fresh = false;
  return fresh;
}

/**
 * The downstream note's text for hosts that add it as a block of its own,
 * with its requirements claimed as shown; undefined when there is none.
 */
export function downstreamEditText(
  input: DownstreamEditInput,
): string | undefined {
  const note = downstreamEditNote(input);
  return note && claimDownstreamNote(note, input) ? note.text : undefined;
}

/**
 * `text` followed by the downstream note when the note fits what is left of
 * `maxChars` after `text`; the note's requirements are then claimed. `text`
 * alone otherwise.
 */
export function withDownstreamNote(
  text: string,
  note: DownstreamNote | undefined,
  slots: { stateDir: string | undefined; sessionKey: string | undefined },
  maxChars: number = MAX_SNIPPET_CHARS,
): string {
  if (!note || text.length + 1 + note.text.length > maxChars) return text;
  claimDownstreamNote(note, slots);
  return `${text}\n${note.text}`;
}

/** The edit snippet budget left once `note` is reserved room. */
export function snippetBudgetWith(note: DownstreamNote | undefined): number {
  return MAX_SNIPPET_CHARS - (note ? note.text.length + 1 : 0);
}

/**
 * Knowledge snippet for a file with requirement-linked symbols, or undefined
 * when the manifest links nothing to it. An edit snippet gives the lead
 * requirement's recorded reason on a `Why:` line; a snippet over its budget
 * lists fewer requirements and claims before anything is cut.
 */
export function fileKnowledgeSnippet(input: SnippetInput): string | undefined {
  const { relativePath, symbols, surface, summarize } = input;
  const focus = focusedSymbols(symbols, input.focus);
  const { owners, requirementIds, replaced } = currentFirstOwners(
    symbols,
    focus,
    summarize,
  );
  const tests = [
    ...new Set(symbols.flatMap((symbol) => symbol.coveredBy)),
  ].sort();
  const executes = [
    ...new Set(symbols.flatMap((symbol) => symbol.executableFor)),
  ].sort();
  if (owners.size === 0 && tests.length === 0 && executes.length === 0) {
    return undefined;
  }

  const leadId = requirementIds[0];
  const primaryFocus = focus[0];
  const compose = (layout: SnippetLayout): string => {
    const lines: string[] = [
      `Kibi knowledge for ${relativePath} (symbol manifest):`,
    ];
    for (const requirementId of requirementIds.slice(0, layout.requirements)) {
      const symbolTitles = owners.get(requirementId) as string[];
      lines.push(
        `- ${describeEntity(summarize(requirementId), replaced.get(requirementId))} — ${formatList(symbolTitles, MAX_SYMBOLS_PER_REQUIREMENT)}`,
      );
    }
    if (requirementIds.length > layout.requirements) {
      const rest = requirementIds.slice(layout.requirements);
      // The ids name each rule, so a hidden requirement can still be seen
      // to govern the change; only a snippet that cannot fit them drops them.
      lines.push(
        layout.moreIds
          ? `- Also linked (${rest.length} more): ${rest.join(", ")}; kb_query({sourceFile:${jsonString(relativePath)}, type:"req"}) lists them`
          : `- +${rest.length} more requirements: kb_query({sourceFile:${jsonString(relativePath)}, type:"req"})`,
      );
    }
    const grounding =
      surface === "edit" && leadId
        ? requirementGroundingLines(leadId, summarize, {
            maxFacts: layout.facts,
            whyChars: layout.whyChars,
          })
        : [];
    lines.push(...grounding);
    if (layout.tests && tests.length > 0) {
      lines.push(`Covered by: ${formatList(tests, MAX_TESTS)}.`);
    }
    if (layout.tests && executes.length > 0) {
      lines.push(`Test code for: ${formatList(executes, MAX_TESTS)}.`);
    }

    if (primaryFocus) {
      const owner = primaryFocus.implements[0];
      const verb =
        surface === "edit" ? "The edit is inside" : "These lines are inside";
      lines.push(
        owner
          ? `${verb} ${primaryFocus.title}, which implements ${owner}.`
          : `${verb} ${primaryFocus.title}.`,
      );
    }

    const location = primaryFocus
      ? `{path:${jsonString(relativePath)}, symbol:${jsonString(primaryFocus.title)}}`
      : `{path:${jsonString(relativePath)}}`;
    // With the reason on the Why line, the full text is what the call adds.
    const reasonShown = grounding.some((line) => line.startsWith("Why: "));
    const next = [
      leadId
        ? `kb_query({id:${jsonString(leadId)}, includeBody:true}) returns the full requirement text${reasonShown ? "" : " and why it exists"}`
        : undefined,
      `kb_search({query:"<topic>", sourceLocations:[${location}]}) answers with governing requirements, facts, decisions, and tests`,
    ].filter((part): part is string => part !== undefined);
    lines.push(`Next layer: ${next.join("; ")}.`);

    if (surface === "edit") lines.push(impactCheckLine(relativePath));
    return lines.join("\n");
  };
  return fitLayouts(compose, input.maxChars ?? MAX_SNIPPET_CHARS);
}

/**
 * Reduced edit snippet for a file whose descriptive snippet (requirements,
 * symbols, tests, next-layer calls) was already shown this session: which
 * symbol the edit lands in, what the lead requirement must keep true, why it
 * exists and the decision behind it, and the impact check. The descriptive parts are not
 * repeated. Undefined when no symbol of the file implements a requirement
 * and the edit lands in no symbol.
 */
export function editKnowledgeUpdate(input: SnippetInput): string | undefined {
  const { relativePath, symbols, summarize } = input;
  const focus = focusedSymbols(symbols, input.focus);
  const { requirementIds } = currentFirstOwners(symbols, focus, summarize);
  const leadId = requirementIds[0];
  const lines: string[] = [];
  const focused = focusUpdate(relativePath, symbols, input.focus);
  if (focused) {
    lines.push(focused);
  } else if (leadId) {
    lines.push(
      `Kibi: this edit to ${relativePath} changes code that implements ${formatList(requirementIds, 2)}.`,
    );
  }
  if (!leadId) return lines[0];
  return fitLayouts(
    (layout) =>
      [
        ...lines,
        ...requirementGroundingLines(leadId, summarize, {
          maxFacts: layout.facts,
          whyChars: layout.whyChars,
        }),
        impactCheckLine(relativePath),
      ].join("\n"),
    input.maxChars ?? MAX_SNIPPET_CHARS,
  );
}

/**
 * One-line focus update for a file whose snippet was already shown this
 * session: only the new fact (which symbol the edit lands in) is repeated.
 */
export function focusUpdate(
  relativePath: string,
  symbols: readonly IndexedSymbol[],
  focus: readonly LineRange[] | undefined,
): string | undefined {
  const symbol = focusedSymbols(symbols, focus)[0];
  if (!symbol) return undefined;
  const owners =
    symbol.implements.length > 0
      ? `, which implements ${formatList(symbol.implements, 2)}`
      : "";
  return `Kibi: this edit to ${relativePath} is inside ${symbol.title}${owners}.`;
}

export type EditKnowledgeInput = {
  /** Workspace-relative paths the edit call targets, in call order. */
  relativePaths: readonly string[];
  /** Symbols with relationships for a workspace-relative path. */
  symbolsFor: (relativePath: string) => readonly IndexedSymbol[];
  summarize: Summarize;
  /** Where the once-per-session markers live; undefined shows every time. */
  stateDir: string | undefined;
  /** Host session the markers are scoped to. */
  sessionId: string | undefined;
  /** Lines the edit targets in a file, when the host input names them. */
  focusFor?: ((relativePath: string) => LineRange[] | undefined) | undefined;
  /** Most files described in one call (an `apply_patch` may touch many). */
  maxFiles?: number | undefined;
  maxChars?: number | undefined;
  /**
   * Note for a file that gets no snippet (for example an unlinked source
   * file), shown under the same once-per-file-per-session rule.
   */
  noteFor?: ((relativePath: string) => string | undefined) | undefined;
  /**
   * Workspace root and KB-linked files, to also name the firm requirements
   * of code that imports an edited file. Each is shown once per session,
   * counting the read rows that named it.
   */
  workspaceRoot?: string | undefined;
  files?: Readonly<Record<string, readonly IndexedSymbol[]>> | undefined;
};

/**
 * Pre-edit context for hosts without their own snippet memory: the shared
 * edit snippet for each linked file the call targets (or `noteFor`'s note for
 * a file without one), shown once per file per session, at most `maxFiles`
 * per call.
 */
export function editKnowledgeContext(
  input: EditKnowledgeInput,
): string | undefined {
  const snippets: string[] = [];
  for (const relativePath of new Set(input.relativePaths)) {
    if (snippets.length >= (input.maxFiles ?? 3)) break;
    const symbols = input.symbolsFor(relativePath);
    // A requirement a read row named is not named again.
    const slots = { stateDir: input.stateDir, sessionKey: input.sessionId };
    const maxChars = input.maxChars ?? MAX_SNIPPET_CHARS;
    const note =
      input.workspaceRoot !== undefined && input.files !== undefined
        ? downstreamEditNote({
            relativePath,
            summarize: input.summarize,
            workspaceRoot: input.workspaceRoot,
            files: input.files,
            focus: input.focusFor?.(relativePath),
            ...slots,
            maxChars,
          })
        : undefined;
    // A file without symbols has no snippet; the note's room is kept back.
    const snippet = fileKnowledgeSnippet({
      relativePath,
      symbols,
      surface: "edit",
      focus: input.focusFor?.(relativePath),
      summarize: input.summarize,
      maxChars: note ? maxChars - note.text.length - 1 : input.maxChars,
    });
    const text = snippet ?? input.noteFor?.(relativePath);
    const key = `${String(input.sessionId)}\u0000edit\u0000${relativePath}`;
    let pending = note;
    if (text && claimSnippetSlot(input.stateDir, key)) {
      const joined = withDownstreamNote(text, note, slots, maxChars);
      snippets.push(joined);
      if (joined !== text) pending = undefined;
    }
    if (pending && claimDownstreamNote(pending, slots))
      snippets.push(pending.text);
  }
  return snippets.length > 0 ? snippets.join("\n\n") : undefined;
}

/** True when the slot for `key` was claimed before, without claiming it. */
export function snippetSlotTaken(
  stateDir: string | undefined,
  key: string,
): boolean {
  if (!stateDir) return false;
  return fs.existsSync(
    path.join(
      stateDir,
      "shown-snippets",
      createHash("sha256").update(key).digest("hex").slice(0, 32),
    ),
  );
}

/**
 * Claim the one-time slot for `key` under `stateDir`: true the first time a
 * key is claimed, false afterwards. The marker is created exclusively, so
 * hooks for parallel tool calls never both show the same snippet. Without a
 * state directory every call is a first time.
 */
export function claimSnippetSlot(
  stateDir: string | undefined,
  key: string,
): boolean {
  if (!stateDir) return true;
  const marker = path.join(
    stateDir,
    "shown-snippets",
    createHash("sha256").update(key).digest("hex").slice(0, 32),
  );
  try {
    fs.mkdirSync(path.dirname(marker), { recursive: true });
    fs.writeFileSync(marker, "", { flag: "wx" });
    return true;
  } catch {
    // An existing marker means the snippet was already shown; an unwritable
    // state directory also stays quiet rather than repeating the snippet on
    // every call.
    return false;
  }
}
