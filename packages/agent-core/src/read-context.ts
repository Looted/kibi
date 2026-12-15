import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import {
  clipClause,
  clipClauseAtLeast,
  conditionRoom,
  describeStillRestedOn,
} from "./assumption-text.js";
import { type ShellGrep, type ShellRead, readText } from "./bash-command.js";
import { describeCodeChangeShort } from "./code-drift.js";
import { isConfigurationFile, settingKeys } from "./config-settings.js";
import {
  type DownstreamCandidate,
  downstreamFirmRequirements,
} from "./downstream-consumers.js";
import { type IndexedSymbol, purposeSentence } from "./knowledge-index.js";
import { missingReasonAsk } from "./reason-text.js";

export { purposeSentence };
import {
  type LineRange,
  type Summarize,
  claimSnippetSlot,
  describeAssumptions,
  describeEntity,
  displayTitle,
  focusedSymbols,
  implementedRequirementIds,
  isRetiredStatus,
  symbolNamesInView,
} from "./snippets.js";

/**
 * Requirement rows for the code an agent reads or searches, shared by every
 * host adapter.
 *
 * A read hook names the requirements implemented by the symbols in view:
 * the lines read, the lines a search matches, or a whole file that
 * implements few requirements. Each requirement is one compact row, shown
 * at most once per session, within a small per-event and per-session
 * budget, so reading and searching never flood the context. Hooks never
 * search the store by text: only requirements linked to the code in view,
 * or to a symbol that code calls without defining, are named.
 */

/** Rows per event when lines are in view. */
export const MAX_ROWS_PER_EVENT = 3;
/** Rows for a whole file read that implements few requirements. */
export const MAX_WHOLE_FILE_ROWS = 5;
/** Characters per event, and for the whole-file case. */
export const MAX_EVENT_CHARS = 1000;
export const MAX_WHOLE_FILE_EVENT_CHARS = 1500;
/** Rows and characters the read and search hooks add per session. */
export const MAX_SESSION_ROWS = 10;
export const MAX_SESSION_CHARS = 2300;
/** A search names nothing when more requirements than this qualify. */
export const MAX_SEARCH_REQUIREMENTS = 6;
/** Files a recursive search is matched over, and their largest size. */
const MAX_SEARCH_FILES = 300;
const MAX_SEARCH_FILE_BYTES = 1024 * 1024;
const MAX_TITLE_SYMBOL = 60;
/** Characters of the one-line id list for a busy whole file. */
const MAX_BUSY_LINE = 600;
/** Shortest identifier taken for the name of a symbol the code in view calls. */
const MIN_CALLED_NAME = 4;
/** Symbols a view names as called, and the characters of a row's reason. */
const MAX_CALLED_SYMBOLS = 8;
/** The title a row keeps. */
const MAX_ROW_TITLE = 60;

const HEADER = "Kibi requirements linked to the code in view:";
// A weak reader takes the rows for the task's rules, so the hint says they are the code's.
const HINT = `These are the rules of the code in view, not every rule of the task: kb_search the task for the others. kb_query({id:"<id>", includeBody:true}) gives a requirement's full text and why it exists.`;

/** One file as an agent sees it in a read or search. */
export type ReadView = {
  relativePath: string;
  symbols: readonly IndexedSymbol[];
  /** Lines in view; absent for a whole-file read. */
  focus?: readonly LineRange[] | undefined;
  /** Lines a search matched; present only for a search. */
  matches?: readonly number[] | undefined;
  /**
   * Symbols with requirements that the lines in view call or reference
   * without defining them in this file, most mentioned first.
   */
  called?: readonly CalledSymbol[] | undefined;
};

/** A symbol defined elsewhere that implements requirements. */
export type CalledSymbol = {
  name: string;
  /**
   * A function the lines call (the default), or a setting key they read
   * from a configuration symbol.
   */
  kind?: "call" | "setting" | undefined;
  /** For a setting: every key of the configuration symbol it belongs to. */
  siblings?: readonly string[] | undefined;
  /** Workspace-relative file that defines it. */
  relativePath: string;
  implements: readonly string[];
};

export type ReadContextInput = {
  views: readonly ReadView[];
  summarize: Summarize;
  /** Where the once-per-session markers and budget live. */
  stateDir: string | undefined;
  /**
   * Session key the markers are scoped to. A host whose context can be
   * cleared mid-session passes a key that changes with each reset.
   */
  sessionKey: string | undefined;
  /** Requirement ids a Kibi tool result already showed this session. */
  alreadyShown?: ReadonlySet<string> | undefined;
  /**
   * Firm requirements of code that imports a file in view (see
   * `downstreamFirmRequirements`), named after the rows of the code itself.
   */
  downstream?: readonly ReadDownstream[] | undefined;
};

/** A downstream firm requirement and the file in view it was found for. */
export type ReadDownstream = DownstreamCandidate & { readonly of: string };

export type ReadContext = {
  text: string;
  /** Requirement ids the text names. */
  ids: string[];
  /** Workspace-relative files the text describes. */
  paths: string[];
};

type Candidate = {
  id: string;
  symbol: string;
  relativePath: string;
  /** A firm requirement of a symbol in view. */
  firmFocus: boolean;
  /** The viewed file whose code calls the symbol, when it does. */
  via?: string;
  /** How many requirements the called symbol implements. */
  shared?: number;
  /** The row is a firm requirement of code that consumes the code in view. */
  downstream?: boolean;
  /** The row is reached through a setting key, not a call. */
  setting?: boolean;
  /** Words the requirement's title shares with the called name. */
  overlap?: number;
};

function truncate(text: string, limit: number): string {
  return text.length <= limit ? text : `${text.slice(0, limit - 1)}…`;
}

function isCurrent(summarize: Summarize, id: string): boolean {
  const summary = summarize(id);
  return !isRetiredStatus(summary.status) && summary.supersededBy === undefined;
}

function isFirm(summarize: Summarize, id: string): boolean {
  return summarize(id).firmness === "firm";
}

/** Whether a requirement records what it rests on. */
function hasRestsOn(summarize: Summarize, id: string): boolean {
  const summary = summarize(id);
  return (
    (summary.restsOn?.length ?? 0) > 0 ||
    (summary.stillRestedOn?.length ?? 0) > 0
  );
}

/** Symbols that hold at least one of the lines, with how many they hold. */
function matchedSymbols(
  symbols: readonly IndexedSymbol[],
  lines: readonly number[],
): Array<{ symbol: IndexedSymbol; count: number }> {
  return focusedSymbols(
    symbols,
    lines.map((line) => ({ start: line, end: line })),
  )
    .map((symbol) => ({
      symbol,
      count: lines.filter(
        (line) =>
          line >= Number(symbol.line) &&
          line <= Number(symbol.endLine ?? symbol.line),
      ).length,
    }))
    .sort((left, right) => right.count - left.count);
}

/**
 * Requirements of the symbols in view, best first: a search's requirements
 * by matching lines, a read's by its innermost symbol, firm before others.
 */
