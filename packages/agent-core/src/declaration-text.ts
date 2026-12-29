/**
 * Source text as the firm-edit gate and the staged declaration comparison
 * read it: one lexer that tells comments from strings, templates and regex
 * literals in C-style source, used to normalize a declaration for comparing
 * two versions of it (`normalizeDeclarationText`) and to find the plain
 * prose comments of JavaScript and TypeScript that a firm-edit review does
 * not need to look at (`codeLines`).
 *
 * It lives here, rather than with the CLI, because the hosts' pre-edit hooks
 * must hash a symbol's code exactly as the commit gate does.
 */

/** Languages with line (`//`) and block comments and free layout. */
const C_STYLE_LANGUAGES = new Set([
  "c",
  "cpp",
  "c-or-cpp",
  "csharp",
  "go",
  "java",
  "javascript",
  "kotlin",
  "rust",
  "swift",
  "typescript",
]);

/** Languages with `/regex/` literals. */
const REGEX_LITERAL_LANGUAGES = new Set(["javascript", "typescript"]);

/** Keywords after which a `/` starts a regular expression. */
const REGEX_AFTER_WORD =
  /(?:^|[^\p{L}\p{N}_$])(?:return|typeof|instanceof|in|of|new|delete|void|throw|case|do|else|yield|await)$/u;

const WORD_CHAR = /[\p{L}\p{N}_$]/u;

/** Whether a `/` after the normalized text `out` starts a regex literal. */
function regexStarts(out: string): boolean {
  const previous = out[out.length - 1];
  if (previous === undefined) return true;
  if (/[(,=:[!&|?{};+\-*%<>~^]/.test(previous)) return true;
  return REGEX_AFTER_WORD.test(out);
}

/**
 * The end (exclusive) of the regex literal starting at `start`, flags
 * included; undefined when the line ends before it closes, so the `/` is
 * an operator.
 */
function regexEnd(text: string, start: number): number | undefined {
  let index = start + 1;
  let inClass = false;
  while (index < text.length) {
    const char = text[index] as string;
    if (char === "\n") return undefined;
    if (char === "\\") index += 2;
    else {
      if (char === "[") inClass = true;
      else if (char === "]") inClass = false;
      else if (char === "/" && !inClass) {
        index += 1;
        while (index < text.length && WORD_CHAR.test(text[index] as string))
          index += 1;
        return index;
      }
      index += 1;
    }
  }
  return undefined;
}

/**
 * Whether dropping the whitespace between `left` and `right` would join two
 * tokens into one (`return x`, `a + +b`).
 */
function spaceNeeded(left: string | undefined, right: string): boolean {
  if (left === undefined) return false;
  if (WORD_CHAR.test(left) && WORD_CHAR.test(right)) return true;
  return left === right && (left === "+" || left === "-");
}

/** A `//` comment: the offsets of its `//` and of its line's end. */
type LineComment = { start: number; end: number };

type Scan = {
  /** The text with comments and layout dropped (see `normalizeDeclarationText`). */
  normalized: string;
  /** Every `//` comment outside a literal or block comment, in order. */
  lineComments: LineComment[];
  /**
   * False when the lexer cannot vouch for where the comments are: a
   * literal or block comment that never closes, a string that runs over a
   * line end, a template whose `${` never closes, or JSX (`</` or `/>`
   * outside a literal), whose text may hold `//` that is not a comment.
   */
  clean: boolean;
};

/**
 * The offset of the backtick that closes the template literal opening at
 * `start`, or undefined when it never closes. A `${ }` expression is lexed
 * as code, so its braces, strings, comments and nested templates do not end
 * the literal early.
 */
function templateEnd(text: string, start: number): number | undefined {
  let index = start + 1;
  while (index < text.length) {
    const char = text[index];
    if (char === "\\") index += 2;
    else if (char === "`") return index;
    else if (char === "$" && text[index + 1] === "{") {
      const end = expressionEnd(text, index + 2);
      if (end === undefined) return undefined;
      index = end;
    } else index += 1;
  }
  return undefined;
}

/** The offset just past the `}` that closes a `${` expression whose body starts at `start`. */
function expressionEnd(text: string, start: number): number | undefined {
  let depth = 1;
  let index = start;
  while (index < text.length) {
    const char = text[index] as string;
    const next = text[index + 1];
    if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) return index + 1;
    } else if (char === "`") {
      const end = templateEnd(text, index);
      if (end === undefined) return undefined;
      index = end;
    } else if (char === '"' || char === "'") {
      index += 1;
      while (index < text.length && text[index] !== char) {
        if (text[index] === "\\") index += 1;
        else if (text[index] === "\n") return undefined;
        index += 1;
      }
    } else if (char === "/" && next === "/") {
      const end = text.indexOf("\n", index);
      if (end === -1) return undefined;
      index = end;
    } else if (char === "/" && next === "*") {
      const end = text.indexOf("*/", index + 2);
      if (end === -1) return undefined;
      index = end + 1;
    }
    index += 1;
  }
  return undefined;
}

