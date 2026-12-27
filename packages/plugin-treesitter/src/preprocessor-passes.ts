// Reads a C, C++ or C# file whose conditionals cut its syntax: a reading for
// each way the conditions of those come out. Blanking keeps lines and columns.
import {
  type Directive,
  directiveAt,
  keepComments,
  readSource,
} from "./preprocessor-idioms.js";

// Past any of these no pass is made, the same on every machine: passes, their
// text, the nodes they read (sized by the file as written) and nesting.
const MAX_PASSES = 32;
const MAX_PASS_CODE_UNITS = 800_000;
const MAX_PASS_NODES = 150_000;
const MAX_NESTING = 64;

export interface Conditional {
  /** The lines of `#if`, each `#elif` and `#else`, then `#endif`, from 0. */
  readonly directives: number[];
  /** The last line of each directive, past the lines it continues on. */
  readonly ends: number[];
}

// A C# line may start with `??=`, which the reader would take for a directive.
const sourceOf = (content: string, csharp: boolean) =>
  readSource(csharp ? content.replaceAll("??=", "  =") : content);

const OPENS = new Set(["if", "ifdef", "ifndef"]);
const SPLITS = new Set(["else", "elif", "elifdef", "elifndef"]);

/** The conditionals in the order they open; undefined if they do not pair. */
export function conditionals(
  content: string,
  csharp = false,
  source = sourceOf(content, csharp),
): Conditional[] | undefined {
  const { code, goesOn } = source;
  // C and C++ have two trigraphs that can change a directive, by the build
  // mode: `??=` for its `#`, and `??/` for a backslash that continues a line.
  if (
    !csharp &&
    (code.some((line) => /^\s*\?\?=/.test(line)) ||
      /\?\?\/[ \t\r]*$/m.test(content))
  )
    return undefined;
  const found: Conditional[] = [];
  const open: Conditional[] = [];
  for (let line = 0; line < code.length; line += 1) {
    const directive = directiveAt(code, line);
    if (directive === undefined) continue;
    let end = line;
    // By a backslash, or by a comment still open; never past the last line.
    while (goesOn[end] && end + 1 < code.length) end += 1;
    if (OPENS.has(directive.name)) {
      const conditional = { directives: [line], ends: [end] };
      found.push(conditional);
      open.push(conditional);
    } else if (SPLITS.has(directive.name) || directive.name === "endif") {
      const conditional = directive.name === "endif" ? open.pop() : open.at(-1);
      if (conditional === undefined) return undefined;
      conditional.directives.push(line);
      conditional.ends.push(end);
    }
    line = end;
  }
  return open.length === 0 ? found : undefined;
}

/** A directive: the branch of its conditional that it opens. */
interface Turn {
  readonly line: number;
  readonly branch: number;
  readonly conditional: Conditional;
}

/** The directives of the conditionals in the order they are written. */
function turns(all: readonly Conditional[]): Turn[] {
  return all
    .flatMap((conditional) =>
      conditional.directives.map((line, branch) => ({
        line,
        branch,
        conditional,
      })),
    )
    .sort((a, b) => a.line - b.line);
}

/** Whether this is the `#endif`, which opens no branch. */
const closes = ({ branch, conditional }: Turn): boolean =>
  branch === conditional.directives.length - 1;

/** Where a conditional or a line sits: in this branch of a conditional. */
interface Place {
  readonly conditional: Conditional;
  readonly branch: number;
}

interface Held extends Place {
  readonly around: Held | undefined;
}

/** Tells whether two lines are in two branches of one conditional. */
export function exclusive(
  all: readonly Conditional[],
): (one: number, other: number) => boolean {
  const held = new Map<number, Held | undefined>();
  let inner: Held | undefined;
  let from = 0;
  for (const turn of turns(all)) {
    const { line, branch, conditional } = turn;
    // A directive's own line goes with the branch it opens.
    for (let at = from; at < line; at += 1) held.set(at, inner);
    const around = branch === 0 ? inner : (inner as Held).around;
    inner = closes(turn) ? around : { conditional, branch, around };
    from = line;
  }
  return (one, other) => {
    const first = new Map<Conditional, number>();
    for (let at = held.get(one); at !== undefined; at = at.around)
      first.set(at.conditional, at.branch);
    for (let at = held.get(other); at !== undefined; at = at.around)
      if ((first.get(at.conditional) ?? at.branch) !== at.branch) return true;
    return false;
  };
}