function rankedCandidates(view: ReadView, summarize: Summarize): Candidate[] {
  const ordered: Array<{ symbol: IndexedSymbol; weight: number }> =
    view.matches !== undefined
      ? matchedSymbols(view.symbols, view.matches).map(({ symbol, count }) => ({
          symbol,
          weight: count,
        }))
      : focusedSymbols(view.symbols, view.focus).map((symbol, index) => ({
          symbol,
          weight: -index,
        }));
  const best = new Map<string, Candidate & { weight: number }>();
  for (const { symbol, weight } of ordered) {
    for (const id of symbol.implements) {
      if (!isCurrent(summarize, id)) continue;
      // Symbols come best first, so the first one to name a requirement wins.
      if (best.has(id)) continue;
      best.set(id, {
        id,
        symbol: symbol.title,
        relativePath: view.relativePath,
        firmFocus: isFirm(summarize, id),
        weight,
      });
    }
  }
  return [...best.values()]
    .sort(
      (left, right) =>
        right.weight - left.weight ||
        Number(right.firmFocus) - Number(left.firmFocus) ||
        Number(hasRestsOn(summarize, right.id)) -
          Number(hasRestsOn(summarize, left.id)) ||
        left.id.localeCompare(right.id),
    )
    .map(({ weight: _weight, ...candidate }) => candidate);
}

/** Every current requirement of a whole file, most symbols first. */
function wholeFileCandidates(
  view: ReadView,
  summarize: Summarize,
): Candidate[] {
  const symbolsOf = new Map<string, string[]>();
  for (const symbol of view.symbols)
    for (const id of symbol.implements) {
      if (!isCurrent(summarize, id)) continue;
      symbolsOf.set(id, [...(symbolsOf.get(id) ?? []), symbol.title]);
    }
  return [...symbolsOf.entries()]
    .sort(
      ([leftId, left], [rightId, right]) =>
        right.length - left.length ||
        Number(isFirm(summarize, rightId)) -
          Number(isFirm(summarize, leftId)) ||
        Number(hasRestsOn(summarize, rightId)) -
          Number(hasRestsOn(summarize, leftId)) ||
        leftId.localeCompare(rightId),
    )
    .map(([id, symbols]) => ({
      id,
      symbol: symbols[0] as string,
      relativePath: view.relativePath,
      firmFocus: false,
    }));
}

const STOPWORDS = new Set([
  "get",
  "set",
  "is",
  "the",
  "an",
  "of",
  "to",
  "and",
  "or",
  "for",
  "in",
  "on",
  "at",
  "by",
  "with",
  "each",
  "every",
  "can",
  "are",
  "be",
]);

function stem(word: string): string {
  if (word.endsWith("ily")) return `${word.slice(0, -3)}y`;
  return word.length > 3 && word.endsWith("s") && !word.endsWith("ss")
    ? word.slice(0, -1)
    : word;
}

/** Lowercase words of a name or title: camelCase and snake_case split, plurals made singular. */
function nameWords(text: string): Set<string> {
  return new Set(
    text
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .split(/[^A-Za-z0-9]+/)
      .map((word) => word.toLowerCase())
      .filter((word) => word !== "" && !STOPWORDS.has(word))
      .map(stem),
  );
}

/** How many words the name and the requirement's title share. */
function nameOverlap(name: string, title: string | undefined): number {
  const words = nameWords(name);
  let shared = 0;
  for (const word of nameWords(title ?? "")) if (words.has(word)) shared++;
  return shared;
}

/** The fewest words a setting key must share with a requirement's title. */
const MIN_SETTING_OVERLAP = 2;

/**
 * Requirements of the symbols the lines in view call, in the order named. A
 * configuration object usually implements several unrelated requirements,
 * so a setting key is attached to a requirement only when the two are each
 * other's best match by words shared with the key's name (at least two;
 * ties stay): the key's best requirement, and the requirement's best of
 * all the keys of its configuration symbol, read in view or not. One code
 * path serves ranged reads, whole files and search matches.
 */
function calledCandidates(view: ReadView, summarize: Summarize): Candidate[] {
  const found: Candidate[] = [];
  const scoredOf = (name: string, implemented: readonly string[]) =>
    implemented
      .filter((id) => isCurrent(summarize, id))
      .map((id) => ({
        id,
        overlap: nameOverlap(name, displayTitle(summarize(id))),
      }));
  const bestForRequirement = new Map<string, number>();
  for (const called of view.called ?? [])
    if (called.kind === "setting")
      for (const key of called.siblings ?? [called.name])
        for (const { id, overlap } of scoredOf(key, called.implements))
          bestForRequirement.set(
            id,
            Math.max(bestForRequirement.get(id) ?? 0, overlap),
          );
  for (const called of view.called ?? []) {
    const setting = called.kind === "setting";
    const scored = scoredOf(called.name, called.implements);
    const best = Math.max(0, ...scored.map((entry) => entry.overlap));
    for (const { id, overlap } of scored) {
      if (
        setting &&
        (best < MIN_SETTING_OVERLAP ||
          overlap < best ||
          overlap < (bestForRequirement.get(id) ?? 0))
      )
        continue;
      found.push({
        id,
        symbol: called.name,
        relativePath: called.relativePath,
        firmFocus: false,
        via: view.relativePath,
        shared: called.implements.length,
        setting,
        overlap,
      });
    }
  }
  return found;
}

/** A recorded reason's purpose sentence, or undefined without one. */
function firstSentence(summary: ReturnType<Summarize>): string | undefined {
  return summary.why?.recorded
    ? (summary.why.purpose ?? purposeSentence(summary.why.text))
    : undefined;
}

type Ledger = { rows: number; chars: number };

function ledgerFile(stateDir: string, sessionKey: string | undefined): string {
  const key = createHash("sha256")
    .update(String(sessionKey))
    .digest("hex")
    .slice(0, 32);
  return path.join(stateDir, "read-rows", `${key}.jsonl`);
}

/** Rows and characters the read and search hooks added this session. */
function readLedger(
  stateDir: string | undefined,
  sessionKey: string | undefined,
): Ledger {
  const total: Ledger = { rows: 0, chars: 0 };
  if (!stateDir) return total;
  let text: string;
  try {
    text = fs.readFileSync(ledgerFile(stateDir, sessionKey), "utf8");
  } catch {
    return total;
  }
  for (const line of text.split("\n")) {
    try {
      const entry = JSON.parse(line) as Partial<Ledger>;
      total.rows += Number(entry.rows) || 0;
      total.chars += Number(entry.chars) || 0;
    } catch {
      // A torn or empty line counts nothing.
    }
  }
  return total;
}

function appendLedger(
  stateDir: string | undefined,
  sessionKey: string | undefined,
  entry: Ledger,
): void {
  if (!stateDir) return;
  const file = ledgerFile(stateDir, sessionKey);
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, `${JSON.stringify(entry)}\n`);
  } catch {
    // An unwritable state directory only loses the session budget.
  }
}

