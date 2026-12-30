/**
 * Macros in C and C++. Kibi does not expand them. It reads past a macro that
 * only annotates a class head, keeps a macro call from being listed as a name,
 * and contains a part that only its macros keep from parsing. Blanking keeps
 * every newline and column.
 */
import type { Node } from "web-tree-sitter";
import type { ObjcClasses } from "./objc-reading.js";
import { keepComments, readSource } from "./preprocessor-idioms.js";

// `GUARDED_BY`, `__inline` and the `PyObject_HEAD` spelling.
const MACRO =
  /^(?:[A-Z][A-Z0-9_]+|__[A-Za-z]\w*|[A-Z][A-Za-z]*_[A-Z][A-Z0-9_]*)$/;
// Upper-case names and reserved words that are types, values or language.
const NOT_A_MACRO = new Set(
  "NULL TRUE FALSE FILE DIR EOF BOOL DWORD WORD BYTE UINT INT LONG CHAR VOID HANDLE HRESULT LPVOID __cplusplus __int64 __m128 __m128i __m128d __m256 __m256i __m256d __m512 __m512i __m512d __declspec __attribute__ __asm__ __asm __typeof__ __builtin_va_list __restrict__ __restrict __inline__ __inline __forceinline __extension__ __volatile__ __cdecl __stdcall __fastcall __unaligned __ptr64 __w64".split(
    " ",
  ),
);
export const isMacro = (word: string): boolean =>
  MACRO.test(word) && !NOT_A_MACRO.has(word);

