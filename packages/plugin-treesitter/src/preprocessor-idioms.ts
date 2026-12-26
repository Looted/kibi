/**
 * Two C/C++ header idioms whose preprocessor outcome is known without
 * evaluating anything, blanked out before parsing so that the grammar sees
 * the code the compiler sees:
 *
 * - the include guard (`#ifndef G` + `#define G` ... `#endif` around the
 *   whole file), which is always taken on the include being analyzed, and
 * - the C++ linkage guard (`#ifdef __cplusplus` / `extern "C" {` / `#endif`
 *   and its closing `}` twin), which only opens or closes a linkage block
 *   and declares nothing, and
 * - `#if 0` ... `#endif` without an `#else`, whose body is never compiled.
 *
 * Blanking replaces characters with spaces and keeps every newline, so all
 * line and column positions in the tree stay those of the original file.
 * Anything that does not match an idiom exactly is left as written, so the
 * normal conditional-compilation finding still covers it.
 */

// `%:` and `??=` (a digraph and a trigraph) also start a directive.
const DIRECTIVE = /^\s*(?:#|%:|\?\?=)\s*(\w+)\b(.*)$/;

/** Blanked text must keep these, so lines and columns stay where they were. */
const NOT_A_LINE_END = /[^\r\n]/g;

// `R"tag(`, with any encoding prefix, opens a raw string.
const RAW_PREFIX = /(?:^|\W)(?:u8|u|U|L)?R$/;
const RAW_OPEN = /^"([^\s()\\]{0,16})\(/;
// The `'` of `1'000'000` separates digits and opens no literal.
const INSIDE_A_NUMBER = /(?:^|[^\w'.])\.?\d[\w'.]*$/;
const STARTS_DIRECTIVE = /^[ \t\f\v]*(?:#|%:|\?\?=)/;
// What opens a comment, a string or a character literal.
const MAY_OPEN = /["'/]/g;

/** Whether the line ending before `end` goes on: a backslash, then blanks. */
function splicedBefore(text: string, end: number): boolean {
  let at = text[end - 1] === "\r" ? end - 2 : end - 1;
  // gcc and clang also splice a backslash followed by blanks.
  while (" \t\f\v".includes(text[at] as string)) at -= 1;
  return text[at] === "\\";
}

/** Where the literal or comment that starts at `index` ends, and what it is. */
function lexemeAt(content: string, index: number) {
  const char = content[index] as string;
  const next = content[index + 1];
  if (char === "/" && next === "*") {
    const end = content.indexOf("*/", index + 2);
    return { stop: end === -1 ? content.length : end + 2 };
  }
  if (char === "/" && next === "/") {
    // A backslash at the end of the line continues the comment.
    let stop = index;
    for (;;) {
      stop = content.indexOf("\n", stop);
      if (stop === -1) return { kind: "line-comment", stop: content.length };
      if (!splicedBefore(content, stop)) return { kind: "line-comment", stop };
      stop += 1;
    }
  }
  if (char !== '"' && char !== "'") return undefined;
  if (RAW_PREFIX.test(content.slice(Math.max(0, index - 4), index))) {
    const open = RAW_OPEN.exec(content.slice(index, index + 19));
    if (open !== null) {
      const close = `)${open[1]}"`;
      const end = content.indexOf(close, index + open[0].length);
      return {
        kind: "raw-string",
        stop: end === -1 ? content.length : end + close.length,
      };
    }
  }
  if (
    char === "'" &&
    INSIDE_A_NUMBER.test(content.slice(Math.max(0, index - 64), index))
  )
    return undefined;
  let stop = index + 1;
  while (
    content[stop] !== undefined &&
    content[stop] !== char &&
    content[stop] !== "\n"
  ) {
    // A backslash before the line end (blanks and `\r` too) splices the
    // literal onto the next line.
    const splice = /^\\[ \t\f\v]*\r?\n/.exec(content.slice(stop, stop + 80));
    stop += splice !== null ? splice[0].length : content[stop] === "\\" ? 2 : 1;
  }
  // With the closing quote (or line end), if any.
  return { kind: "literal", stop: Math.min(stop + 1, content.length) };
}

/**
 * The file twice over, both line by line as written.
 *
 * - `code`: comments blanked, literals kept (a raw string blanked, so no line
 *   of it reads as a directive), and no `#` leading a line that only goes on
 *   from the line before.
 * - `statements`: the same length as the file, for finding what may be
 *   blanked. Comments are spaces, literals are zeros, and every line of a
 *   directive or of a backslash continuation is `#`.
 *
 * Also where the comments are, and for each line whether the directive on it
 * goes on to the next, by a backslash or a comment still open.
 */
export function readSource(content: string) {
  let code = "";
  let text = "";
  // Line ends inside a comment or a literal, which do not end a directive.
  const enclosed = new Set<number>();
  // Stryker disable next-line ArrayDeclaration: no other entry puts text back.
  const comments: [number, number][] = [];
  let index = 0;
  for (;;) {
    // Everything up to what may open a comment or a literal is copied whole.
    MAY_OPEN.lastIndex = index;
    const next = MAY_OPEN.exec(content)?.index ?? content.length;
    code += content.slice(index, next);
    text += content.slice(index, next);
    index = next;
    if (index === content.length) break;
    const lexeme = lexemeAt(content, index);
    if (lexeme === undefined) {
      code += content[index];
      text += content[index];
      index += 1;
      continue;
    }
    const { kind, stop } = lexeme;
    const written = content.slice(index, stop);
    // A comment has no kind of its own or is a line comment.
    if (kind !== "literal" && kind !== "raw-string")
      comments.push([index, stop]);
    if (kind === "literal") code += written;
    // A line comment runs to the line end, so dropping it leaves the line as
    // blank as spaces would.
    else if (kind === "line-comment") code += written.replace(/[^\n]/g, "");
    else code += written.replace(/[^\n]/g, " ");
    text += written.replace(
      NOT_A_LINE_END,
      kind === "literal" || kind === "raw-string" ? "0" : " ",
    );
    for (const lineEnd of written.matchAll(/\n/g))
      if (lineEnd.index < written.length - 1)
        enclosed.add(index + lineEnd.index);
    index = stop;
  }
  const codeByLine = code.split("\n");
  const statements = text.split("\n");
  const written = content.split("\n");
  let offset = 0;
  let continued = false;
  // Stryker disable next-line BooleanLiteral: nothing goes on into line one.
  let directive = false;
  const goesOn: boolean[] = [];
  for (const [line, source] of written.entries()) {
    const starts: boolean =
      !continued && STARTS_DIRECTIVE.test(statements[line] as string);
    directive = starts || (continued && directive);
    if (!starts)
      codeByLine[line] = (codeByLine[line] as string).replace(
        STARTS_DIRECTIVE,
        "",
      );
    if (directive || continued) statements[line] = "#".repeat(source.length);
    offset += source.length;
    continued =
      splicedBefore(source, source.length) ||
      (directive && enclosed.has(offset));
    goesOn.push(directive && continued);
    offset += 1;
  }
  return {
    code: codeByLine,
    statements: statements.join("\n"),
    comments,
    goesOn,
  };
}

/**
 * `blanked` with every comment of `content` put back. Blanking writes over
 * code only: half a blanked comment would comment out what follows it.
 */
function keepComments(
  blanked: string,
  content: string,
  comments: readonly (readonly [number, number])[],
): string {
  let out = "";
  let done = 0;
  for (const [start, stop] of comments) {
    out += blanked.slice(done, start) + content.slice(start, stop);
    done = stop;
  }
  return out + blanked.slice(done);
}

interface Directive {
  readonly line: number;
  readonly name: string;
  readonly rest: string;
}

function directiveAt(code: readonly string[], line: number) {
  const match = DIRECTIVE.exec((code[line] as string).replace(/\r$/, ""));
  if (match === null) return undefined;
  return {
    line,
    name: match[1] as string,
    rest: (match[2] as string).trim(),
  } satisfies Directive;
}

const OPENS = new Set(["if", "ifdef", "ifndef"]);

const SPLITS = new Set(["else", "elif", "elifdef", "elifndef"]);

/**
 * The `#endif` of every conditional that has no `#else`/`#elif` branch and no
 * directive line continuing with a backslash, by the line that opens it.
 */
function plainEndifs(code: readonly string[]): ReadonlyMap<number, number> {
  const ends = new Map<number, number>();
  const open: { line: number; split: boolean }[] = [];
  let continued = -1;
  for (let line = 0; line < code.length; line += 1) {
    const directive = directiveAt(code, line);
    if (directive === undefined) continue;
    if (directive.rest.endsWith("\\")) continued = line;
    if (OPENS.has(directive.name)) open.push({ line, split: false });
    else if (directive.name === "endif") {
      const closed = open.pop();
      // Stryker disable next-line EqualityOperator: a condition that ends in a
      // backslash matches no idiom.
      if (closed !== undefined && !closed.split && continued < closed.line)
        ends.set(closed.line, line);
    } else if (SPLITS.has(directive.name)) {
      const inside = open.at(-1);
      if (inside !== undefined) inside.split = true;
    }
  }
  return ends;
}

// A condition is the directive's name, one space and the rest of its line.
const GUARD_OPEN =
  /^(?:ifndef ([A-Za-z_]\w*)|if !\s*defined\s*(?:\(\s*([A-Za-z_]\w*)\s*\)|([A-Za-z_]\w*)))$/;
const CPLUSPLUS_OPEN =
  /^(?:ifdef __cplusplus|if defined\s*(?:\(\s*__cplusplus\s*\)|__cplusplus))$/;

function condition(directive: Directive): string {
  return `${directive.name} ${directive.rest}`;
}

function blankLines(lines: string[], from: number, to: number): void {
  for (let line = from; line <= to; line += 1) {
    lines[line] = (lines[line] as string).replace(/[^\r]/g, " ");
  }
}

function isBlank(line: string): boolean {
  return line.trim().length === 0;
}

// A trigraph (`??/` splices lines in strict modes) means the build mode
// decides how the file lexes: nothing is blanked.
const TRIGRAPH = /\?\?[=/'()!<>-]/;

/** `text` with each outermost bracketed group emptied: `f<>()`. */
function foldBrackets(text: string): string {
  const closers: string[] = [];
  let out = "";
  for (const char of text) {
    const inside = closers.at(-1);
    if (char === inside) {
      closers.pop();
      if (closers.length === 0) out += char;
      continue;
    }
    // Between parentheses or brackets, `<` and `>` compare.
    const closer =
      char === "("
        ? ")"
        : char === "["
          ? "]"
          : char === "<" && (inside === undefined || inside === ">")
            ? ">"
            : undefined;
    if (inside === undefined) out += char;
    if (closer !== undefined) closers.push(closer);
  }
  return out;
}

// `class Name<>`, after any export macros or attributes.
const CLASS_INSTANTIATION =
  /^\s*(?:class|struct|union)\s+(?:(?:[A-Za-z_]\w*(?:\s*\(\))?|\[\])\s+)*(?:::\s*)?(?:[A-Za-z_]\w*(?:\s*<>)?\s*::\s*(?:template\s+)?)*[A-Za-z_]\w*\s*<>\s*$/;
// A head, one parameter list, then only qualifiers and upper-case macros. A
// head that names no template arguments must be on the one line, so that
// `extern template void` without its `;` never takes the next declaration.
const FUNCTION_INSTANTIATION =
  /^(?:[^()]*<>[^()]*|[^()\n]*)\(\)(?:\s|&|\(\)|(?:const|volatile|override|final|[A-Z][A-Z0-9_]+)\b)*$/;

/**
 * Whether `extern template ...;` is one explicit instantiation and nothing
 * more, so that a statement missing its `;` cannot take the next one with it.
 */
function isOneInstantiation(statement: string): boolean {
  const folded = foldBrackets(
    statement.slice(statement.indexOf("template") + "template".length, -1),
  );
  // Once it names arguments or parameters it could end, so only `::` or a
  // parenthesis may start a later line.
  const complete = folded.search(/<>|\(\)/);
  // Where it names neither, only the last character is looked at.
  if (/\n(?!\s*(?:::|\(|$))/.test(folded.slice(complete))) return false;
  if (/^\s*(?:class|struct|union)\b/.test(folded))
    return CLASS_INSTANTIATION.test(folded);
  return FUNCTION_INSTANTIATION.test(
    folded.replace(
      /\b(?:decltype|__declspec|__attribute__|alignas|noexcept|throw)\b(?:\s*\(\))?/g,
      "",
    ),
  );
}

const EXTERN_TEMPLATE = /^[ \t]*extern\s+template\b/gm;
// What ends a statement or breaks it off: `::` does neither.
const ENDS_STATEMENT = /[;{}#\\]|(?<!:):(?!:)/g;
// Longer statements stay as written, which bounds the reading of each.
const MAX_STATEMENT = 2_000;

/**
 * `blanked` without each explicit instantiation the file declares extern:
 * `extern template void g<int>(int);` declares nothing new, and the grammar
 * cannot read it for a function. Only a whole statement on real code is
 * blanked: never a directive or a backslash continuation, and never past a
 * brace, a directive or what might be the next statement. One that names an
 * operator stays: the grammar reads some of those, and their records keep.
 */
function withoutExternTemplates(blanked: string, statements: string): string {
  const starts = Array.from(
    statements.matchAll(EXTERN_TEMPLATE),
    (match) => match.index,
  );
  let out = "";
  let done = 0;
  let stop = -1;
  for (const [index, start] of starts.entries()) {
    // Searched again only past the last end found, so the file is read once.
    // Stryker disable next-line ConditionalExpression,EqualityOperator: only
    // saves time.
    if (stop < start) {
      ENDS_STATEMENT.lastIndex = start;
      stop = ENDS_STATEMENT.exec(statements)?.index ?? statements.length;
    }
    if (statements[stop] !== ";" || stop - start >= MAX_STATEMENT) continue;
    // Another one starts first: this one is not whole. The shape check says so
    // too; asking here keeps each statement read once.
    // Stryker disable next-line ConditionalExpression,LogicalOperator,EqualityOperator
    if ((starts[index + 1] ?? stop) < stop) continue;
    const statement = statements.slice(start, stop + 1);
    if (/\boperator\b/.test(statement) || !isOneInstantiation(statement))
      continue;
    out +=
      blanked.slice(done, start) +
      blanked.slice(start, stop + 1).replace(NOT_A_LINE_END, " ");
    done = stop + 1;
  }
  return out + blanked.slice(done);
}

function withoutHeaderIdioms(
  content: string,
  { code, goesOn }: ReturnType<typeof readSource>,
): string {
  const endifs = plainEndifs(code);
  const lines = content.split("\n");
  // Code that a comment carries into a directive's line would be left behind.
  const spills = (line: number): boolean => {
    for (let at = line; goesOn[at]; at += 1)
      if (!isBlank(code[at + 1] as string)) return true;
    return false;
  };
  const used = code
    .map((line, index) => (isBlank(line) ? -1 : index))
    .filter((index) => index >= 0);
  // Include guard: the first code line opens it, the second defines the
  // guard name and the last code line is its own `#endif`.
  // With a second code line there are a first and a last one.
  const first = used[0] as number;
  const second = used[1];
  const last = used.at(-1) as number;
  if (second !== undefined) {
    const open = directiveAt(code, first);
    const guard =
      open === undefined ? undefined : GUARD_OPEN.exec(condition(open));
    const name = guard?.[1] ?? guard?.[2] ?? guard?.[3];
    const define = directiveAt(code, second);
    // The guard's own `#define G` (or `G 1`, `G G`) defines nothing the code uses;
    // a guard name with any other body (a line that goes on with `\` too) is
    // a macro of the file.
    if (
      name !== undefined &&
      // `#ifndef __GNUC__` / `#define __GNUC__ 1` tests the compiler.
      !name.startsWith("__") &&
      define?.name === "define"
    ) {
      const words = define.rest.split(/\s+/);
      if (
        words[0] === name &&
        (words.length === 1 ||
          (words.length === 2 && (words[1] === "1" || words[1] === name))) &&
        endifs.get(first) === last &&
        ![first, second, last].some(spills)
      ) {
        blankLines(lines, first, first);
        blankLines(lines, second, second);
        blankLines(lines, last, last);
      }
    }
  }
  // Linkage guards: `#ifdef __cplusplus`, one line `extern "C" {` or `}`,
  // then `#endif`.
  for (let line = 0; line < code.length; line += 1) {
    const open = directiveAt(code, line);
    if (open === undefined) continue;
    const disabled = condition(open) === "if 0";
    if (!disabled && !CPLUSPLUS_OPEN.test(condition(open))) continue;
    const endif = endifs.get(line);
    if (endif === undefined || spills(line) || spills(endif)) continue;
    if (disabled) {
      blankLines(lines, line, endif);
      line = endif;
      continue;
    }
    // Two lines of code already say it is no linkage guard.
    const body: string[] = [];
    // Stryker disable next-line ConditionalExpression,EqualityOperator: only
    // saves time.
    for (let at = line + 1; at < endif && body.length < 2; at += 1) {
      const entry = code[at] as string;
      if (!isBlank(entry)) body.push(entry.replace(/\s+/g, " ").trim());
    }
    if (
      body.length === 1 &&
      ['extern "C" {', 'extern "C"{', "}"].includes(body[0] as string)
    ) {
      blankLines(lines, line, endif);
      line = endif;
    }
  }
  return lines.join("\n");
}

// Without one of these no header idiom can be there.
const IDIOM_WORDS = /ifndef|defined|__cplusplus|if[ \t]*(?:0|\/\*)/;

/** Blanks what is asked for, reading the file once. */
function blankIdioms(
  content: string,
  wanted: { readonly header: boolean; readonly externTemplates: boolean },
): string {
  if (TRIGRAPH.test(content)) return content;
  // Stryker disable ConditionalExpression,LogicalOperator,StringLiteral: a
  // file without the words has nothing to blank; skipping it only saves time.
  const header = wanted.header && IDIOM_WORDS.test(content);
  const externTemplates =
    wanted.externTemplates &&
    content.includes("extern") &&
    content.includes("template");
  if (!header && !externTemplates) return content;
  // Stryker restore ConditionalExpression,LogicalOperator,StringLiteral
  const source = readSource(content);
  let out = header ? withoutHeaderIdioms(content, source) : content;
  if (externTemplates) out = withoutExternTemplates(out, source.statements);
  return keepComments(out, content, source.comments);
}

export function blankHeaderIdioms(content: string): string {
  return blankIdioms(content, { header: true, externTemplates: false });
}

export function blankExternTemplates(content: string): string {
  return blankIdioms(content, { header: false, externTemplates: true });
}

/** A C or C++ file as the grammar is given it. */
export function blankForParsing(content: string, language: "c" | "cpp") {
  return blankIdioms(content, {
    header: true,
    externTemplates: language === "cpp",
  });
}