function slotKey(sessionKey: string | undefined, ...parts: string[]): string {
  return [String(sessionKey), "read-row", ...parts].join("\u0000");
}

/** True when the slot was claimed before, without claiming it. */
function slotTaken(stateDir: string | undefined, key: string): boolean {
  if (!stateDir) return false;
  const marker = path.join(
    stateDir,
    "shown-snippets",
    createHash("sha256").update(key).digest("hex").slice(0, 32),
  );
  return fs.existsSync(marker);
}

/** The firmness marker of a called row: a doubt names only the newest commit and a few changed names. */
function calledMarker(summary: ReturnType<Summarize>): string {
  if (summary.firmness === "firm")
    return summary.contradicted
      ? " [firm, contradicted]"
      : summary.codeChanged
        ? ` [firm, in doubt: ${describeCodeChangeShort(summary.codeChanged)}]`
        : " [firm: ask before changing]";
  return summary.firmness === "exploratory" ? " [exploratory]" : "";
}

/** The reason a row keeps before anything optional, and the most it shows. */
const MIN_ROW_WHY = 120;
const MAX_ROW_WHY = 160;
/** The reason a row falls back to when its assumption needs the room. */
const SHORT_ROW_WHY = 60;
/** Room a row gives its assumptions at least, when it has any. */
const MIN_ROW_ASSUMPTIONS = 100;
/** The title a row keeps when its room is short. */
const COMPACT_ROW_TITLE = 30;

/** The summary without its assumptions, which a row places itself. */
function withoutAssumptions(
  summary: ReturnType<Summarize>,
): ReturnType<Summarize> {
  const { restsOn: _restsOn, stillRestedOn: _stillRestedOn, ...rest } = summary;
  return rest;
}

/** The row's identity part: what the requirement says and where it comes from. */
function rowHead(
  candidate: Candidate,
  summary: ReturnType<Summarize>,
  withPath: boolean,
  maxTitle: number,
): string {
  if (candidate.downstream) {
    const title = displayTitle(summary);
    return `- ${summary.id}${calledMarker(summary)}${title ? `: ${truncate(title, maxTitle)}` : ""} — used by ${truncate(candidate.symbol, MAX_TITLE_SYMBOL)} (${path.basename(candidate.relativePath)})`;
  }
  if (candidate.via) {
    const title = displayTitle(summary);
    return `- ${summary.id}${calledMarker(summary)}${title ? `: ${truncate(title, maxTitle)}` : ""} — via ${truncate(candidate.symbol, MAX_TITLE_SYMBOL)} (${path.basename(candidate.relativePath)})`;
  }
  const where = withPath
    ? `${truncate(candidate.symbol, MAX_TITLE_SYMBOL)} (${candidate.relativePath})`
    : truncate(candidate.symbol, MAX_TITLE_SYMBOL);
  return `- ${describeEntity(withoutAssumptions(summary), undefined, maxTitle, true)} — ${where}`;
}

/**
 * A row: what the requirement says, where it comes from, what it rests on,
 * and its recorded reason's purpose sentence. The reason comes before every
 * optional part: it keeps at least {@link MIN_ROW_WHY} characters, or all of
 * a shorter sentence, cut only at a clause boundary, and a long title or the
 * file path gives way first. `room` is the row's even share of what is left
 * and `hard` all that is left in the event; a row whose reason cannot fit in
 * `hard` is not shown (undefined), so the rows ranked above it keep theirs.
 * A row of code in view keeps the full firmness detail; a called one is
 * compact and reads `via <name> (<file>)`.
 */
function rowText(
  candidate: Candidate,
  summarize: Summarize,
  withPath: boolean,
  room: number,
  hard: number,
): string | undefined {
  const summary = summarize(candidate.id);
  const why = firstSentence(summary);
  const restsOn =
    isRetiredStatus(summary.status) || summary.supersededBy !== undefined
      ? undefined
      : summary.restsOn;
  const hasWhy = why !== undefined;
  const floor = hasWhy ? clipClauseAtLeast(why, MIN_ROW_WHY, MAX_ROW_WHY) : "";
  // What a row rests on is worth more than the reason's length: when the
  // condition does not fit beside the whole floor, a shorter floor is tried.
  const shortFloor = hasWhy ? clipClause(why, SHORT_ROW_WHY) : "";
  const floors =
    shortFloor.length < floor.length ? [floor, shortFloor] : [floor];
  const whyCost = hasWhy ? "; why: ".length : 0;
  const heads = [
    rowHead(candidate, summary, withPath, MAX_ROW_TITLE),
    rowHead(candidate, summary, false, COMPACT_ROW_TITLE),
  ];
  const wanted = restsOn !== undefined && restsOn.length > 0;
  const closedRests =
    isRetiredStatus(summary.status) || summary.supersededBy !== undefined
      ? undefined
      : summary.stillRestedOn;
  const needed = wanted
    ? conditionRoom(restsOn, {
        cuedOnly: true,
        ...(why !== undefined ? { why } : {}),
      })
    : 0;
  for (const head of heads) {
    for (const [attempt, floorText] of floors.entries()) {
      const base = head.length + whyCost + floorText.length;
      if (base > hard) continue;
      // What a row rests on needs room for a clause, not a stub.
      if (wanted && hard - base < MIN_ROW_ASSUMPTIONS) continue;
      if (wanted && hard - base < needed && attempt < floors.length - 1)
        continue;
      const assumptions = wanted
        ? describeAssumptions(restsOn, {
            cuedOnly: true,
            ...(why !== undefined ? { why } : {}),
            maxChars: Math.min(
              hard - base,
              Math.max(room - base, MIN_ROW_ASSUMPTIONS, needed),
            ),
          })
        : "";
      // A row that cannot show what it rests on is left to a roomier event.
      if (wanted && assumptions === "") continue;
      // What a closed predecessor rested on goes before a longer reason.
      const closed = describeStillRestedOn(closedRests, {
        maxChars: hard - base - assumptions.length,
      });
      if (
        closedRests !== undefined &&
        closed === "" &&
        attempt < floors.length - 1
      )
        continue;
      const spare =
        Math.min(room, hard) - base - assumptions.length - closed.length;
      const wider =
        hasWhy && spare > 0
          ? clipClause(why, Math.min(MAX_ROW_WHY, floorText.length + spare))
          : floorText;
      const reason = hasWhy
        ? `; why: ${wider.length > floorText.length ? wider : floorText}`
        : "";
      return `${head}${assumptions}${closed}${reason}`;
    }
  }
  return undefined;
}

/**
 * Called candidates in the order their rows are tried: setting keys the
 * lines in view read (all lines of a whole file), then functions they call;
 * within a group firm first, then more name words shared with the title,
 * then the symbol shared by fewer requirements, then id.
 */