/** What a name can be to the preprocessor, as bits of a set. */
const UNDEFINED = 1;
const ZERO = 2;
const NONZERO = 4;
const ANY = UNDEFINED | ZERO | NONZERO;
const DEFINED = ZERO | NONZERO;

/** One condition: true when what `key` stands for is in `truth`. */
interface Condition {
  readonly key: string;
  readonly truth: number;
  /** The names it tests, and whether it is more than one test of one name. */
  readonly names: readonly string[];
  readonly opaque: boolean;
}

const ONE_NAME = /^(defined\b)?\s*(?:\(\s*)?([A-Za-z_]\w*)\s*\)?$/;

/** The condition of a directive; `#else` and `#endif` have none. */
function literal(name: string, rest: string, line: number): Condition {
  const one = (key: string, truth: number) => ({
    key,
    truth,
    names: [key],
    opaque: false,
  });
  if (name.endsWith("def"))
    return one(
      (/^\w*/.exec(rest) as RegExpExecArray)[0],
      name.endsWith("ndef") ? UNDEFINED : DEFINED,
    );
  const negated = rest.startsWith("!");
  const test = rest.slice(negated ? 1 : 0).trim();
  // A constant is a branch of its own: every branch is read.
  if (/^(?:0|1|true|false)$/.test(test)) return one(`#${line}`, DEFINED);
  const found = ONE_NAME.exec(test);
  if (found === null)
    return {
      key: `?${rest.replace(/\s/g, "")}`,
      truth: DEFINED,
      names: Array.from(
        rest.matchAll(/\b(?!defined\b)[A-Za-z_]\w*/g),
        ([name]) => name,
      ),
      opaque: true,
    };
  const truth = found[1] === undefined ? NONZERO : DEFINED;
  return one(found[2] as string, negated ? ANY ^ truth : truth);
}

interface Read {
  readonly conditional: Conditional;
  /** The condition of each branch that has one. */
  readonly tests: readonly Condition[];
  /** Whether no branch is `#else`, so that all may be left out. */
  readonly open: boolean;
  readonly kind: "chosen" | "whole" | "fragment";
  readonly within: Place | undefined;
}

/** What the names of the conditions can be in one reading. */
type Reading = ReadonlyMap<string, number>;

const BRACKETS = /[()[\]{}]/g;
const OPENERS = /[([{]/;
// What no locator ever holds: attributes, access labels and these words. Any
// other word, an upper-case one too, may be part of a name or a signature.
const HARMLESS =
  /\[\[[^\]]*\]\]|(?:__attribute__|__declspec|alignas)\s*\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)|^(?:\[[^\]]*\]\s*)+|\b(?:public|private|protected|signals|slots)\s*:(?!:)|\btemplate\s*<(?:[^<>]|<[^<>]*>)*>|\b(?:static|inline|extern(?: 0+)?|virtual|explicit|friend|constexpr|public|private|protected|internal|sealed|partial|unsafe|new|override|async|readonly|abstract|__inline__|__inline|__forceinline|__cdecl|__stdcall|__fastcall|__extension__)\b/g;