const DIRECTIVE = /^\s*(?:#|%:)/;

/** The lines of the directives of a file, those they go on over too. */
function directiveRows({ code, goesOn }: ReturnType<typeof readSource>) {
  const rows = new Set<number>();
  for (const [row, line] of code.entries())
    if (DIRECTIVE.test(line) || (rows.has(row - 1) && goesOn[row - 1]))
      rows.add(row);
  return rows;
}

const spaces = (text: string) => text.replace(/[^\r\n]/g, " ");

/** The text with these lines blank. */
const withoutRows = (text: string, rows: ReadonlySet<number>) =>
  text
    .split("\n")
    .map((line, row) => (rows.has(row) ? spaces(line) : line))
    .join("\n");

/** The code of a file: no comment, literal content or directive. */
export function skeleton(text: string, source = readSource(text)): string {
  return withoutRows(source.statements, directiveRows(source));
}

/** `text` with these ranges blank, its comments left as written. */
function blanked(
  text: string,
  ranges: readonly (readonly [number, number])[],
  { comments }: ReturnType<typeof readSource>,
): string {
  let out = "";
  let done = 0;
  for (const [from, to] of ranges) {
    out += text.slice(done, from) + spaces(text.slice(from, to));
    done = to;
  }
  return keepComments(out + text.slice(done), text, comments);
}

/** Past the bracketed arguments that follow `from`, or `from` without any. */
export function pastArguments(code: string, from: number): number {
  const open = /\s*\(/y;
  open.lastIndex = from;
  if (!open.test(code)) return from;
  const first = open.lastIndex - 1;
  let level = 0;
  for (const { 0: mark, index } of code.slice(first).matchAll(/[()]/g)) {
    if (mark === "(") level += 1;
    else {
      level -= 1;
      if (level === 0) return first + index + 1;
    }
  }
  return from;
}

// The bracketed arguments of a word in a head, at most four deep.
const ARGUMENTS = String.raw`\((?:[^()]|\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))*\)`;
// What stands in a head beside the macros and the name.
const ATTRIBUTES = String.raw`(?:alignas|__attribute__|__declspec)\s*${ARGUMENTS}|\[\[[^[\]]*\]\]`;
// `class API Name`: the words between the keyword and the name.
const HEAD = new RegExp(
  String.raw`(class|struct|union)\s+((?:(?:[A-Z_]\w*(?:\s*${ARGUMENTS})?\s+|(?:${ATTRIBUTES})\s*))+?)((?:[A-Za-z_]\w*\s*::\s*)*[A-Za-z_]\w*)(?=\s*(?:final\b\s*)?(?:[{<;]|:(?!:)))`,
  "y",
);
const BESIDE = new RegExp(`${ATTRIBUTES}|${ARGUMENTS}`, "g");
const HEAD_MAYBE = /\b(?:class|struct|union)\s+(?=[A-Z_[]|alignas\b)/g;
// A directive line that a range goes on to, as `statements` marks one.
const CUT_BY_DIRECTIVE = /\n#/;
// What tells which blocks declarations stand in as they do in the file.
const OUTER_MARKS = /[{}();]|\bnamespace\b|\bextern\b/g;
// How far a head is read to tell its body from a variable's initializer.
const HEAD_REACH = 4_000;

// What names an export macro, which a class body may be all that follows.
export const EXPORTS =
  /(?<![A-Z])(?:API|EXPORTS?|DLL(?:EXPORT|IMPORT)?|PUBLIC|VISIBILITY|VISIBLE|ABI)(?![A-Z])/;
// Only a class body holds an access label, or a brace after a function's
// declarator or a constructor's initializers, whatever qualifies it.
const LABEL = /\b(?:public|private|protected)\s*:(?!:)/;
// Parentheses, and template arguments that may hold them, of a return type or a
// `requires` clause.
const GROUP = String.raw`\((?:[^;{}()]|\([^;{}()]*\))*\)`;
const ANGLE = String.raw`<(?:${GROUP}|[^;{}<>()]|<(?:${GROUP}|[^;{}<>()])*>)*>`;
const BODY = new RegExp(
  String.raw`[)}][\w\s&]*(?:(?:->|\brequires\b)(?:[\w\s:*&|!]|${ANGLE}|${GROUP}|\[[^;{}[\]]*\])*)?$`,
);
const ARGUMENTS_THEN_CALL = new RegExp(String.raw`^${ANGLE}\s*\(`);
const LAMBDA = /(?:^|[{,(=])\s*\[[^[\]]*\]\s*[({]/;

/**
 * Whether what follows a head is a class body or base list, and not the braces
 * that initialize a variable or the width of a bit field.
 */
export function opensClass(
  code: string,
  from: number,
  exported: boolean,
): boolean {
  // Past `final`, at the `{`, `<` or `:` that the head was matched before.
  const at = from + code.slice(from).search(/[{<:]/);
  const after = code.slice(at, at + HEAD_REACH);
  // `get<int>(` is a function's name, not a specialization of a class.
  if (after[0] === "<") return !ARGUMENTS_THEN_CALL.test(after);
  if (after[0] === ":") return /^:\s*[A-Za-z_:][^;{}]*\{/.test(after);
  if (/^\{\s*\}/.test(after)) return exported;
  let depth = 0;
  for (const { 0: mark, index } of after.matchAll(/[{}();]/g)) {
    if (mark === "{" || mark === "(") {
      const before = after.slice(1, index);
      if (mark === "{" && depth === 1 && BODY.test(before))
        return !LAMBDA.test(before);
      depth += 1;
    } else if (mark === ";") {
      // Only the body of a class ends a statement between its own braces.
      if (depth === 1) return true;
    } else {
      depth -= 1;
      if (depth === 0) return LABEL.test(after.slice(0, index));
    }
  }
  // A body cut off before anything told is left as written: it may as well be
  // a long initializer.
  return code.length <= at + HEAD_REACH;
}

const readHeads = (text: string) => {
  const source = readSource(text);
  return { source, code: skeleton(text, source) };
};

/**
 * The file without the annotation macros of its class heads, such as
 * `class API_EXPORT Widget`, which the grammar reads as a class `API_EXPORT`.
 */
export function pastClassHeads(text: string): string {
  const { read, ranges } = classHeads(text);
  return read === undefined ? text : blanked(text, ranges, read.source);
}

/** The ranges of the macros to read past in the class heads of a file. */
function classHeads(text: string) {
  // Read only where there is a head to look at.
  let read: ReturnType<typeof readHeads> | undefined;
  const ranges = new Map<number, number>();
  const outer = outerScope();
  for (const { index } of text.matchAll(HEAD_MAYBE)) {
    read ??= readHeads(text);
    const { code } = read;
    HEAD.lastIndex = index;
    const match = HEAD.exec(code);
    if (match === null) continue;
    const [head, keyword, words, name] = match as unknown as [
      string,
      string,
      string,
      string,
    ];
    const macros = words.replace(BESIDE, "").trim().split(/\s+/);
    // The class itself, without what it is a member of.
    const own = String(name.split("::").at(-1)).trim();
    // An export macro stands before a class, not before a variable.
    const exports = macros.some((word) => EXPORTS.test(word));
    const named = exports && !/^[a-z]/.test(own);
    const end = index + head.length;
    const range = [index + keyword.length, end - name.length] as const;
    if (
      // `struct RET operator<(...)` returns the struct.
      !["final", "operator"].includes(own) &&
      !CUT_BY_DIRECTIVE.test(read.source.statements.slice(...range)) &&
      macros.every(isMacro) &&
      // With nothing but a `;` it could as well declare a variable.
      (/^\s*;/.test(code.slice(end, end + HEAD_REACH))
        ? // In a class or a function it is likely a member or a variable.
          keyword === "class" && named && outer(code, index)
        : opensClass(code, end, keyword === "class" || named))
    )
      ranges.set(...range);
  }
  return { read, ranges: [...ranges] };
}
/**
 * Whether a place of the code stands in no block but namespaces and linkage.
 * Asked of one code, at places that only go forward.
 */
function outerScope(): (code: string, at: number) => boolean {
  const open: boolean[] = [];
  // Whether what leads to the next brace names a namespace or a linkage.
  let named = false;
  let done = 0;
  return (code, at) => {
    for (const [mark] of code.slice(done, at).matchAll(OUTER_MARKS)) {
      if (mark === "{") open.push(named);
      else if (mark === "}") open.pop();
      named = mark === "namespace" || mark === "extern";
    }
    done = at;
    return open.every((outer) => outer === true);
  };
}

/** Whether the first of these lines and the last stand in one branch. */
function inOneBranch(lines: readonly string[]): boolean {
  let depth = 0;
  for (const line of lines) {
    const word = /^\s*(?:#|%:)\s*(if|el|endif)/.exec(line)?.[1];
    if (word === "if") depth += 1;
    else if (word !== undefined && depth === 0) return false;
    else if (word === "endif") depth -= 1;
  }
  return depth === 0;
}

/**
 * The braces around the body of each class whose head is read past, or
 * undefined where one has no closing brace in the conditional branch it opened
 * in, so that what it holds cannot be told.
 */
export function classBodies(text: string): [number, number][] | undefined {
  const { read, ranges } = classHeads(text);
  const bodies: [number, number][] = [];
  if (read === undefined) return bodies;
  const { source, code } = read;
  // Where each opening brace closes, and the lines of both, from one scan of
  // the file however many heads it has.
  const closing = new Map<number, { to: number; lines: [number, number] }>();
  type Open = { from: number; line: number; outer: Open | undefined };
  let top: Open | undefined;
  let line = 0;
  for (const { 0: mark, index } of code.matchAll(/[{}\n]/g)) {
    if (mark === "\n") line += 1;
    else if (mark === "{") top = { from: index, line, outer: top };
    else {
      // A brace that closes nothing is kept under no offset.
      closing.set(top?.from as number, {
        to: index,
        lines: [top?.line as number, line],
      });
      top = top?.outer;
    }
  }
  const first = /[;{]/g;
  for (const [, name] of ranges) {
    first.lastIndex = name;
    const opening = first.exec(code);
    if (opening?.[0] !== "{") continue;
    const from = opening.index;
    const body = closing.get(from);
    if (body === undefined) return undefined;
    const [open, close] = body.lines;
    if (!inOneBranch(source.code.slice(open, close + 1))) return undefined;
    bodies.push([from, body.to]);
  }
  return bodies;
}

/**
 * Whether this name is a macro call, such as `UPB_PRIVATE(base)` in
 * `int UPB_PRIVATE(base);`, where the declaration is of what the macro makes.
 * False where the source cannot declare the name itself, true where it could
 * be either and is listed. One that opens a body with no type before it, such
 * as `TEST(Suite, Name) {}`, is how the source names what it defines. The
 * reader of the file lists `MACRO(name)(parameters)` as written and does not
 * ask about it.
 */
export function macroCall(name: Node): boolean | undefined {
  const declarator = name.parent as Node;
  if (declarator.type !== "function_declarator" || !isMacro(name.text))
    return undefined;
  let outer = declarator.parent as Node;
  while (outer.type.endsWith("_declarator")) outer = outer.parent as Node;
  if (outer.type === "function_definition") return undefined;
  // With no type before it, only a constructor is a declaration.
  if (outer.childForFieldName("type") === null)
    return namesItsClass(name) ? undefined : false;
  const list = declarator.childForFieldName("parameters") as Node;
  const parameters = list.namedChildren as Node[];
  // Only a function is `virtual`, `= 0` or qualified after its parameters.
  if (
    declarator.namedChildCount > 2 ||
    outer.children.some((child) =>
      ["virtual", "="].includes((child as Node).type),
    )
  )
    return undefined;
  // Arguments that could be names: with no type before them, not spelled as one.
  return parameters.length > 0 &&
    parameters.every(
      (parameter) =>
        parameter.childCount === 1 &&
        (parameter.firstChild as Node).type === "type_identifier" &&
        /^[a-z]/.test(parameter.text) &&
        !parameter.text.endsWith("_t"),
    )
    ? true
    : undefined;
}

function namesItsClass(name: Node): boolean {
  for (let at = name.parent; at !== null; at = at.parent)
    if (at.type.endsWith("_specifier")) {
      // The last name of `A::B` or `B<T*>` is what a constructor is called.
      let own = at.childForFieldName("name");
      while (own?.childForFieldName("name"))
        own = own.childForFieldName("name");
      return own?.text === name.text;
    }
  return false;
}

// Names that open or close something around what stands between them.
const PAIRED =
  /BEGIN|END|OPEN|CLOSE|START|STOP|PUSH|POP|ENTER|LEAVE|NAMESPACE|EXTERN_C|DECLS/i;
const CONTINUES = /^[{;(=,.+\-*/|&?:<>[]/;
const BLOCK_HEAD = /\b(?:namespace|class|struct|union|enum|extern)\b/;

/** Each `#define` of the file whose braces or brackets do not balance. */
export function unbalancedDefines(text: string): Set<string> {
  const found = new Set<string>();
  const joined = text.replace(/\\\r?\n/g, " ");
  for (const [, name, body] of joined.matchAll(
    /^[ \t]*#[ \t]*define[ \t]+([A-Za-z_]\w*)(.*)/gm,
  ))
    if (!balanced(body as string)) found.add(name as string);
  return found;
}

/** Whether every bracket of the code closes, and none before it opens. */
function balanced(code: string): boolean {
  const open: string[] = [];
  for (const [mark] of code.matchAll(/[{}()[\]]/g))
    if (mark === "{" || mark === "(" || mark === "[") open.push(mark);
    else if (open.pop() !== { "}": "{", ")": "(", "]": "[" }[mark])
      return false;
  return open.length === 0;
}

/**
 * Whether a macro of the file could open or close something around other
 * lines: one that stands on lines of its own, where a statement starts, and is
 * named as one of a pair, or has nothing after it that it could annotate.
 */
export function mayEnclose(
  code: string,
  defines: ReadonlySet<string>,
): boolean {
  const word = /\s*([A-Za-z_]\w*)/y;
  const starts = [0];
  // A statement starts after an access label too.
  for (const { 0: mark, index } of code.matchAll(
    /[;{}]|\b(?:public|private|protected|signals|slots)\s*:(?!:)/g,
  ))
    starts.push(index + mark.length);
  for (let at of starts)
    for (;;) {
      word.lastIndex = at;
      const name = String(word.exec(code)?.[1]);
      if (!isMacro(name)) break;
      const end = pastArguments(code, word.lastIndex);
      const rest = code.slice(end);
      const next = rest.trimStart();
      // What goes on after it is part of one statement with it.
      if (
        next !== "" &&
        (!rest.slice(0, rest.length - next.length).includes("\n") ||
          CONTINUES.test(next))
      )
        break;
      if (
        next === "" ||
        next.startsWith("}") ||
        PAIRED.test(name) ||
        defines.has(name)
      )
        return true;
      at = end;
    }
  return false;
}

/** The statements and blocks between two places, at this depth. */
export function split(
  code: string,
  from: number,
  to: number,
  breaks?: ReadonlySet<number>,
): [number, number][] {
  const out: [number, number][] = [];
  let depth = 0;
  let round = 0;
  let start = from;
  const push = (end: number) => {
    if (code.slice(start, end).trim()) out.push([start, end]);
    start = end;
  };
  for (let at = from; at < to; at += 1) {
    const char = code[at];
    if (depth === 0 && round === 0 && breaks?.has(at)) push(at);
    if (char === "(" || char === "[") round += 1;
    else if (char === ")" || char === "]") round = Math.max(0, round - 1);
    else if (char === "{") depth += 1;
    else if (char === "}") {
      depth = Math.max(0, depth - 1);
      if (depth > 0 || round > 0) continue;
      const head = code.slice(start, code.indexOf("{", start));
      const after = code.slice(at + 1, at + 200);
      // An initializer, a type before its declarator, or a statement going on.
      if (
        /=\s*$/.test(head) ||
        (/\b(?:typedef|class|struct|union|enum)\b/.test(head) &&
          !/\)[\sa-z]*$/.test(head) &&
          /^\s*(?:;|=|[\w*&,\s[\]]*;)/.test(after)) ||
        /^\s*(?:else\b|while\b|catch\b|<<|\.|\)|,|\?|->)/.test(after)
      )
        continue;
      push(at + 1);
    } else if (char === ";" && depth === 0 && round === 0) push(at + 1);
  }
  push(to);
  return out;
}

/**
 * Where each macro of the code starts and its arguments end, or undefined
 * where one is named as half of a pair.
 */
function macrosIn(code: string): Map<number, number> | undefined {
  const found = new Map<number, number>();
  let reach = 0;
  for (const match of code.matchAll(/[A-Za-z_]\w*/g)) {
    // A macro within another's arguments goes with them.
    if (match.index < reach || !isMacro(match[0])) continue;
    if (PAIRED.test(match[0])) return undefined;
    reach = pastArguments(code, match.index + match[0].length);
    found.set(match.index, reach);
  }
  return found;
}

/** Whether the macros of a part are what keeps it from parsing. */
export function causedByMacros(
  piece: string,
  code: string,
  [before, after]: readonly [string, string],
  parses: (text: string) => boolean,
  member: readonly string[] = [],
): boolean {
  if (!balanced(code)) return false;
  const found = macrosIn(code);
  // The part reads with each macro taken out, or with one word in its place.
  return (
    found !== undefined &&
    found.size > 0 &&
    [" ", "x", ";", ...member].some((put) => {
      const chars = piece.split("");
      for (const [from, to] of found) {
        for (let at = from; at < to; at += 1)
          if (chars[at] !== "\n") chars[at] = " ";
        chars[from] = put;
      }
      return parses(before + chars.join("") + after);
    })
  );
}

export interface Contained {
  /** The file with each part it cannot read blank. */
  readonly text: string;
  /**
   * The first and last line of each such part, from 0, and its macros. A macro
   * of a pair is a part of its own, which also gives the line of the other.
   */
  readonly places: readonly (readonly [
    number,
    number,
    readonly string[],
    number?,
  ])[];
}

// The words that open something, and those that close what each opens.
const CLOSERS: ReadonlyMap<string, readonly string[]> = new Map([
  ["begin", ["end"]],
  ["start", ["end", "stop"]],
  ["open", ["close"]],
  ["push", ["pop"]],
  ["enter", ["leave"]],
]);
const DIRECTION = /^(?:begin|start|open|push|enter|end|stop|close|pop|leave)$/i;

/** A macro alone on its line, where a statement starts. */
interface Use {
  readonly name: string;
  /** The word of its name that opens or closes, and the name without it. */
  readonly word: string;
  readonly stem: string;
  readonly row: number;
  readonly from: number;
  readonly to: number;
}

function usesIn(code: string): Use[] {
  const uses: Use[] = [];
  let from = 0;
  // The last code before this line, and whether it ends a statement.
  let ends = true;
  for (const [row, line] of code.split("\n").entries()) {
    const start = from;
    from += line.length + 1;
    const written = line.trim();
    if (written === "") continue;
    const name = [...line.matchAll(ALONE)][0]?.[1];
    const before: boolean = ends;
    // A macro call on a line of its own, as of a list, ends what it starts.
    ends =
      /[;{}]$/.test(written) ||
      (before && written.endsWith(")") && isMacro(String(name)));
    if (name === undefined || !(name.includes("_") || isMacro(name))) continue;
    const parts = name.split("_");
    const at = parts.reduce(
      (last, part, index) => (DIRECTION.test(part) ? index : last),
      -1,
    );
    // It stands alone only where what follows does not go on from it.
    const next = code.slice(from).trimStart();
    if (
      at < 0 ||
      !before ||
      (CONTINUES.test(next) && !/^(?:\[\[|::)/.test(next))
    )
      continue;
    ends = true;
    uses.push({
      name,
      word: (parts[at] as string).toLowerCase(),
      stem: JSON.stringify([parts.slice(0, at), parts.slice(at + 1)]),
      row,
      from: start + line.search(/\S/),
      to: start + line.trimEnd().length,
    });
  }
  return uses;
}

/** The openers and closers that pair by name, with brackets closed between. */
function pairsIn(code: string): [Use, Use][] {
  const open = Array.of<Use>();
  const pairs: [Use, Use][] = [];
  for (const use of usesIn(code)) {
    if (CLOSERS.has(use.word)) {
      open.push(use);
      continue;
    }
    const top = open.at(-1);
    if (
      top?.stem !== use.stem ||
      !(CLOSERS.get(top.word) as readonly string[]).includes(use.word)
    )
      continue;
    open.pop();
    if (balanced(code.slice(top.to, use.from))) pairs.push([top, use]);
  }
  return pairs;
}

/** What each name is defined as in a branch, undefined where that is open. */
type Scope = Map<string, string[] | undefined>;

interface Conditional {
  /** Where the current branch writes. */
  now: Scope;
  /** The branches that are not `#if 0`. */
  readonly live: Scope[];
  whole: boolean;
}

/** A line with those it goes on over: its directive and what follows that. */
interface Line {
  readonly row: number;
  readonly directive: string | undefined;
  readonly rest: string;
}

function* logicalLines({
  code,
  goesOn,
}: ReturnType<typeof readSource>): Generator<Line> {
  let joined = "";
  for (const [row, line] of code.entries()) {
    // A backslash may have spaces after it, as compilers allow; CRLF leaves one.
    const text = line.trimEnd();
    const spliced = text.endsWith("\\");
    // A directive goes on over a comment that is open at the end of a line too.
    if (spliced || goesOn[row]) {
      joined += `${spliced ? text.slice(0, -1) : text} `;
      continue;
    }
    const match = /^\s*(?:#|%:)\s*(\w*)(.*)/.exec(joined + text);
    joined = "";
    yield { row, directive: match?.[1], rest: String(match?.[2]).trim() };
  }
}

/** What a `#define` writes, `?` where it writes what it is given. */
function written(parameters: string | undefined, body: string): string {
  // What a parameter writes is not known here.
  const taken = new Set(parameters?.match(/\w+/g));
  if (parameters?.includes("...")) taken.add("__VA_ARGS__").add("__VA_OPT__");
  return [...body.matchAll(/\w+/g)].some(([word]) => taken.has(word))
    ? "?"
    : body;
}

/**
 * What the `#define`s of the file have in force for the name on each of these
 * lines. Undefined where the file does not say: it has no `#define` before the
 * line, one was undefined since, or a condition decides which there is.
 */
function inForce(
  source: ReturnType<typeof readSource>,
  wanted: ReadonlyMap<number, string>,
): Map<number, string[] | undefined> {
  const found = new Map<number, string[] | undefined>();
  const top: Scope = new Map();
  const open: Conditional[] = [];
  const scope = () => open.at(-1)?.now ?? top;
  const held = (name: string) =>
    open
      .reduce((best, at) => (at.now.has(name) ? at.now : best), top)
      .get(name);
  // A branch written `#if 0` is none.
  const branch = (at: Conditional, { rest }: Line) => {
    at.now = new Map();
    if (rest !== "0") at.live.push(at.now);
  };
  // The include guard of a file needs no care: every use of what it defines
  // stands inside it.
  for (const line of logicalLines(source)) {
    const { row, directive, rest } = line;
    // Noted on every line: only those wanted are ever asked for.
    found.set(row, held(String(wanted.get(row))));
    const at = open.at(-1);
    if (directive?.startsWith("if")) {
      const next = { now: scope(), live: [], whole: false };
      branch(next, line);
      open.push(next);
    } else if (directive?.startsWith("el") && at) {
      at.whole ||= directive === "else";
      branch(at, line);
    } else if (directive === "endif" && at) {
      open.pop();
      for (const key of new Set(at.live.flatMap((one) => [...one.keys()]))) {
        const each = at.live.map((one) => one.get(key));
        scope().set(
          key,
          at.whole && each.every((one) => one !== undefined)
            ? (each.flat() as string[])
            : undefined,
        );
      }
    } else if (directive === "undef") {
      scope().set(rest, undefined);
    } else if (directive === "define") {
      const [, defined, parameters, body] = /^(\w+)(?:\(([^()]*)\))?(.*)/.exec(
        rest,
      ) as unknown as [string, string, string | undefined, string];
      // Written twice with no `#undef` between, both are kept.
      scope().set(defined, [
        ...(scope().get(defined) ?? []),
        written(parameters, body),
      ]);
    }
  }
  return found;
}

// What adds nothing that opens, closes or declares.
const ANNOTATION =
  /\b(?:_Pragma|__pragma|__attribute__|__declspec)\s*\((?:[^()]|\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))*\)/g;
const OPENS =
  /(?:extern\s*"C(?:\+\+)?"|((?:inline\s+)?namespace(?:\s+[A-Za-z_]\w*(?:\s*::\s*[A-Za-z_]\w*)*)?))\s*\{\s*/y;

/** The blocks a definition opens or closes, and the namespaces among them. */
interface Defined {
  readonly depth: number;
  readonly namespaces: readonly string[];
}

/** Undefined where it cannot be told, null where it is something else. */
function definition(body: string, closes: boolean): Defined | null | undefined {
  const written = body.replace(ANNOTATION, " ").trim();
  const namespaces: string[] = [];
  let depth = 0;
  if (closes) {
    if (!/[^}\s]/.test(written))
      return { depth: written.replace(/\s/g, "").length, namespaces };
  } else {
    OPENS.lastIndex = 0;
    let read = 0;
    for (let match = OPENS.exec(written); match; match = OPENS.exec(written)) {
      if (match[1] !== undefined) namespaces.push(match[1]);
      depth += 1;
      read = OPENS.lastIndex;
    }
    if (read === written.length) return { depth, namespaces };
  }
  return /[{}]/.test(written) ? null : undefined;
}

/**
 * What the `#define`s of the file say a pair opens: its namespaces, nothing
 * being none. Undefined where they do not say, null where they give something
 * else than namespaces and linkage blocks, or blocks that do not balance.
 */
function decided(
  opener: readonly string[] | undefined,
  closer: readonly string[] | undefined,
): readonly string[] | null | undefined {
  const opens = opener?.map((body) => definition(body, false));
  const closes = closer?.map((body) => definition(body, true));
  // A side without a `#define` flattens to one `undefined`.
  const all = [opens, closes].flat();
  if (all.includes(null)) return null;
  if (all.includes(undefined)) return undefined;
  const depths = (found: NonNullable<typeof opens>) =>
    [...new Set(found.map((item) => (item as Defined).depth))].sort().join();
  if (depths(opens as Defined[]) !== depths(closes as Defined[])) return null;
  const [first, ...rest] = (opens as Defined[]).map(({ namespaces }) =>
    JSON.stringify(namespaces),
  );
  return rest.every((other) => other === first)
    ? ((opens as Defined[])[0] as Defined).namespaces
    : undefined;
}

export interface Paired extends Contained {
  /** Whether namespaces were written in, so that offsets have moved. */
  readonly rewritten: boolean;
  /** The file with each macro blank, whatever it is read as. */
  readonly blank: string;
  /** The line of each macro of a pair that is read apart, as a part. */
  readonly lines: Contained["places"];
  /** Where each macro that was blanked stood: no statement goes past it. */
  readonly ends: readonly number[];
}

/**
 * The file with each pair of macros that opens and closes something around
 * other lines taken out: blank, or written as the namespaces the file's own
 * `#define`s give it. Undefined where there is no such pair.
 */
export function pairedMacros(text: string): Paired | undefined {
  const source = readSource(text);
  const pairs = pairsIn(skeleton(text, source));
  const defines = inForce(
    source,
    new Map(pairs.flat().map(({ row, name }) => [row, name])),
  );
  const places: Paired["places"][number][] = [];
  const edits: [number, number, string][] = [];
  const lines: Contained["places"][number][] = [];
  for (const [opener, closer] of pairs) {
    const namespaces = decided(
      defines.get(opener.row),
      defines.get(closer.row),
    );
    if (namespaces === null) continue;
    lines.push([opener.row, opener.row, []], [closer.row, closer.row, []]);
    if (namespaces === undefined)
      places.push(
        [opener.row, opener.row, [opener.name], closer.row],
        [closer.row, closer.row, [closer.name], opener.row],
      );
    edits.push(
      [
        opener.from,
        opener.to,
        (namespaces ?? []).map((n) => `${n} {`).join(""),
      ],
      [closer.from, closer.to, "}".repeat(namespaces?.length ?? 0)],
    );
  }
  if (edits.length === 0) return undefined;
  let out = "";
  let blank = "";
  let done = 0;
  const ends: number[] = [];
  for (const [from, to, put] of edits.sort(([a], [b]) => a - b)) {
    out += text.slice(done, from);
    if (!put) ends.push(out.length);
    out += put || spaces(text.slice(from, to));
    blank += text.slice(done, from) + spaces(text.slice(from, to));
    done = to;
  }
  return {
    text: out + text.slice(done),
    blank: blank + text.slice(done),
    lines,
    places: places.sort(([a], [b]) => a - b),
    rewritten: edits.some(([, , put]) => put !== ""),
    ends,
  };
}

// How many bodies inside one another are looked into.
const MAX_DEPTH = 8;

/**
 * The file with the parts that only its macros keep from parsing made blank,
 * or undefined where some part cannot be laid to a macro or a macro could
 * reach past its part. `errors` are the line ranges the grammar could not read,
 * and only parts on them are tried.
 */
export function contain(
  text: string,
  errors: readonly (readonly [number, number])[],
  parses: (text: string) => boolean,
  ends?: readonly number[],
  // Where the classes of an Objective-C file start, and their members.
  classes?: ObjcClasses,
): Contained | undefined {
  const source = readSource(text);
  const directives = directiveRows(source);
  const code = skeleton(text);
  // As `code`, with a statement ending where a macro of a pair was.
  const marked = code.split("");
  if (ends) for (const at of ends) marked[at] = ";";
  const ended = marked.join("");
  if (mayEnclose(code, unbalancedDefines(text))) return undefined;
  // The line of every offset.
  const rows = text
    .split("\n")
    .flatMap((line, row) => new Array<number>(line.length + 1).fill(row));
  const lineOf = (offset: number) => rows[offset] as number;
  // Directives stay in the file, and out of what is parsed alone.
  const alone = withoutRows(text, directives);
  const parts: [number, number][] = [];
  const enclosed = new Set<number>();
  const visit = (
    from: number,
    to: number,
    wrap: readonly [string, string],
    depth: number,
  ): boolean => {
    let inside = wrap;
    for (const [start, end] of split(ended, from, to, classes?.breaks)) {
      const first = start + code.slice(start, end).search(/\S/);
      // The lines that open and close a class are not parsed alone.
      const opened = classes?.heads.get(first);
      if (opened !== undefined) {
        inside = opened;
        continue;
      }
      const top = lineOf(first);
      const bottom = lineOf(end - 1);
      const here = inside;
      // In a class one unread macro hides the errors of those that follow it.
      const listed =
        here[0].startsWith("@") &&
        isMacro(String(code.slice(first).split(/\W/, 1)));
      if (
        !listed &&
        !errors.some(([low, high]) => low <= bottom && top <= high)
      )
        continue;
      if (parses(here[0] + alone.slice(start, end) + here[1])) continue;
      const member = classes && here[0] !== "" ? ["- (void)x"] : [];
      const whole = () => {
        const piece = alone.slice(start, end);
        const bare = code.slice(start, end);
        if (!causedByMacros(piece, bare, here, parses, member)) return false;
        parts.push([first, end]);
        if (member.length > 0) enclosed.add(first);
        return true;
      };
      const found = body(code, start, end);
      const hollow =
        found &&
        `${alone.slice(start, found[0])}{}${alone.slice(found[1] + 1, end)}`;
      if (
        !hollow ||
        depth === MAX_DEPTH ||
        !parses(here[0] + hollow + here[1])
      ) {
        if (!whole()) return false;
        continue;
      }
      const [open, close] = found as [number, number];
      const before = parts.length;
      if (!visit(open + 1, close, around(code.slice(start, open)), depth + 1))
        return false;
      // Every member reads, so the whole is what does not.
      if (parts.length === before && !whole()) return false;
    }
    return true;
  };
  if (!visit(0, text.length, ["", ""], 0) || parts.length === 0)
    return undefined;
  // In a class no macro can open something around its methods.
  const open = parts.filter(([from]) => !enclosed.has(from));
  if (mayPair(code, open)) return undefined;
  // A directive inside a part stays: the conditionals must still pair up.
  const written = text.split("\n");
  const out = blanked(text, parts, source)
    .split("\n")
    .map((line, at) => (directives.has(at) ? (written[at] as string) : line))
    .join("\n");
  return {
    text: out,
    places: parts.map(([from, to]) => {
      const part = code.slice(from, to);
      // Every part kept passed `causedByMacros`, so it has its macros.
      const macros = macrosIn(part) as Map<number, number>;
      const names = [...macros.keys()].map((at) =>
        String(part.slice(at).split(/\W/, 1)),
      );
      return [lineOf(from), lineOf(to - 1), [...new Set(names)]] as const;
    }),
  };
}

// A line that holds one name and at most its arguments, over lines too.
const ALONE =
  /^[^\S\n]*([A-Za-z_]\w*)(?:[^\S\n]*\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))?[^\S\n]*$/gm;

/**
 * Whether two macros of the parts could open and close something around other
 * lines, whatever their names say: each alone on its line, with declarations
 * between them. A macro before a body names what it opens and is none.
 */
export function mayPair(
  code: string,
  parts: readonly (readonly [number, number])[],
): boolean {
  const bare: number[] = [];
  for (const { 0: line, 1: name, index } of code.matchAll(ALONE)) {
    const end = index + line.length;
    if (
      isMacro(name as string) &&
      parts.some(([from, to]) => from < end && index < to) &&
      // An entry of a list opens nothing.
      !/[,=(]/.test(String(code.slice(0, index).trimEnd().at(-1))) &&
      !/^\s*[{]/.test(code.slice(end))
    )
      bare.push(end);
  }
  return bare.length > 0 && /[;{}]/.test(code.slice(bare[0], bare.at(-1)));
}

/** The braces of the body of a statement. */
export function body(
  code: string,
  start: number,
  end: number,
): [number, number] | undefined {
  let open = -1;
  let level = 0;
  let round = 0;
  const marks = code.slice(start, end).matchAll(/[()[\]{}]/g);
  for (const { 0: mark, index } of marks) {
    const at = start + index;
    if (mark === "(" || mark === "[") round += 1;
    else if (mark === ")" || mark === "]") round -= 1;
    else if (round === 0 && mark === "{") {
      if (open < 0) {
        // The brace of an initializer opens no body.
        if (/=\s*$/.test(code.slice(start, at))) return undefined;
        open = at;
      }
      level += 1;
    } else if (round === 0 && open >= 0) {
      level -= 1;
      if (level === 0) return [open, at];
    }
  }
  return undefined;
}

/** What a member of the body after this head stands in, to parse alone. */
export function around(head: string): [string, string] {
  const named =
    /\b(?:class|struct|union)\s+(?:\w+\s+)*?(\w+)\s*(?:final\s*)?(?::[^{]*)?$/.exec(
      head,
    );
  // `enum class` is an enum.
  if (/\benum\b/.test(head)) return ["enum E_ {", "};"];
  if (named) return [`struct ${named[1]} {`, "};"];
  return !BLOCK_HEAD.test(head) && head.includes(")")
    ? ["void f_(){", "}"]
    : ["", ""];
}