export function orderCalled(
  called: readonly Candidate[],
  summarize: Summarize,
): Candidate[] {
  const group = (candidate: Candidate) => (candidate.setting === true ? 0 : 1);
  return [...called].sort(
    (left, right) =>
      group(left) - group(right) ||
      Number(isFirm(summarize, right.id)) -
        Number(isFirm(summarize, left.id)) ||
      (right.overlap ?? 0) - (left.overlap ?? 0) ||
      (left.shared ?? 0) - (right.shared ?? 0) ||
      left.id.localeCompare(right.id),
  );
}

/** The one-line id list a busy whole file gets in place of its rows. */
export function busyLine(view: ReadView, ids: readonly string[]): string {
  const prefix = `- ${view.relativePath} implements ${ids.length} requirements: `;
  const suffix = "; reading a line range narrows them to the code in view.";
  const full = `${prefix}${ids.join(", ")}${suffix}`;
  if (full.length <= MAX_BUSY_LINE) return full;
  // Over budget: drop trailing ids, never the narrowing suffix.
  const kept: string[] = [];
  for (const id of ids) {
    const remaining = ids.length - (kept.length + 1);
    const tail = remaining > 0 ? ` (+${remaining} more)${suffix}` : suffix;
    if (`${prefix}${[...kept, id].join(", ")}${tail}`.length > MAX_BUSY_LINE)
      break;
    kept.push(id);
  }
  if (kept.length === 0)
    return truncate(`${prefix}+${ids.length} more${suffix}`, MAX_BUSY_LINE);
  const remaining = ids.length - kept.length;
  const tail = remaining > 0 ? ` (+${remaining} more)${suffix}` : suffix;
  return `${prefix}${kept.join(", ")}${tail}`;
}

/** What {@link appendRows} reads and extends while an event's rows are built. */
type RowsState = {
  summarize: Summarize;
  stateDir: string | undefined;
  sessionKey: string | undefined;
  alreadyShown: ReadonlySet<string>;
  ledger: Ledger;
  /** Rows the event already holds. */
  rowsShown: number;
  perEvent: number;
  eventChars: number;
  withPath: boolean;
  seen: Set<string>;
  lines: string[];
  ids: string[];
  paths: Set<string>;
};

/**
 * Adds rows in the order given, for the code in view and for code the lines
 * in view call or read a setting of, and returns how many it added. Every
 * row answers to the event's rows and characters and the session's rows,
 * never to the session's characters, so earlier hooks do not crowd out the
 * rule that governs the code now in view. The event's characters left are
 * shared evenly among the rows still to come, which sets how much of each
 * reason is kept; a row too long for what is left is skipped and the next
 * is tried.
 */
export function appendRows(
  candidates: readonly Candidate[],
  state: RowsState,
): number {
  let added = 0;
  const pool = new Set(
    candidates
      .filter(
        (candidate) =>
          !state.seen.has(candidate.id) &&
          (!state.alreadyShown.has(candidate.id) || candidate.firmFocus),
      )
      .map((candidate) => candidate.id),
  );
  for (const candidate of candidates) {
    const rows = state.rowsShown + added;
    if (rows >= state.perEvent || state.ledger.rows + rows >= MAX_SESSION_ROWS)
      break;
    if (state.seen.has(candidate.id)) continue;
    state.seen.add(candidate.id);
    if (state.alreadyShown.has(candidate.id) && !candidate.firmFocus) continue;
    const slots = Math.max(
      1,
      Math.min(
        pool.size,
        state.perEvent - rows,
        MAX_SESSION_ROWS - state.ledger.rows - rows,
      ),
    );
    pool.delete(candidate.id);
    const used = state.lines.join("\n").length + 1;
    const room = state.eventChars - used;
    const row = rowText(
      candidate,
      state.summarize,
      state.withPath,
      Math.floor(room / slots),
      room,
    );
    if (row === undefined || used + row.length > state.eventChars) continue;
    if (
      !claimSnippetSlot(state.stateDir, slotKey(state.sessionKey, candidate.id))
    )
      continue;
    state.lines.push(row);
    state.ids.push(candidate.id);
    state.paths.add(candidate.via ?? candidate.relativePath);
    added++;
  }
  return added;
}

/**
 * Rows for the code a read or search puts in view, or undefined when there
 * is nothing new to say: no symbol in view implements a current
 * requirement, all of them were already shown this session, a search
 * qualifies more than {@link MAX_SEARCH_REQUIREMENTS} requirements, or the
 * session's rows are spent. The session's characters limit only the busy
 * line and the hint, never a requirement a symbol in view implements.
 *
 * A search (views with `matches`) is judged as a whole, across its files.
 * A whole-file read lists every requirement of a file that implements at
 * most {@link MAX_WHOLE_FILE_ROWS}, and names the ids of a busier one on a
 * single line. A firm requirement of a symbol in view is shown once even
 * when a Kibi tool result already listed it.
 */
