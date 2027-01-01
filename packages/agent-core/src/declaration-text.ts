import { lexComments } from "./comment-syntax.js";

/**
 * Source text as the firm-edit gate and the staged declaration comparison
 * read it: one lexer that tells comments from strings, templates and regex
 * literals in C-style source, used to normalize a declaration for comparing
 * two versions of it (`normalizeDeclarationText`) and to find the plain
 * prose comments that a firm-edit review does not need to look at
 * (`codeLines`). JavaScript and TypeScript are lexed here; the other
 * languages by `comment-syntax.ts`.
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

type Scan = {
  /** The text with comments and layout dropped (see `normalizeDeclarationText`). */
  normalized: string;
  /** Every comment outside a literal, in order. */
  comments: Comment[];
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
  const comments: Comment[] = [];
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
      comments.push({
        start: index,
        end: end === -1 ? text.length : end,
        block: false,
      });
      index = end === -1 ? text.length : end;
      continue;
    }
    if (char === "/" && next === "*") {
      const end = text.indexOf("*/", index + 2);
      if (end === -1) clean = false;
      else comments.push({ start: index, end: end + 2, block: true });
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
    // After `)` a `/` may divide or open a regex, as after `++` and `--`:
    // where the two readings may put the comments elsewhere (a comment opener
    // or a quote in the would-be regex), vouch for neither.
    if (char === "/" && regexLiterals && /(?:\)|\+\+|--)$/.test(out)) {
      const end = regexEnd(text, index);
      if (
        end !== undefined &&
        (!out.endsWith(")") || /\/[/*]|["'`]/.test(text.slice(index, end)))
      )
        clean = false;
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
  return { normalized: out, comments, clean };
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
 * linter, a formatter, a coverage or mutation run or an analyzer rather than
 * to a reader. Matched anywhere in the comment, case-insensitively, so
 * `eslint-disable`, a mutation-testing directive, `v8 ignore`, `shellcheck`
 * and `fallthrough` are all found.
 */
const TOOL_WORDS =
  /ignore|disable|enable|pragma|noqa|nolint|fall(?:s|ing)?[ -]?thr(?:ough|u)?|drop[ -]?through|stryker|eslint|biome|prettier|v8|c8|istanbul|vite|webpack|ts-|tslint|jshint|jscs|sourcemappingurl|region|noinspection|nosonar|sonar|semgrep|codeql|lgtm|snyk|deno|oxlint|rome|swc|babel|terser|uglify|esbuild|rollup|coverage|cspell|jest|vitest|mocha|graphql|lint|clang|iwyu|coverity|gcov|lcov|nocov|argsused|notreached|varargs|printflike|mypy|pyright|pytype|pyre|ruff|flake8|bandit|nosec|isort|black|yapf|autopep|fmt|rubocop|sorbet|typed|shellcheck|clippy|phpstan|psalm|phpcs|sqlfluff|swiftformat|detekt|golangci|staticcheck|credo|dialyzer|checkstyle|pmd|suppress|resharper|gdformat|coding|frozen_string|vim|emacs|sourcery|skipcq|gitleaks|trufflehog|checkov|tfsec|trivy|zizmor|formatter|no[ -]?break|\$[^\s$]+\$/i;

/** Words a block comment opens with when a linter reads it (`/* global x *\/`). */
const BLOCK_DIRECTIVE = /^\s*(?:globals?|exported|env)\b/i;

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

/** A notebook cell marker (`# %%`, `# In[1]`), which Jupytext and editors read. */
const CELL_MARKER = /^\s*(?:%%|<codecell>|In ?\[[\d ]*\])/;

function prose(body: string): boolean {
  return (
    !DIRECTIVE_CHARS.test(body) &&
    !TOOL_WORDS.test(body) &&
    !CELL_MARKER.test(body)
  );
}

/**
 * Whether a line comment (its text from the marker to the end of its line)
 * is plain prose a firm-edit review may skip: the marker and a space, then
 * text with no directive punctuation and no tool word. A doubled or extended
 * marker (`///`, `//!`, `##`, `#!`, `---`, `%%`) is never plain, and neither
 * is a comment this cannot read as prose, so an unfamiliar directive is kept
 * in the code.
 */
function plainLineComment(comment: string, marker: string): boolean {
  if (!comment.startsWith(`${marker} `)) return false;
  return prose(comment.slice(marker.length + 1));
}

/** The one-line block comment forms that may be plain: opener and closer. */
const BLOCK_FORMS: readonly (readonly [string, string])[] = [
  ["/*", "*/"],
  ["<#", "#>"],
  ["--[[", "]]"],
];

/**
 * Whether a block comment is plain prose: it opens and closes on one line,
 * its opener is followed by a space, and its body has no directive
 * punctuation and no tool word. `/** doc *\/` and `/*! banner *\/` are never
 * plain.
 */
function plainBlockComment(comment: string): boolean {
  const form = BLOCK_FORMS.find(([open]) => comment.startsWith(`${open} `));
  if (form === undefined || comment.includes("\n")) return false;
  const body = comment.slice(form[0].length + 1, -form[1].length);
  return prose(body) && !BLOCK_DIRECTIVE.test(body);
}

/** The languages the plain-comment rule covers. */
type LexedLanguage = Parameters<typeof lexComments>[1];
type Comment = NonNullable<ReturnType<typeof lexComments>>[number];

type PlainCommentLanguage =
  | "javascript"
  | "typescript"
  | "perl-or-prolog"
  | LexedLanguage;

/**
 * The language of each extension Kibi reads declarations from, as its source
 * classification and tree-sitter catalog map them. A `.h` header is lexed as
 * C++, which reads C as well; `.pl` is decided by its content.
 */
const STRIP_LANGUAGE_BY_EXTENSION: Readonly<
  Record<string, PlainCommentLanguage>
> = {
  ts: "typescript",
  tsx: "typescript",
  mts: "typescript",
  cts: "typescript",
  js: "javascript",
  jsx: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  bash: "bash",
  sh: "bash",
  c: "c",
  m: "c",
  h: "cpp",
  cc: "cpp",
  cpp: "cpp",
  cxx: "cpp",
  hh: "cpp",
  hpp: "cpp",
  hxx: "cpp",
  mm: "cpp",
  cs: "csharp",
  dart: "dart",
  ex: "elixir",
  exs: "elixir",
  gd: "gdscript",
  go: "go",
  hcl: "hcl",
  tf: "hcl",
  java: "java",
  kt: "kotlin",
  kts: "kotlin",
  lua: "lua",
  php: "php",
  ps1: "powershell",
  psm1: "powershell",
  pl: "perl-or-prolog",
  plt: "prolog",
  py: "python",
  pyi: "python",
  rb: "ruby",
  rs: "rust",
  sc: "scala",
  scala: "scala",
  swift: "swift",
  zig: "zig",
};

/**
 * The language of a path the plain-comment rule covers, or undefined for any
 * other file: one Kibi reads whole (CSS, SQL, JSON, ...) holds no
 * declaration, so its comments are always code.
 */
export function plainCommentLanguage(
  filePath: string,
): PlainCommentLanguage | undefined {
  const name = filePath.slice(filePath.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  if (dot <= 0) return undefined;
  const extension = name.slice(dot + 1).toLowerCase();
  // A file's extension is any word, `constructor` among them.
  return Object.hasOwn(STRIP_LANGUAGE_BY_EXTENSION, extension)
    ? STRIP_LANGUAGE_BY_EXTENSION[extension]
    : undefined;
}

// Lines only Prolog source starts with: a directive, a clause or DCG rule
// whose head is an atom or compound term, or a one-line fact.
const PROLOG_LINE =
  // rationale: the CLI's source classification tests, which classify files by
  // this pattern, kill its mutants; they do not run in this package's lane.
  // Stryker disable next-line Regex
  /^(?::-\s|[a-z][A-Za-z0-9_]*(?:\([^\n]*\))?\s*(?::-|-->)(?:\s|$)|[a-z][A-Za-z0-9_]*\([^\n;]*\)\.[ \t]*(?:%[^\n]*)?$)/m;
// Lines only Perl source starts with.
const PERL_LINE =
  // rationale: the CLI's source classification tests, which classify files by
  // this pattern, kill its mutants; they do not run in this package's lane.
  // Stryker disable next-line Regex
  /^(?:\s*use\s+(?:strict|warnings|utf8|[A-Z][\w:]*)\b[^\n]*;|\s*package\s+[A-Za-z_][\w:]*\s*;|\s*sub\s+[A-Za-z_]\w*\s*\{|\s*my\s+[$@%]|=(?:pod|head1)\b|__(?:END|DATA)__$)/m;

/** Characters of a `.pl` file read to tell Prolog from Perl. */
const MAX_CONTENT_SNIFF_LENGTH = 65_536;

/**
 * Resolves a `.pl` file without a shebang to Prolog or Perl when only one of
 * them matches its leading content. Both or neither leaves it ambiguous.
 */
export function perlOrPrologByContent(
  content: string,
): "prolog" | "perl" | undefined {
  const prefix = content.slice(0, MAX_CONTENT_SNIFF_LENGTH);
  const prolog = PROLOG_LINE.test(prefix);
  const perl = PERL_LINE.test(prefix);
  if (prolog === perl) return undefined;
  return prolog ? "prolog" : "perl";
}

/** Whether a `.pl` file is Prolog: by its shebang, else by its content. */
function isProlog(content: string): boolean {
  if (content.startsWith("#!"))
    return /^#![^\n]*\b(?:swipl|gprolog|prolog)\b/.test(content);
  return perlOrPrologByContent(content) === "prolog";
}

/**
 * A file's lines in two forms: as written, and with each plain comment taken
 * out. A line that held only plain comments is null, so removing or adding
 * such a line changes nothing; a comment beside code leaves the code.
 */
export type CodeLines = {
  readonly raw: readonly string[];
  readonly stripped: readonly (string | null)[];
};

/**
 * `line` without the comment on its columns `from`..`to`, leaving no two
 * tokens joined; null when nothing else was on it.
 */
function without(line: string, from: number, to: number): string | null {
  const before = line.slice(0, from);
  const after = line.slice(to);
  const head = before.trimEnd();
  const tail = after.trimStart();
  if (head === "") {
    if (tail === "") return null;
    return before + tail;
  }
  if (tail === "") return head;
  if (/[([{]$/.test(head)) return head + tail;
  if (/^[)\]},;]/.test(tail)) return head + tail;
  return `${head} ${tail}`;
}

/**
 * Whether a comment on a line of its own continues the line above (after a
 * `\`, or PowerShell's backtick), so taking it out would join two statements.
 */
function splitsContinuation(previous: string | undefined): boolean {
  // rationale: the first line has no line above, and any stand-in without a
  // trailing `\` or backtick reads the same.
  // Stryker disable next-line StringLiteral
  return /[\\\x60]\s*$/.test(previous ?? "");
}

/**
 * Languages whose doc tool reads an ordinary comment on a declaration (godoc,
 * RDoc and YARD), and the line that starts a function body, where it reads none.
 */
const BODY_OPENERS: Partial<Record<PlainCommentLanguage, RegExp>> = {
  go: /^func\b/,
  // `private def` and its like open a method too.
  ruby: /^\s*(?:\w+\s+)?def\b/,
};

/**
 * The comment line that makes its whole run of comment lines documentation:
 * PowerShell comment-based help, LDoc and shdoc.
 */
const DOC_STARTERS: Partial<Record<PlainCommentLanguage, RegExp>> = {
  // Help keywords are read in any case.
  powershell: /^(?:<#|#)\s*\.[A-Za-z]/,
  lua: /^---/,
  bash: /^#\s*@/,
};

function indentOf(line: string): number {
  return line.length - line.trimStart().length;
}

/** A Go comment or literal: what a brace or a line's start may hide in. */
const GO_TOKEN =
  /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`[^`]*`/g;

/** `text` with every Go comment and literal blanked, its line breaks kept. */
function goCode(text: string): string {
  return text.replace(GO_TOKEN, (token) => token.replace(/[^\n]/g, " "));
}

/**
 * The lines of each `func Example` body in blanked Go code, found by its
 * braces: indentation inside a literal or unformatted code says nothing.
 */
function exampleLines(code: string): Set<number> {
  const lines = new Set<number>();
  // rationale: in Go, `func Example` stands nowhere but at a line's start.
  // Stryker disable next-line Regex
  for (const header of code.matchAll(/^func\s+Example/gm)) {
    let line = code.slice(0, header.index).split("\n").length - 1;
    let depth = 0;
    for (const char of code.slice(header.index)) {
      if (char === "\n") line++;
      else if (char === "{") depth++;
      else if (char === "}" && --depth === 0) break;
      lines.add(line);
    }
  }
  return lines;
}

/** Whether line `at` is inside a function body, read from the indentation. */
function inBody(
  raw: readonly string[],
  at: number,
  opener: RegExp,
  commentLines: ReadonlySet<number>,
): boolean {
  let depth = indentOf(raw[at] as string);
  for (let line = at - 1; line >= 0; line--) {
    const text = raw[line] as string;
    // A long signature closes with a `)` left of the body it opens.
    if (commentLines.has(line) || text.trim() === "" || /^\)/.test(text))
      continue;
    if (indentOf(text) >= depth) continue;
    if (opener.test(text)) return true;
    depth = indentOf(text);
  }
  return false;
}

/**
 * Whether a doc or test tool reads the comment at column `from` of `line`. Unsure reads as documentation, which stays code.
 */
function documentation(
  raw: readonly string[],
  language: PlainCommentLanguage,
  line: number,
  from: number,
  commentLines: ReadonlySet<number>,
  go: { code: readonly string[]; examples: ReadonlySet<number> } | undefined,
): boolean {
  const alone = (raw[line] as string).slice(0, from).trim() === "";
  // `go test` asserts an example's `// Output:` comment and what follows it.
  if (go?.examples.has(line)) return true;
  // Go's body is read without what its multi-line literals hold.
  const lines = go?.code ?? raw;
  // `analysistest` asserts a `// want` comment.
  const source = (raw[line] as string).slice(from);
  if (language === "go" && /^\/[/*] want\b/.test(source)) return true;
  const opener = BODY_OPENERS[language];
  // A comment after code documents what that line declares.
  if (!alone)
    return opener !== undefined && !inBody(lines, line, opener, commentLines);
  let first = line;
  while (commentLines.has(first - 1)) first--;
  let last = line;
  while (commentLines.has(last + 1)) last++;
  const starter = DOC_STARTERS[language];
  if (
    starter !== undefined &&
    raw.slice(first, last + 1).some((each) => starter.test(each.trimStart()))
  )
    return true;
  // A blank line or the end of a block: the run is on no declaration.
  const next = raw[last + 1] ?? "";
  if (/^\s*(?:$|[})]|end\b)/.test(next)) return false;
  // terraform-docs reads the comment above a top-level block.
  if (language === "hcl") return indentOf(next) === 0;
  return opener !== undefined && !inBody(lines, last + 1, opener, commentLines);
}

/** The lines that hold comments and nothing else. */
function commentOnlyLines(
  text: string,
  comments: readonly Comment[],
): Set<number> {
  // Each comment as a mark no source holds, its line breaks kept.
  let code = "";
  let end = 0;
  for (const comment of comments) {
    const marked = text.slice(comment.start, comment.end);
    code += text.slice(end, comment.start);
    // rationale: one mark or many of them match the line test alike.
    // Stryker disable next-line Regex
    code += marked.replace(/[^\n]+/g, "\uE000");
    end = comment.end;
  }
  code += text.slice(end);
  const lines = code.split("\n");
  return new Set(
    [...lines.keys()].filter((at) =>
      /^\s*\uE000[\s\uE000]*$/.test(lines[at] as string),
    ),
  );
}

/** The plain-comment lines of `content`, given its comments. */
function strip(
  text: string,
  language: PlainCommentLanguage,
  comments: readonly Comment[],
): CodeLines {
  const raw = text.split("\n");
  const stripped: (string | null)[] = [...raw];
  const script = SCRIPT_LANGUAGES.has(language);
  // Line start offsets, to place each comment on its line.
  const starts: number[] = [];
  let offset = 0;
  for (const line of raw) {
    starts.push(offset);
    offset += line.length + 1;
  }
  const commentLines = commentOnlyLines(text, comments);
  const code = language === "go" ? goCode(text) : undefined;
  const go =
    code === undefined
      ? undefined
      : { code: code.split("\n"), examples: exampleLines(code) };
  let line = 0;
  // Lines of a Prolog `%!` or `%%` documentation block: all of them are code.
  let documented: number | undefined;
  const found: { line: number; from: number; to: number }[] = [];
  for (const comment of comments) {
    while ((starts[line + 1] ?? Number.POSITIVE_INFINITY) <= comment.start)
      line += 1;
    const from = comment.start - (starts[line] as number);
    const source = text.slice(comment.start, comment.end);
    const written = raw[line] as string;
    const alone = written.slice(0, from).trim() === "";
    // Only Prolog writes a comment that starts with `%`.
    if (alone && (documented === line - 1 || /^%[%!]/.test(source))) {
      documented = line;
      continue;
    }
    const marker = LINE_MARKERS.find((each) => source.startsWith(each));
    const plain = comment.block
      ? plainBlockComment(source)
      : plainLineComment(source, marker as string);
    if (!plain) continue;
    if (documentation(raw, language, line, from, commentLines, go)) continue;
    if (!script && alone && splitsContinuation(raw[line - 1])) continue;
    found.push({ line, from, to: from + source.length });
  }
  // From the right, so the columns of the comments before stay where they are.
  for (const { line, from, to } of found.reverse())
    stripped[line] = without(stripped[line] as string, from, to);
  return { raw, stripped };
}

/** Languages `scanSource` lexes. */
const SCRIPT_LANGUAGES: ReadonlySet<string> = new Set([
  "javascript",
  "typescript",
]);

/** The line comment markers of the covered languages. */
const LINE_MARKERS = ["//", "#", "--", "%"];

const memo = new Map<string, CodeLines | undefined>();
const MEMO_LIMIT = 8;

/** The comments of `text`, or undefined when they cannot be told apart. */
function commentsOf(
  text: string,
  language: PlainCommentLanguage,
): { language: PlainCommentLanguage; comments: Comment[] } | undefined {
  if (SCRIPT_LANGUAGES.has(language)) {
    const scan = scanSource(text, true);
    return scan.clean ? { language, comments: scan.comments } : undefined;
  }
  if (language === "perl-or-prolog" && !isProlog(text)) return undefined;
  // The script languages were read above.
  const lexed =
    language === "perl-or-prolog" ? "prolog" : (language as LexedLanguage);
  const comments = lexComments(text, lexed);
  return comments && { language: lexed, comments };
}

/**
 * The lines of `content`, or undefined when its comments cannot be told apart
 * reliably, in which case the caller compares the text as written.
 */
export function codeLines(
  content: string,
  language: PlainCommentLanguage,
): CodeLines | undefined {
  const key = `${language}\0${content}`;
  if (memo.has(key)) return memo.get(key);
  const text = content.replace(/\r\n/g, "\n");
  const scanned = commentsOf(text, language);
  const result = scanned && strip(text, scanned.language, scanned.comments);
  if (memo.size >= MEMO_LIMIT) memo.delete(memo.keys().next().value as string);
  memo.set(key, result);
  return result;
}