function scanSource(text: string, regexLiterals: boolean): Scan {
  let out = "";
  let space = false;
  let clean = true;
  const lineComments: LineComment[] = [];
  const emit = (token: string) => {
    if (space && spaceNeeded(out[out.length - 1], token[0] as string))
      out += " ";
    space = false;
    out += token;
  };
  let index = 0;
  while (index < text.length) {
    const char = text[index] as string;
    const next = text[index + 1];
    if (char === "/" && next === "/") {
      const end = text.indexOf("\n", index);
      lineComments.push({ start: index, end: end === -1 ? text.length : end });
      index = end === -1 ? text.length : end;
      continue;
    }
    if (char === "/" && next === "*") {
      const end = text.indexOf("*/", index + 2);
      if (end === -1) clean = false;
      index = end === -1 ? text.length : end + 2;
      space = true;
      continue;
    }
    if (char === '"' || char === "'" || char === "`") {
      let end = index + 1;
      const closed = char === "`" ? templateEnd(text, index) : undefined;
      if (closed !== undefined) end = closed;
      else {
        // rationale: one step past the end reads undefined, which ends the
        // loop with the same slice, so <= is equivalent here.
        // Stryker disable next-line EqualityOperator
        while (end < text.length && text[end] !== char) {
          end += text[end] === "\\" ? 2 : 1;
        }
      }
      const literal = text.slice(index, end + 1);
      if (end >= text.length) clean = false;
      else if (char === "`") {
        // A template whose `${` never closes ends at the next backtick,
        // which the lexer cannot vouch for.
        if (closed === undefined) clean = false;
      } else if (literal.includes("\n") && !/\\\n/.test(literal)) clean = false;
      emit(literal);
      index = end + 1;
      continue;
    }
    if (char === "/" && regexLiterals && regexStarts(out)) {
      const end = regexEnd(text, index);
      if (end !== undefined) {
        emit(text.slice(index, end));
        index = end;
        continue;
      }
    }
    if ((char === "<" && next === "/") || (char === "/" && next === ">"))
      clean = false;
    if (/\s/.test(char)) space = true;
    else emit(char);
    index++;
  }
  return { normalized: out, lineComments, clean };
}

/**
 * Source text normalized for comparing two versions of a declaration. For a
 * C-style language, comments and layout whitespace are dropped (one space is
 * kept where two tokens would otherwise join), while string, template and
 * regex literals are kept verbatim, so a `//` inside a string or a
 * JavaScript regex is never read as a comment. Other languages may give
 * comments other forms, layout meaning or `//` another use (Python's integer
 * division), so only blank lines and trailing whitespace are dropped there.
 */
export function normalizeDeclarationText(
  text: string,
  language: string | undefined,
): string {
  if (!C_STYLE_LANGUAGES.has(String(language)))
    return text
      .split(/\r?\n/)
      .map((line) => line.trimEnd())
      .filter((line) => line !== "")
      .join("\n");
  return scanSource(text, REGEX_LITERAL_LANGUAGES.has(String(language)))
    .normalized;
}

/**
 * Words a comment names when it speaks to a tool, a compiler, a bundler, a
 * linter, a coverage or mutation run or an analyzer rather than to a
 * reader. Matched anywhere in the comment, case-insensitively, so
 * `eslint-disable`, a mutation-testing directive, `v8 ignore` and `fallthrough` are
 * all found.
 */