export function readContext(input: ReadContextInput): ReadContext | undefined {
  const { summarize, stateDir, sessionKey } = input;
  const alreadyShown = input.alreadyShown ?? new Set<string>();
  const ledger = readLedger(stateDir, sessionKey);
  if (ledger.rows >= MAX_SESSION_ROWS) return undefined;

  const search = input.views.filter((view) => view.matches !== undefined);
  const reads = input.views.filter((view) => view.matches === undefined);
  const candidates: Candidate[] = [];
  const busy: Array<{ view: ReadView; ids: string[] }> = [];
  const called: Candidate[] = [];
  let wholeFile = false;

  if (search.length > 0) {
    const ranked = search
      .flatMap((view) =>
        rankedCandidates(view, summarize).map((candidate, rank) => ({
          candidate,
          count:
            matchedSymbols(view.symbols, view.matches ?? []).find((entry) =>
              entry.symbol.implements.includes(candidate.id),
            )?.count ?? 0,
          rank,
        })),
      )
      .sort(
        (left, right) => right.count - left.count || left.rank - right.rank,
      );
    const distinct = new Set(ranked.map((entry) => entry.candidate.id));
    if (distinct.size <= MAX_SEARCH_REQUIREMENTS) {
      candidates.push(...ranked.map((entry) => entry.candidate));
      for (const view of search)
        called.push(...calledCandidates(view, summarize));
    }
  }
  for (const view of reads) {
    called.push(...calledCandidates(view, summarize));
    if (view.focus !== undefined) {
      candidates.push(...rankedCandidates(view, summarize));
      continue;
    }
    const all = wholeFileCandidates(view, summarize);
    if (all.length <= MAX_WHOLE_FILE_ROWS) {
      wholeFile = wholeFile || all.length > 0;
      candidates.push(...all);
    } else busy.push({ view, ids: all.map((candidate) => candidate.id) });
  }

  const perEvent =
    wholeFile && search.length === 0 && !reads.some((view) => view.focus)
      ? MAX_WHOLE_FILE_ROWS
      : MAX_ROWS_PER_EVENT;
  const eventChars =
    perEvent === MAX_WHOLE_FILE_ROWS
      ? MAX_WHOLE_FILE_EVENT_CHARS
      : MAX_EVENT_CHARS;
  const hintKey = slotKey(sessionKey, "hint");
  const hint = slotTaken(stateDir, hintKey) ? undefined : HINT;
  const withPath =
    new Set(input.views.map((view) => view.relativePath)).size > 1;

  // A firm requirement without a recorded reason asks for the person's in
  // one line after the rows: its room is kept back from the rows, so a full
  // event does not lose the ask.
  const lacksReason = (id: string): boolean => {
    const shown = summarize(id);
    return shown.firmness === "firm" && shown.why?.recorded === false;
  };
  const askable = [
    ...new Set(
      [...candidates, ...called, ...(input.downstream ?? [])]
        .map((candidate) => candidate.id)
        .filter(lacksReason),
    ),
  ];
  const reserved = missingReasonAsk(askable);
  const askRoom = reserved === undefined ? 0 : reserved.length + 1;

  const lines: string[] = [HEADER];
  const ids: string[] = [];
  const paths = new Set<string>();
  const seen = new Set<string>();
  const fixed = (extra: number) => lines.join("\n").length + extra;
  const state: RowsState = {
    summarize,
    stateDir,
    sessionKey,
    alreadyShown,
    ledger,
    rowsShown: 0,
    perEvent,
    eventChars: eventChars - askRoom,
    withPath,
    seen,
    lines,
    ids,
    paths,
  };
  // A requirement shown for code in view is not shown again as a called one.
  const inView = new Set(candidates.map((candidate) => candidate.id));
  const ordered = orderCalled(
    called.filter((candidate) => !inView.has(candidate.id)),
    summarize,
  );
  // Firm rows of the focused symbol, then the settings the lines in view
  // read, then the functions they call, then the other rows of the code in
  // view. A whole file has all its lines in view, so the order is the same.
  // A search keeps its own order, by the lines each requirement matches.
  const firmFirst = search.length === 0;
  const first = [
    ...candidates.filter((candidate) => firmFirst && candidate.firmFocus),
    ...ordered.filter((candidate) => candidate.setting === true),
    ...ordered.filter((candidate) => candidate.setting !== true),
    ...candidates.filter((candidate) => !(firmFirst && candidate.firmFocus)),
  ];
  let rows = appendRows(first, state);
  for (const { view, ids: busyIds } of busy) {
    if (ledger.rows + rows >= MAX_SESSION_ROWS) break;
    const line = busyLine(view, busyIds);
    const length = fixed(line.length + 1) + askRoom;
    if (
      length > MAX_WHOLE_FILE_EVENT_CHARS ||
      ledger.chars + length > MAX_SESSION_CHARS
    )
      continue;
    if (
      !claimSnippetSlot(
        stateDir,
        slotKey(sessionKey, "busy", view.relativePath),
      )
    )
      continue;
    lines.push(line);
    paths.add(view.relativePath);
    rows++;
  }
  // Firm requirements of code that consumes the code in view come last, so
  // they take only the room the code's own rows leave.
  rows += appendRows(
    (input.downstream ?? []).map((hit) => ({
      id: hit.id,
      symbol: hit.symbol,
      relativePath: hit.relativePath,
      firmFocus: false,
      via: hit.of,
      downstream: true,
    })),
    { ...state, rowsShown: rows },
  );
  if (rows === 0) return undefined;
  // The ask names only the requirements whose rows were shown.
  const ask = missingReasonAsk(ids.filter(lacksReason));
  if (ask !== undefined) lines.push(ask);
  // The hint goes only where it still fits; rows come first.
  const withHint = fixed((hint?.length ?? 0) + 1);
  if (
    hint &&
    withHint <= eventChars &&
    ledger.chars + withHint <= MAX_SESSION_CHARS &&
    claimSnippetSlot(stateDir, hintKey)
  )
    lines.push(hint);
  const text = lines.join("\n");
  appendLedger(stateDir, sessionKey, { rows, chars: text.length });
  return { text, ids, paths: [...paths] };
}

/**
 * The source of a JavaScript regular expression for a grep pattern: a
 * literal for `-F`, basic syntax (`\|`, `\(`, `\+` are operators, bare
 * `|()+?{}` are literal) translated, and `-w` as word bounds.
 */
/** Longest single line matched against a search regex (guards backtracking). */
const MAX_SEARCH_LINE_CHARS = 1000;
/** Longest regex source accepted before falling back to literal matching. */
const MAX_REGEX_SOURCE_CHARS = 512;
/** Time budget per resolveReadViews / matchingLines call in milliseconds. */
const MAX_SEARCH_TIME_MS = 50;

/**
 * Reject regexes that can catastrophically backtrack in JavaScript's NFA
 * engine: a group containing a quantifier or alternation that is itself
 * repeated, backreferences, or over-long patterns.
 */
function isSafeRegexSource(source: string): boolean {
  if (source.length > MAX_REGEX_SOURCE_CHARS) return false;
  const stack: Array<{ hasQuantifier: boolean; hasAlternation: boolean }> = [];
  let inClass = false;
  for (let index = 0; index < source.length; index++) {
    const char = source[index] as string;
    if (char === "\\") {
      const next = source[index + 1];
      if (next !== undefined && next >= "1" && next <= "9") return false;
      index++;
      continue;
    }
    if (inClass) {
      if (char === "]") inClass = false;
      continue;
    }
    if (char === "[") {
      inClass = true;
      continue;
    }
    if (char === "(") {
      stack.push({ hasQuantifier: false, hasAlternation: false });
      continue;
    }
    if (char === ")") {
      const frame = stack.pop();
      const next = source[index + 1];
      const quantified = next === "+" || next === "*" || next === "{";
      if (frame) {
        if (quantified && (frame.hasQuantifier || frame.hasAlternation))
          return false;
        const parent = stack.at(-1);
        if (parent) {
          if (frame.hasQuantifier || quantified) parent.hasQuantifier = true;
          if (frame.hasAlternation) parent.hasAlternation = true;
        }
      }
      continue;
    }
    const current = stack.at(-1);
    if (!current) continue;
    if (char === "|") current.hasAlternation = true;
    else if (char === "+" || char === "*" || char === "{")
      current.hasQuantifier = true;
  }
  return true;
}

export function grepRegExp(grep: ShellGrep): RegExp {
  const flags = grep.ignoreCase ? "i" : "";
  const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let source: string;
  if (grep.fixed) source = literal(grep.pattern);
  else if (grep.basic) {
    source = "";
    for (let index = 0; index < grep.pattern.length; index++) {
      const char = grep.pattern[index] as string;
      const next = grep.pattern[index + 1];
      if (char === "\\" && next !== undefined && "|()+?{}".includes(next)) {
        source += next;
        index++;
      } else if (char === "\\" && next !== undefined) {
        source += `\\${next}`;
        index++;
      } else if ("|()+?{}".includes(char)) source += `\\${char}`;
      else source += char;
    }
  } else source = grep.pattern;
  if (!isSafeRegexSource(source)) source = literal(grep.pattern);
  if (grep.word) source = `\\b(?:${source})\\b`;
  try {
    return new RegExp(source, flags);
  } catch {
    // A pattern JavaScript reads differently falls back to its words.
    return new RegExp(literal(grep.pattern), flags);
  }
}