// Operands joined by `||` or `|`, waiting for the next: no declaration.
const OPERANDS = /^(?:[\w.=!]+(?: +[\w.=!]+)* *\|{1,2} *)+$/;
const LIST_ENTRIES = /^(?:\w+(?: = [^,;{}()]+)?, ?)+$/;
// What joins a text to the one before it.
const JOINS_BEFORE = /^(?:[,.=?&|<>({]|->|:(?!:)|else\b|catch\b)/;
const ENDS_WHOLE = /[;}]$|\b(?:default *|case\b[^?;{}]*):$/;
// Where a word can be part of a signature or a name: `(`, `[` and `<` open a
// place for them, and a statement's end closes every `<`.
const NAMING = /[()[\];{}]|[\w>] *<(?![<=])|(?<!-)>/g;

/** Whole declarations, words no locator depends on, or a part of something. */
function branchKind(text: string, naming: boolean) {
  let depth = 0;
  for (const [mark] of text.matchAll(BRACKETS)) {
    depth += OPENERS.test(mark) ? 1 : -1;
    if (depth < 0) return "chosen";
  }
  if (depth !== 0) return "chosen";
  const rest = text.replace(HARMLESS, "").trim();
  // Where words name things, none takes turns.
  if (rest === "" || LIST_ENTRIES.test(text) || OPERANDS.test(text))
    return text !== "" && naming ? "chosen" : undefined;
  return !JOINS_BEFORE.test(rest) && ENDS_WHOLE.test(rest) ? "whole" : "chosen";
}

/** What the conditionals of a file say, in the order they open. */
function reads(
  source: ReturnType<typeof readSource>,
  all: readonly Conditional[],
): Read[] | Conditional {
  const { code, goesOn } = source;
  // The text of each line that is not part of a directive.
  const lines = source.statements.split("\n").map((line) => line.trim());
  for (const first of code.keys()) {
    if (directiveAt(code, first) === undefined) continue;
    lines[first] = "";
    for (let line = first; goesOn[line]; line += 1) lines[line + 1] = "";
  }
  // Whether the words of a line may name something, by what comes before it.
  const naming: boolean[] = [];
  let brackets = 0;
  let angles = 0;
  let named = false;
  for (const text of lines) {
    naming.push(brackets > 0 || angles > 0 || named);
    if (text !== "") named = /\boperator$/.test(text);
    for (const [mark] of text.matchAll(NAMING)) {
      if (OPENERS.test(mark) && mark !== "{") brackets += 1;
      else if (mark === ")" || mark === "]")
        brackets = Math.max(0, brackets - 1);
      else if (mark.endsWith("<")) angles += 1;
      else if (mark === ">") angles = Math.max(0, angles - 1);
      else angles = 0;
    }
  }
  const stack: Place[] = [];
  const within = new Map<Conditional, Place | undefined>();
  for (const turn of turns(all)) {
    const { branch, conditional } = turn;
    if (branch === 0) {
      if (stack.length >= MAX_NESTING) return conditional;
      within.set(conditional, stack.at(-1));
      stack.push({ conditional, branch });
    } else {
      stack.pop();
      if (!closes(turn)) stack.push({ conditional, branch });
    }
  }
  const found = all.map((conditional): Read => {
    const { directives, ends } = conditional;
    const heads = directives
      .slice(0, -1)
      .map((line) => ({ line, ...directiveAt(code, line) }));
    const kinds = heads.map((_, branch) =>
      branchKind(
        lines
          .slice((ends[branch] as number) + 1, directives[branch + 1])
          .filter(Boolean)
          .join(" "),
        naming[directives[0] as number] as boolean,
      ),
    );
    const tested = heads.filter(({ name }) => name !== "else");
    return {
      conditional,
      tests: tested.map(({ name, rest, line }) =>
        literal(name as string, rest as string, line),
      ),
      open: tested.length === heads.length,
      kind:
        (["chosen", "whole"] as const).find((kind) => kinds.includes(kind)) ??
        "fragment",
      within: within.get(conditional),
    };
  });
  return tiedAround(found);
}

// One that asks what one around it asks is chosen with it, to tie them.
function tiedAround(read: readonly Read[]): Read[] {
  const of = new Map(read.map((item) => [item.conditional, item]));
  const chosen = new Set<Conditional>();
  for (const item of read)
    for (let at = item.within; at !== undefined; ) {
      const around = of.get(at.conditional) as Read;
      const shared = around.tests.some((one) =>
        item.tests.some((other) => one.key === other.key),
      );
      if (shared && item.kind !== "fragment")
        chosen.add(item.conditional).add(around.conditional);
      at = around.within;
    }
  return read.map((item) =>
    chosen.has(item.conditional) ? { ...item, kind: "chosen" } : item,
  );
}

/** What the names are when this branch is taken; past the last, `#else`. */
function taken(
  { tests }: Read,
  branch: number,
  names: ReadonlyMap<string, number>,
): ReadonlyMap<string, number> | undefined {
  const next = new Map(names);
  for (const [index, { key, truth }] of tests.slice(0, branch + 1).entries()) {
    const left =
      (next.get(key) ?? ANY) & (index === branch ? truth : ANY ^ truth);
    if (left === 0) return undefined;
    next.set(key, left);
  }
  return next;
}

/** Whether a build with these names may take the branch. */
const possible = (
  read: Read,
  branch: number,
  names: ReadonlyMap<string, number>,
  never: ReadonlySet<number>,
): boolean =>
  !never.has(read.conditional.directives[branch] as number) &&
  taken(read, branch, names) !== undefined;

/** Whether the conditional is in a branch these names leave possible. */
function reached(
  { within }: Read,
  names: ReadonlyMap<string, number>,
  of: ReadonlyMap<Conditional, Read>,
  never: ReadonlySet<number>,
): boolean {
  if (within === undefined) return true;
  const around = of.get(within.conditional) as Read;
  return (
    possible(around, within.branch, names, never) &&
    reached(around, names, of, never)
  );
}

/** Every way the chosen conditionals come out, or the one past `limit`. */
function readings(
  all: readonly Read[],
  of: ReadonlyMap<Conditional, Read>,
  never: ReadonlySet<number>,
  limit: number,
): Reading[] | Conditional {
  let found: Reading[] = [new Map()];
  for (const read of all) {
    if (read.kind !== "chosen") continue;
    const { conditional } = read;
    if (read.tests.length > 2 * MAX_PASSES) return conditional;
    const next: Reading[] = [];
    for (const names of found) {
      if (!reached(read, names, of, never)) {
        next.push(names);
        continue;
      }
      // With no `#else`, the last of these takes no branch.
      for (
        let branch = 0;
        branch <= conditional.directives.length - 2 + (read.open ? 1 : 0);
        branch += 1
      )
        if (possible(read, branch, names, never))
          next.push(taken(read, branch, names) as Reading);
      if (next.length > limit) return conditional;
    }
    found = next;
  }
  return found;
}

/** Where conditions of one name cannot be tied, or it is defined between. */
function untied(
  source: ReturnType<typeof readSource>,
  all: readonly Read[],
): Conditional | undefined {
  const tests = all.flatMap((read) =>
    read.kind === "fragment"
      ? []
      : read.tests.map((test) => ({ read, ...test })),
  );
  const byName = new Map<string, typeof tests>();
  for (const test of tests)
    for (const name of test.names) {
      const same = byName.get(name);
      if (same === undefined) byName.set(name, [test]);
      else same.push(test);
    }
  const { code } = source;
  for (const [name, same] of byName) {
    const odd = same.find(({ opaque }) => opaque);
    if (
      odd !== undefined &&
      same.some(({ key }) => key !== odd.key) &&
      same.some(({ read }) => read.kind === "chosen")
    )
      return odd.read.conditional;
    // Defined anywhere before the last test, the name may not be what the
    // build was given.
    const last = (same.at(-1) as (typeof same)[number]).read.conditional;
    const defines = code.slice(0, last.directives[0]).some((_, line) => {
      const found = directiveAt(code, line);
      return (
        (found?.name === "define" || found?.name === "undef") &&
        found.rest.split(/\b/)[0] === name
      );
    });
    if (defines) return last;
  }
  return undefined;
}

/** The file with no directive and only the branches that are kept. */
function passText(
  lines: readonly string[],
  kept: ReadonlyMap<Conditional, readonly number[]>,
): string {
  const text = [...lines];
  const blank = (from: number, to: number) => {
    for (let line = from; line <= to; line += 1)
      text[line] = (text[line] as string).replace(/[^\r]/g, " ");
  };
  for (const [conditional, branches] of kept) {
    const { directives, ends } = conditional;
    for (const [index, at] of directives.entries())
      blank(at, ends[index] as number);
    // A branch runs from the end of one directive to the next.
    for (const [index, next] of directives.slice(1).entries())
      if (!branches.includes(index))
        blank((ends[index] as number) + 1, next - 1);
  }
  return text.join("\n");
}

export interface Passes {
  /** A text for each reading. */
  readonly branches: readonly string[];
  /** For each text, the branches it keeps, by the lines of their directives. */
  readonly keeps: readonly (readonly number[])[];
  /** The conditionals a declaration may depend on. */
  readonly depends: readonly Conditional[];
  /** Where a limit stopped the reading: there are no texts then. */
  readonly stopped?: Conditional;
  /** Where conditions could not be tied: a text may be of no build. */
  readonly untied?: Conditional | undefined;
}

/**
 * The readings, or undefined when the file has no conditional. `nodes` sizes
 * the file as written; a branch of a directive line in `never` is not taken.
 */
export function passTexts(
  content: string,
  nodes = 1,
  never: ReadonlySet<number> = new Set(),
  csharp = false,
): Passes | undefined {
  const source = sourceOf(content, csharp);
  const all = conditionals(content, csharp, source);
  if (all === undefined || all.length === 0) return undefined;
  const stop = (stopped: Conditional) => ({
    branches: [],
    keeps: [],
    depends: [],
    stopped,
  });
  const read = reads(source, all);
  if (!Array.isArray(read)) return stop(read);
  const of = new Map(read.map((item) => [item.conditional, item]));
  const limit = Math.min(
    MAX_PASSES,
    Math.floor(MAX_PASS_CODE_UNITS / content.length),
    Math.floor(MAX_PASS_NODES / nodes),
  );
  if (limit === 0) return stop(all[0] as Conditional);
  const found = readings(read, of, never, limit);
  if (!Array.isArray(found)) return stop(found);
  // Words that change no locator take turns until every branch has had one.
  // One that waits is kept with the lines of the branches around it.
  const waiting = new Map<number, Set<number>>();
  for (const item of read) {
    if (item.kind !== "fragment") continue;
    const branches = item.conditional.directives.slice(0, -1);
    if (branches.length > limit) return stop(item.conditional);
    const around = new Set<number>();
    for (let at = item.within; at; at = (of.get(at.conditional) as Read).within)
      around.add(at.conditional.directives[at.branch] as number);
    for (const line of branches)
      if (!never.has(line)) waiting.set(line, around);
  }
  const lines = content.split("\n");
  const texts = new Map<string, number[]>();
  const turn = new Map<Conditional, number>();
  for (
    let pass = 0;
    pass < found.length || (waiting.size > 0 && pass < limit);
    pass += 1
  ) {
    const names = found[pass % found.length] as Reading;
    const kept = new Map<Conditional, number[]>();
    // In the order they open, so that the one around is settled first.
    for (const item of read) {
      const { conditional, kind, within } = item;
      const { directives } = conditional;
      const held =
        within === undefined ||
        (kept.get(within.conditional) as number[]).includes(within.branch);
      let branches = directives
        .slice(0, -1)
        .map((_, branch) => branch)
        .filter((branch) => held && possible(item, branch, names, never));
      // In the readings that hold them: waiting first, then around waiting.
      if (kind === "fragment" && branches.length > 0) {
        const taken = turn.get(conditional) ?? 0;
        turn.set(conditional, taken + 1);
        const line = (at: number) => directives[at] as number;
        const below = new Set([...waiting.values()].flatMap((set) => [...set]));
        const deeper = branches.filter((at) => below.has(line(at)));
        const from = deeper.length > 0 ? deeper : branches;
        const next =
          branches.find((at) => waiting.has(line(at))) ??
          (from[taken % from.length] as number);
        waiting.delete(line(next));
        branches = [next];
      }
      kept.set(conditional, branches);
    }
    const text = keepComments(passText(lines, kept), content, source.comments);
    // Readings with one text keep what any of them keeps.
    texts.set(text, [
      ...(texts.get(text) ?? []),
      ...[...kept].flatMap(([{ directives }, branches]) =>
        branches.map((branch) => directives[branch] as number),
      ),
    ]);
  }
  return {
    branches: [...texts.keys()],
    keeps: [...texts.values()],
    depends: read
      .filter((item) => item.kind !== "fragment")
      .map((item) => item.conditional),
    untied: untied(source, read),
  };
}

/** A branch written `#if 0` or `#elif false`: it is compiled in no build. */
export type DeadBranch = Place;

export function deadBranches(content: string, csharp = false): DeadBranch[] {
  const source = sourceOf(content, csharp);
  return (conditionals(content, csharp, source) ?? []).flatMap((conditional) =>
    conditional.directives.flatMap((line, branch) => {
      const { name, rest } = directiveAt(source.code, line) as Directive;
      return (name === "if" || name === "elif") && /^(?:0|false)$/.test(rest)
        ? [{ conditional, branch }]
        : [];
    }),
  );
}
