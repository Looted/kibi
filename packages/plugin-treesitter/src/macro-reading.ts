/**
 * Macros in C and C++. Kibi does not expand them. It reads past a macro that
 * only annotates a class head. Blanking keeps every newline and column.
 */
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
const EXPORTS =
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