const TOOL_WORDS =
  /ignore|disable|enable|pragma|noqa|nolint|fallthrough|fallthru|stryker|eslint|biome|prettier|v8|c8|istanbul|vite|webpack|ts-|tslint|jshint|jscs|sourcemappingurl|region|noinspection|nosonar|sonar|semgrep|codeql|lgtm|snyk|deno|oxlint|rome|swc|babel|terser|uglify|esbuild|rollup|coverage|cspell|jest|vitest|mocha/i;

/**
 * Punctuation that makes a comment a directive or a marker (`@ts-expect-error`,
 * `#region`, `TODO:`, `#` for `__PURE__` annotations, `!` for license
 * banners, `+` for hints, `=` for settings), and characters that end a line in
 * JavaScript or hide text from a reader (line separators, other control
 * characters, bidirectional controls).
 */
const DIRECTIVE_CHARS =
  // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what this refuses.
  /[@#:+!=\u0000-\u0008\u000b-\u001f\u007f\u0085\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/;

/**
 * Whether a `//` comment (its text from the slashes to the end of its line)
 * is plain prose a firm-edit review may skip: `//` and a space, then text
 * with no directive punctuation and no tool word. `///`, `//!` and `//#`
 * are never plain, and neither is a comment this cannot read as prose, so
 * an unfamiliar directive is kept in the code.
 */
export function plainLineComment(comment: string): boolean {
  if (!comment.startsWith("// ")) return false;
  const body = comment.slice(3);
  return !DIRECTIVE_CHARS.test(body) && !TOOL_WORDS.test(body);
}

/** The JavaScript and TypeScript extensions the plain-comment rule covers. */
const STRIP_LANGUAGE_BY_EXTENSION: Readonly<
  Record<string, "javascript" | "typescript">
> = {
  ts: "typescript",
  tsx: "typescript",
  mts: "typescript",
  cts: "typescript",
  js: "javascript",
  jsx: "javascript",
  mjs: "javascript",
  cjs: "javascript",
};

/** The language of a JS or TS path, or undefined for any other file. */
export function plainCommentLanguage(
  filePath: string,
): "javascript" | "typescript" | undefined {
  const name = filePath.slice(filePath.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  if (dot <= 0) return undefined;
  const extension = name.slice(dot + 1).toLowerCase();
  // A file's extension is any word, `constructor` among them.
  return Object.hasOwn(STRIP_LANGUAGE_BY_EXTENSION, extension)
    ? STRIP_LANGUAGE_BY_EXTENSION[extension]
    : undefined;
}

/**
 * A file's lines in two forms: as written, and with each plain `//` comment
 * taken out. A line that held only a plain comment is null, so removing or
 * adding such a line changes nothing; a comment after code leaves the code.
 */
export type CodeLines = {
  readonly raw: readonly string[];
  readonly stripped: readonly (string | null)[];
};

const memo = new Map<string, CodeLines | undefined>();
const MEMO_LIMIT = 8;

/**
 * The lines of JS or TS `content`, or undefined when its comments cannot be
 * told apart reliably (see `Scan.clean`), in which case the caller compares
 * the text as written.
 */
export function codeLines(
  content: string,
  language: "javascript" | "typescript",
): CodeLines | undefined {
  const key = `${language}\0${content}`;
  if (memo.has(key)) return memo.get(key);
  const scan = scanSource(content.replace(/\r\n/g, "\n"), true);
  let result: CodeLines | undefined;
  if (scan.clean) {
    const normalized = content.replace(/\r\n/g, "\n");
    const raw = normalized.split("\n");
    const stripped: (string | null)[] = [...raw];
    // Line start offsets, to place each comment on its line.
    const starts: number[] = [];
    let offset = 0;
    for (const line of raw) {
      starts.push(offset);
      offset += line.length + 1;
    }
    let line = 0;
    for (const comment of scan.lineComments) {
      if (!plainLineComment(normalized.slice(comment.start, comment.end)))
        continue;
      while ((starts[line + 1] ?? Number.POSITIVE_INFINITY) <= comment.start)
        line += 1;
      const before = (raw[line] as string).slice(
        0,
        comment.start - (starts[line] as number),
      );
      stripped[line] = before.trim() === "" ? null : before.trimEnd();
    }
    result = { raw, stripped };
  }
  if (memo.size >= MEMO_LIMIT) memo.delete(memo.keys().next().value as string);
  memo.set(key, result);
  return result;
}