/** 1-based numbers of the lines of a file that a search matches. */
export function matchingLines(
  absolute: string,
  grep: ShellGrep,
  deadlineMs = Date.now() + MAX_SEARCH_TIME_MS,
): number[] {
  const pattern = grepRegExp(grep);
  const content = readText(absolute);
  if (content === undefined || content.length > MAX_SEARCH_FILE_BYTES)
    return [];
  const lines: number[] = [];
  for (const [index, line] of content.split("\n").entries()) {
    if (Date.now() > deadlineMs) break;
    if (line.length > MAX_SEARCH_LINE_CHARS) continue;
    if (pattern.test(line)) lines.push(index + 1);
  }
  return lines;
}

/** Linked files under a directory, workspace-relative. */
function linkedFilesUnder(
  files: Readonly<Record<string, readonly IndexedSymbol[]>>,
  relativeDirectory: string,
): string[] {
  const prefix = relativeDirectory === "" ? "" : `${relativeDirectory}/`;
  return Object.keys(files)
    .filter(
      (file) =>
        file.startsWith(prefix) &&
        implementedRequirementIds(files[file] ?? []).length > 0,
    )
    .sort()
    .slice(0, MAX_SEARCH_FILES);
}

export type ResolveInput = {
  workspaceRoot: string;
  /** Workspace-relative source file -> symbols with relationships. */
  files: Readonly<Record<string, readonly IndexedSymbol[]>>;
  /** Only workspace source files are described (no `.kb/`, no other). */
  isSource: (relativePath: string) => boolean;
  /** Keeps a file a search's glob or type filter admits. */
  admits?: ((relativePath: string) => boolean) | undefined;
};

function relativeTo(root: string, absolute: string): string | undefined {
  const relative = path.relative(root, absolute).split(path.sep).join("/");
  if (relative.startsWith("..") || path.isAbsolute(relative)) return undefined;
  return relative;
}

const IDENTIFIER = /[A-Za-z_$][\w$]*/g;

type CalledIndex = Map<
  string,
  {
    file: string;
    implements: string[];
    kind: "call" | "setting";
    siblings?: string[];
  } | null
>;
/** Names of constants and shapes that are data, not behaviour, when called. */
const SHAPE_NAME = /(?:Schema|Type|Props|Dto)$/;

/**
 * Plain-named symbols that implement requirements, by name, and the setting
 * keys of the configuration symbols that do (a requirement often links only
 * to the setting while the code that reads it applies the rule). A name
 * defined in more than one file or symbol is ambiguous and stands for none
 * of them.
 */
function calledIndex(
  files: Readonly<Record<string, readonly IndexedSymbol[]>>,
  workspaceRoot: string,
): CalledIndex {
  const index: CalledIndex = new Map();
  const add = (
    name: string,
    file: string,
    ids: string[],
    kind: "call" | "setting",
    siblings?: string[],
  ) =>
    index.set(
      name,
      index.has(name)
        ? null
        : { file, implements: ids, kind, ...(siblings ? { siblings } : {}) },
    );
  for (const [file, symbols] of Object.entries(files)) {
    const config = isConfigurationFile(file);
    let content: string | undefined;
    for (const symbol of symbols) {
      if (symbol.implements.length === 0) continue;
      if (
        symbol.title.length >= MIN_CALLED_NAME &&
        /^[A-Za-z_$][\w$]*$/.test(symbol.title) &&
        symbol.role !== "type-shape" &&
        !SHAPE_NAME.test(symbol.title)
      )
        add(symbol.title, file, symbol.implements, "call");
      if (!config) continue;
      content ??= viewText(path.join(workspaceRoot, file)) ?? "";
      const lines = content.split("\n");
      const first = Number(symbol.line);
      const text = Number.isFinite(first)
        ? lines.slice(first - 1, Number(symbol.endLine ?? first)).join("\n")
        : content;
      const keys = settingKeys(text).filter((key) => key !== symbol.title);
      for (const key of keys)
        add(key, file, symbol.implements, "setting", keys);
    }
  }
  return index;
}

/**
 * The symbols with requirements that the lines in view mention without
 * defining them in this file, most mentioned first.
 */
function calledSymbols(
  index: CalledIndex,
  file: string,
  symbols: readonly IndexedSymbol[],
  content: string | undefined,
  inView: (line: number) => boolean,
): CalledSymbol[] {
  if (content === undefined || index.size === 0) return [];
  const own = new Set(symbols.map((symbol) => symbol.title));
  const counts = new Map<string, number>();
  for (const [position, line] of content.split("\n").entries()) {
    if (line.length > MAX_SEARCH_LINE_CHARS || !inView(position + 1)) continue;
    for (const match of line.matchAll(IDENTIFIER)) {
      const name = match[0];
      const target = index.get(name);
      if (!target || target.file === file || own.has(name)) continue;
      // A function counts when the lines call it, not when they mention it.
      if (
        target.kind === "call" &&
        !/^\s*\(/.test(line.slice((match.index as number) + name.length))
      )
        continue;
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort(([left, a], [right, b]) => b - a || left.localeCompare(right))
    .slice(0, MAX_CALLED_SYMBOLS)
    .map(([name]) => {
      const target = index.get(name) as NonNullable<
        ReturnType<CalledIndex["get"]>
      >;
      return {
        name,
        kind: target.kind,
        ...(target.siblings ? { siblings: target.siblings } : {}),
        relativePath: target.file,
        implements: target.implements,
      };
    });
}

/** The source of a file a view reads, or undefined when it is too large. */
function viewText(absolute: string): string | undefined {
  const content = readText(absolute);
  return content === undefined || content.length > MAX_SEARCH_FILE_BYTES
    ? undefined
    : content;
}

/**
 * The views of workspace files that shell reads (or a search tool's paths
 * and pattern) put in view: a search becomes the lines it matches in each
 * file it covers, a ranged read its lines, anything else the whole file. A
 * file is in view when a symbol in it implements a requirement or the lines
 * in view call such a symbol of another file; other files are left out. A
 * recursive search covers only the files with linked symbols.
 */
export function resolveReadViews(
  reads: readonly ShellRead[],
  input: ResolveInput,
): ReadView[] {
  const views = new Map<string, ReadView>();
  const deadlineMs = Date.now() + MAX_SEARCH_TIME_MS;
  const index = calledIndex(input.files, input.workspaceRoot);
  for (const read of reads) {
    const relative = relativeTo(input.workspaceRoot, read.absolute);
    if (relative === undefined) continue;
    if (read.grep) {
      const targets = read.directory
        ? linkedFilesUnder(input.files, relative)
        : [relative];
      for (const file of targets) {
        if (Date.now() > deadlineMs) break;
        if (!input.isSource(file) || !(input.admits?.(file) ?? true)) continue;
        const symbols = input.files[file] ?? [];
        const linked = implementedRequirementIds(symbols).length > 0;
        if (!linked && index.size === 0) continue;
        const matches = matchingLines(
          path.join(input.workspaceRoot, file),
          read.grep,
          deadlineMs,
        );
        if (matches.length === 0) continue;
        const hit = new Set(matches);
        const called = calledSymbols(
          index,
          file,
          symbols,
          viewText(path.join(input.workspaceRoot, file)),
          (line) => hit.has(line),
        );
        if (!linked && called.length === 0) continue;
        views.set(file, {
          relativePath: file,
          symbols,
          matches,
          ...(called.length > 0 ? { called } : {}),
        });
      }
      continue;
    }
    if (read.directory || !input.isSource(relative)) continue;
    const symbols = input.files[relative] ?? [];
    const linked = implementedRequirementIds(symbols).length > 0;
    if (!linked && index.size === 0) continue;
    if (views.has(relative)) continue;
    const focus = read.focus;
    const called = calledSymbols(
      index,
      relative,
      symbols,
      viewText(path.join(input.workspaceRoot, relative)),
      (line) =>
        focus === undefined ||
        focus.some((range) => range.start <= line && line <= range.end),
    );
    if (!linked && called.length === 0) continue;
    views.set(relative, {
      relativePath: relative,
      symbols,
      ...(focus ? { focus } : {}),
      ...(called.length > 0 ? { called } : {}),
    });
  }
  return [...views.values()];
}

/**
 * A glob filter as a test on workspace-relative paths: `**` crosses
 * directories, `*` and `?` stay inside one, `{a,b}` is a choice. A pattern
 * without a slash matches the file name anywhere, as grep and rg read it.
 */
export function globFilter(glob: string): (relativePath: string) => boolean {
  let source = "";
  let depth = 0;
  for (let index = 0; index < glob.length; index++) {
    const char = glob[index] as string;
    if (char === "*" && glob[index + 1] === "*") {
      source += ".*";
      index++;
      if (glob[index + 1] === "/") index++;
    } else if (char === "*") source += "[^/]*";
    else if (char === "?") source += "[^/]";
    else if (char === "{") {
      source += "(?:";
      depth++;
    } else if (char === "}" && depth > 0) {
      source += ")";
      depth--;
    } else if (char === "," && depth > 0) source += "|";
    else source += char.replace(/[.+^$()|[\]\\]/g, "\\$&");
  }
  const anchored = glob.includes("/")
    ? new RegExp(`^${source}$`)
    : new RegExp(`(?:^|/)${source}$`);
  return (relativePath) => anchored.test(relativePath);
}

export type HookRowsInput = ResolveInput & {
  summarize: Summarize;
  stateDir: string | undefined;
  sessionKey: string | undefined;
  /** Requirement ids a Kibi tool result showed this session. */
  shownIds?: Iterable<string> | undefined;
  /** Files a Kibi tool result listed (`kb_query` with `sourceFile`). */
  shownPaths?: ReadonlySet<string> | undefined;
};

/**
 * Rows for what shell reads or a search tool put in view, for a host hook:
 * the reads resolved to linked source files, then {@link readContext}, with
 * a file Kibi already listed, or whose shared edit snippet this session
 * showed (see `editKnowledgeContext`), counted as showing its requirements.
 */
export function hookReadRows(
  reads: readonly ShellRead[],
  input: HookRowsInput,
): ReadContext | undefined {
  const views = resolveReadViews(reads, input);
  const downstream = downstreamForReads(reads, input);
  if (views.length === 0 && downstream.length === 0) return undefined;
  const alreadyShown = new Set(input.shownIds ?? []);
  for (const view of views)
    if (
      input.shownPaths?.has(view.relativePath) ||
      // The shared edit snippet already named this file's requirements.
      slotTaken(
        input.stateDir,
        `${String(input.sessionKey)}\u0000edit\u0000${view.relativePath}`,
      )
    )
      for (const id of implementedRequirementIds(view.symbols))
        alreadyShown.add(id);
  return readContext({
    views,
    summarize: input.summarize,
    stateDir: input.stateDir,
    sessionKey: input.sessionKey,
    alreadyShown,
    downstream,
  });
}

/** Most downstream rows one read event names. */
const MAX_DOWNSTREAM_ROWS = 2;

/**
 * Firm requirements of code that imports a file the reads open directly
 * (not a search or a directory), at most {@link MAX_DOWNSTREAM_ROWS}.
 */
function downstreamForReads(
  reads: readonly ShellRead[],
  input: HookRowsInput,
): ReadDownstream[] {
  const found: ReadDownstream[] = [];
  const seen = new Set<string>();
  const opened = new Set<string>();
  for (const read of reads) {
    if (read.directory || read.grep) continue;
    const relative = relativeTo(input.workspaceRoot, read.absolute);
    if (relative === undefined || opened.has(relative)) continue;
    opened.add(relative);
    if (!input.isSource(relative) || !(input.admits?.(relative) ?? true))
      continue;
    for (const hit of downstreamFirmRequirements({
      workspaceRoot: input.workspaceRoot,
      relativePath: relative,
      files: input.files,
      summarize: input.summarize,
      maxResults: MAX_DOWNSTREAM_ROWS,
      inView: symbolNamesInView(input.files[relative] ?? [], read.focus),
    })) {
      if (seen.has(hit.id)) continue;
      seen.add(hit.id);
      found.push({ ...hit, of: relative });
      if (found.length >= MAX_DOWNSTREAM_ROWS) return found;
    }
  }
  return found;
}

/**
 * A search tool call (Grep, grep_search and the like) as a shell read: its
 * pattern over its path (a file or a directory searched recursively),
 * resolved against `cwd`, or over `cwd` itself. Undefined without a pattern
 * or when the path does not exist.
 */
export function searchToolRead(search: {
  pattern: unknown;
  path?: unknown;
  cwd: string;
  ignoreCase?: boolean | undefined;
  /** The pattern is literal text, not a regular expression. */
  fixed?: boolean | undefined;
}): ShellRead | undefined {
  if (typeof search.pattern !== "string" || search.pattern.length === 0)
    return undefined;
  const absolute =
    typeof search.path === "string" && search.path.trim().length > 0
      ? path.resolve(search.cwd, search.path)
      : search.cwd;
  let directory: boolean;
  try {
    directory = fs.statSync(absolute).isDirectory();
  } catch {
    return undefined;
  }
  return {
    absolute,
    directory,
    grep: {
      pattern: search.pattern,
      ignoreCase: search.ignoreCase === true,
      fixed: search.fixed === true,
      basic: false,
      word: false,
    },
  };
}

/** Most other requirements a result lists for the code path of a firm one. */
export const MAX_OTHER_RULES = 5;

/** Characters the listing may take in a result, rows included. */
export const MAX_OTHER_RULES_CHARS = 1500;

const MAX_OTHER_STATEMENT = 110;
const MAX_OTHER_REASON = 130;

/** How the code path of a firm requirement reaches another requirement. */
export type OtherRuleVia = {
  /**
   * `same_file`: a symbol in the same file as the firm requirement's code
   * implements it. `call`: code of the firm requirement calls a symbol that
   * implements it. `setting`: that code reads a setting it is linked to.
   */
  kind: "same_file" | "call" | "setting";
  symbol: string;
  file: string;
};

/** A current requirement on the same code path as a firm one. */
export type OtherRule = {
  id: string;
  firmness?: string;
  /** The statement, cut to a line. */
  statement: string;
  /** The purpose sentence of its recorded reason; absent when none is recorded. */
  reason?: string;
  via: OtherRuleVia;
};

export type OtherRulesInput = {
  workspaceRoot: string;
  /** The firm requirements whose code path is listed. */
  requirementIds: readonly string[];
  /** Workspace-relative source file -> symbols with relationships. */
  files: Readonly<Record<string, readonly IndexedSymbol[]>>;
  summarize: Summarize;
};

/** True for a symbol of the firm requirements' code, and for lines it holds. */
function ownLines(
  symbols: readonly IndexedSymbol[],
  own: ReadonlySet<string>,
): (line: number) => boolean {
  const ranges = symbols
    .filter((symbol) => symbol.implements.some((id) => own.has(id)))
    .map((symbol) =>
      symbol.line === undefined
        ? undefined
        : { start: symbol.line, end: symbol.endLine ?? symbol.line },
    );
  // A symbol without coordinates stands for the whole file.
  if (ranges.some((range) => range === undefined)) return () => true;
  return (line) =>
    ranges.some(
      (range) =>
        range !== undefined && range.start <= line && line <= range.end,
    );
}

/**
 * The other current requirements on the code path of firm requirements, best
 * first, at most MAX_OTHER_RULES within MAX_OTHER_RULES_CHARS: those
 * implemented by symbols in the same files as the firm requirements' symbols
 * (ranked as the rows of a whole file are: most symbols, firm, then what the
 * requirement rests on), then those the firm requirements' code calls or
 * reads settings for (ranked as the rows of called symbols are). A setting the
 * firm requirement's own symbols read comes before the rest of the file, and
 * one that other code of the same files reads comes last. A row that
 * does not fit loses its reason, then the listing ends.
 */
export function otherRulesOnCodePath(input: OtherRulesInput): OtherRule[] {
  const own = new Set(input.requirementIds);
  const sameFile: Candidate[] = [];
  const called: Candidate[] = [];
  // Settings read by code of these files outside the firm requirements' own
  // symbols: a requirement linked only to the setting is still on the path.
  const elsewhere: Candidate[] = [];
  const index = calledIndex(input.files, input.workspaceRoot);
  for (const [file, symbols] of Object.entries(input.files)) {
    if (!symbols.some((symbol) => symbol.implements.some((id) => own.has(id))))
      continue;
    sameFile.push(
      ...wholeFileCandidates(
        { relativePath: file, symbols },
        input.summarize,
      ).filter((candidate) => !own.has(candidate.id)),
    );
    const content = viewText(path.join(input.workspaceRoot, file));
    const calls = calledSymbols(
      index,
      file,
      symbols,
      content,
      ownLines(symbols, own),
    );
    called.push(
      ...calledCandidates(
        { relativePath: file, symbols, called: calls },
        input.summarize,
      ).filter((candidate) => !own.has(candidate.id)),
    );
    const everywhere = calledSymbols(
      index,
      file,
      symbols,
      content,
      () => true,
    ).filter(
      (reached) =>
        reached.kind === "setting" &&
        !calls.some((own) => own.name === reached.name),
    );
    elsewhere.push(
      ...calledCandidates(
        { relativePath: file, symbols, called: everywhere },
        input.summarize,
      ).filter((candidate) => !own.has(candidate.id)),
    );
  }
  const ordered = orderCalled(called, input.summarize);
  const rules: OtherRule[] = [];
  let used = 0;
  for (const candidate of [
    // A setting read by the firm requirement's own code is the surest link.
    ...ordered.filter((candidate) => candidate.setting === true),
    ...sameFile,
    ...ordered.filter((candidate) => candidate.setting !== true),
    ...orderCalled(elsewhere, input.summarize),
  ]) {
    if (rules.length >= MAX_OTHER_RULES) break;
    if (rules.some((rule) => rule.id === candidate.id)) continue;
    const summary = input.summarize(candidate.id);
    const reason = firstSentence(summary);
    const rule: OtherRule = {
      id: candidate.id,
      ...(summary.firmness === undefined ? {} : { firmness: summary.firmness }),
      statement: clipClause(
        (summary.statement ?? displayTitle(summary) ?? candidate.id)
          .replace(/\s+/g, " ")
          .trim(),
        MAX_OTHER_STATEMENT,
      ),
      ...(reason === undefined
        ? {}
        : { reason: clipClause(reason, MAX_OTHER_REASON) }),
      via: {
        kind:
          candidate.via === undefined
            ? "same_file"
            : candidate.setting === true
              ? "setting"
              : "call",
        symbol: candidate.symbol,
        file: candidate.relativePath,
      },
    };
    const fits = (row: OtherRule) =>
      used + otherRuleLine(row).length + 1 <= MAX_OTHER_RULES_CHARS;
    if (fits(rule)) {
      rules.push(rule);
      used += otherRuleLine(rule).length + 1;
      continue;
    }
    const { reason: _dropped, ...bare } = rule;
    if (!fits(bare)) break;
    rules.push(bare);
    used += otherRuleLine(bare).length + 1;
  }
  return rules;
}

/** One listed requirement as a line: id, statement, reason and how the code path reaches it. */
export function otherRuleLine(rule: OtherRule): string {
  const where =
    rule.via.kind === "same_file"
      ? `same file as ${rule.via.symbol} (${rule.via.file})`
      : `${rule.via.kind === "setting" ? "setting read" : "called"}: ${rule.via.symbol} (${rule.via.file})`;
  const firm = rule.firmness === "firm" ? " [firm]" : "";
  return `- ${rule.id}${firm}: ${rule.statement}; why: ${rule.reason ?? "no reason recorded"} (${where})`;
}

/**
 * The line that asks for one question: the change touches several rules on
 * one code path, and the person is asked once about all of them, not once
 * per rule.
 */
export function otherRulesQuestion(rules: readonly OtherRule[]): string {
  return `Ask the person one question that names every requirement here the change touches (${rules.map((rule) => rule.id).join(", ")}), together with the firm one; not one question per rule.`;
}

/** The listing of other requirements as text, with the question to ask; empty for none. */
export function describeOtherRules(rules: readonly OtherRule[]): string {
  return rules.length === 0
    ? ""
    : `Other current requirements on the same code path:\n${rules.map(otherRuleLine).join("\n")}\n${otherRulesQuestion(rules)}`;
}
