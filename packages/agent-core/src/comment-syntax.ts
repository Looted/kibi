/**
 * Where the comments of a source file are, for the languages Kibi reads that
 * are not JavaScript or TypeScript (those are lexed by `declaration-text.ts`).
 *
 * This is not a parser. It steps over the literals each language has, and
 * refuses the whole file at anything it cannot vouch for (a literal that
 * never closes, a heredoc, an interpolation that nests quotes), so that text
 * inside a literal is never read as a comment. A refused file is compared as
 * written.
 *
 * The patterns are kept as `String.raw` sources, compiled sticky, one per
 * construct.
 */

/** A comment: its offsets, and whether it is a block comment. */
export type Comment = { start: number; end: number; block: boolean };

type Syntax = {
  /** Literals stepped over, tried in order at each token. */
  literals: readonly string[];
  /** A whole block comment. */
  block?: string;
  /** Block comments of this language nest, which this does not follow. */
  nests?: boolean;
  /** Constructs the lexer cannot vouch for: the file is refused. */
  refuse?: readonly string[];
  /** A line comment's marker. */
  line: string;
  /** Characters that start a literal: one no pattern matched is refused. */
  quotes: string;
  /** A line comment ending in `\` takes the next line with it. */
  splices?: boolean;
};

/** A string that ends on its line, unless a `\` carries it on. */
const STRING = String.raw`"(?!"")(?:\\[\s\S]|[^"\\\n])*"`;
const CHAR = String.raw`'(?!'')(?:\\[\s\S]|[^'\\\n])*'`;
const LONG_STRING = String.raw`"(?:\\[\s\S]|[^"\\])*"`;
const LONG_CHAR = String.raw`'(?:\\[\s\S]|[^'\\])*'`;
const TRIPLE_STRING = String.raw`"""(?!")(?:\\[\s\S]|[^\\])*?"""(?!")`;
const TRIPLE_CHAR = String.raw`'''(?!')(?:\\[\s\S]|[^\\])*?'''(?!')`;
const C_BLOCK = String.raw`/\*[\s\S]*?\*/`;
const C_UNCLOSED = String.raw`/\*`;

/** A header name between `<` and `>`, whose `//` opens no comment. */
const C_HEADER = String.raw`(?:#[ \t]*(?:include|include_next|import)|__has_include(?:_next)?[ \t]*\()[ \t]*<[^<>\n]*>`;

const C: Syntax = {
  literals: [
    C_HEADER,
    // A number, whose digit separators open no character.
    String.raw`\d(?:'?[\w.])*`,
    STRING,
    CHAR,
  ],
  block: C_BLOCK,
  refuse: [C_UNCLOSED],
  line: "//",
  quotes: `"'`,
  splices: true,
};

const CPP: Syntax = {
  ...C,
  literals: [
    String.raw`(?:u8|[uUL])?R"([^\s()\\]{0,16})\([\s\S]*?\)\1"`,
    ...C.literals,
  ],
  refuse: [C_UNCLOSED, String.raw`(?:u8|[uUL])?R"`],
};

const CSHARP: Syntax = {
  literals: [
    String.raw`"""(?!")[\s\S]*?"""(?!")`,
    String.raw`(?:\$@|@\$)"(?:""|\{[^{}"']*\}|[^"{}])*"`,
    String.raw`@"(?:""|[^"])*"`,
    String.raw`\$"(?!")(?:\{\{|\}\}|\\.|\{[^{}"'\n]*\}|[^"\\\n{}])*"`,
    STRING,
    CHAR,
  ],
  block: C_BLOCK,
  // A verbatim or interpolated string none of the patterns above reads.
  refuse: [C_UNCLOSED, String.raw`[$@]+"`],
  line: "//",
  quotes: `"'`,
};

const JAVA: Syntax = {
  ...C,
  literals: [TRIPLE_STRING, STRING, CHAR],
  splices: false,
};

const GO: Syntax = {
  literals: [STRING, CHAR, String.raw`\x60[^\x60]*\x60`],
  block: C_BLOCK,
  refuse: [C_UNCLOSED],
  line: "//",
  quotes: `"'\``,
};

const RUST: Syntax = {
  literals: [
    String.raw`[bc]?r(#*)"[\s\S]*?"\1`,
    String.raw`b?'(?:\\.[^'\n]*|[^'\\\n])'`,
    // A lifetime or a loop label.
    String.raw`'[\p{L}_][\p{L}\p{N}_]*(?!')`,
    LONG_STRING,
  ],
  block: C_BLOCK,
  nests: true,
  refuse: [C_UNCLOSED, String.raw`[bc]?r#*"`],
  line: "//",
  quotes: `"'`,
};

const SWIFT: Syntax = {
  literals: [
    String.raw`(#+)"""[\s\S]*?"""\1`,
    String.raw`(#+)"(?!"")[^\n]*?"\1`,
    String.raw`"""(?:\\\((?:[^()"]|\([^()"]*\))*\)|\\[^(]|[^\\])*?"""`,
    String.raw`"(?!"")(?:\\\((?:[^()"\n]|\([^()"\n]*\))*\)|\\[^(\n]|[^"\\\n])*"`,
  ],
  block: C_BLOCK,
  nests: true,
  refuse: [
    C_UNCLOSED,
    // Regular expression literals that may hold a quote or a slash.
    String.raw`#+/`,
    // One with a comment opener in a class, or with an escaped slash.
    String.raw`/(?![/*\s])[^\n]*?\[[^\]\n]*(?://|/\*)`,
    String.raw`/(?![/*\s])(?:[^/\\\n]|\\[^\n])*\\/`,
    String.raw`/(?![/*\s])(?:\\.|[^/\\\n])*["'](?:\\.|[^/\\\n])*/`,
  ],
  line: "//",
  quotes: `"'`,
};

/** A `${ }` holding a quote may nest the literal: left to be refused. */
const PLAIN_INTERPOLATION = String.raw`\$\{[^{}"'\n]*\}`;

const KOTLIN: Syntax = {
  literals: [
    String.raw`"""(?:${PLAIN_INTERPOLATION}|(?!\$\{)[\s\S])*?"""(?!")`,
    String.raw`"(?!"")(?:\\.|${PLAIN_INTERPOLATION}|(?!\$\{)[^"\\\n])*"`,
    CHAR,
    String.raw`\x60[^\x60\n]*\x60`,
  ],
  block: C_BLOCK,
  nests: true,
  refuse: [C_UNCLOSED],
  line: "//",
  quotes: `"'\``,
};

const SCALA: Syntax = {
  ...KOTLIN,
  // A raw interpolator escapes nothing.
  refuse: [C_UNCLOSED, 'raw"'],
};

const DART_SINGLE = String.raw`'(?!'')(?:\\.|${PLAIN_INTERPOLATION}|(?!\$\{)[^'\\\n])*'`;

const DART: Syntax = {
  literals: [
    String.raw`r"""[\s\S]*?"""`,
    String.raw`r'''[\s\S]*?'''`,
    String.raw`r"(?!"")[^"\n]*"`,
    String.raw`r'(?!'')[^'\n]*'`,
    String.raw`"""(?:\\[\s\S]|${PLAIN_INTERPOLATION}|(?!\$\{)[^\\])*?"""`,
    String.raw`'''(?:\\[\s\S]|${PLAIN_INTERPOLATION}|(?!\$\{)[^\\])*?'''`,
    String.raw`"(?!"")(?:\\.|${PLAIN_INTERPOLATION}|(?!\$\{)[^"\\\n])*"`,
    DART_SINGLE,
  ],
  block: C_BLOCK,
  nests: true,
  refuse: [C_UNCLOSED],
  line: "//",
  quotes: `"'`,
};

const ZIG: Syntax = {
  // `\\` starts a line of a multiline string.
  literals: [String.raw`\\\\[^\n]*`, STRING, CHAR],
  line: "//",
  quotes: `"'`,
};

const PYTHON: Syntax = {
  literals: [
    String.raw`[rR]?[fFtT][rR]?(["'])(?!\1\1)(?:\{\{|\\[\s\S]|\{(?:(?!\1)[^{}\n#]|\{[^{}\n]*\})*\}|(?!\1)[^\\\n{}])*\1`,
    TRIPLE_STRING,
    TRIPLE_CHAR,
    STRING,
    CHAR,
  ],
  // An f-string none of the patterns above read.
  refuse: [String.raw`[rR]?[fFtT][rR]?["'](?!["'])`],
  line: "#",
  quotes: `"'`,
};
const GDSCRIPT: Syntax = {
  literals: [TRIPLE_STRING, TRIPLE_CHAR, STRING, CHAR],
  line: "#",
  quotes: `"'`,
};

/** A `#{ }` whose own strings are plain ones; any other is refused. */
const HASH_INTERPOLATION = String.raw`#\{(?:[^{}"'\x60]|'[^'"{}\\]*'|"[^"'{}\\#]*")*\}`;
const HASH_STRING = String.raw`"(?:\\[\s\S]|${HASH_INTERPOLATION}|(?!#\{)[^"\\])*"`;
const HASH_CHAR = String.raw`'(?:\\[\s\S]|${HASH_INTERPOLATION}|(?!#\{)[^'\\])*'`;

const RUBY: Syntax = {
  literals: [
    // A block of documentation: stepped over, so never a plain comment.
    String.raw`^=begin\b[\s\S]*?^=end\b.*`,
    HASH_STRING,
    LONG_CHAR,
    // A word or symbol array with no quote in it.
    String.raw`%[wWiI](?:\[[^[\]\\"'\x60]*\]|\([^()\\"'\x60]*\)|\{[^{}\\"'\x60]*\})`,
    // A regular expression with no quote in it.
    String.raw`/(?![ \t=])(?:\\.|\[(?:\\.|[^\]\\\n"'\x60])*\]|#\{[^{}"'\x60/\n]*\}|[^/\\\n\["'\x60])*/`,
  ],
  refuse: [
    "^=begin",
    "^__END__",
    // Heredocs, percent literals, character literals and quote globals.
    String.raw`<<[~-]?["'\x60]?[A-Za-z_]`,
    String.raw`%[qQwWiIxrs]?[^\w\s=]`,
    String.raw`\?["'#\x60\\/]`,
    String.raw`\$["'\x60#/]`,
    // A regular expression holding a quote, or one not closed on its line.
    String.raw`/(?![ \t=])(?:\\.|[^/\\\n])*["'\x60](?:\\.|[^/\\\n])*/`,
    String.raw`(?<![\w)\]}"'\x60][ \t]*)/(?!(?:\\.|[^/\\\n])*/)`,
    // A \`/ \` or \`/=\` with a \`#\` before the next slash may be a regex.
    String.raw`/(?=[ \t=])(?:\\.|[^/\\\n])*#(?:\\.|[^/\\\n])*/`,
  ],
  line: "#",
  quotes: `"'\``,
};

const ELIXIR: Syntax = {
  literals: [
    String.raw`"""(?:\\[\s\S]|#\{[^{}"']*\}|(?!#\{)[^\\])*?"""`,
    String.raw`'''(?:\\[\s\S]|#\{[^{}"']*\}|(?!#\{)[^\\])*?'''`,
    String.raw`~[A-Za-z]+(?:/[^/\\\n"'#]*/|\([^()\\\n"'#]*\)|\[[^[\]\\\n"'#]*\]|\{[^{}\\\n"'#]*\}|\|[^|\\\n"'#]*\||<[^<>\\\n"'#]*>|"(?!"")[^"\\\n#]*")`,
    // A character literal: `?#` and `?"` open nothing.
    String.raw`(?<![\p{L}\p{N}_])\?(?:\\.|\S)`,
    `(?!""")${HASH_STRING}`,
    `(?!''')${HASH_CHAR}`,
  ],
  refuse: [String.raw`~[A-Za-z]`, `"""`, "'''"],
  line: "#",
  quotes: `"'`,
};

/**
 * A shell `${ }` this can step over whole: plain words, escapes, plain quoted
 * strings and one nested `${ }`. Any other `${` is refused.
 */
const SHELL_PARAMETER = String.raw`\$\{(?:\\[^\n]|'[^'{}\n]*'|"[^"{}\\\x60$\n]*"|\$(?![{(])|\$\{[^{}"'\x60\n(\\$]*\}|[^{}"'\x60\n(\\$])*\}`;

/**
 * A double-quoted shell string whose `$( )` commands quote strings of their
 * own, `depth` levels deep. Anything else in a `$( )` is refused.
 */
function shellString(depth: number): string {
  // rationale: at depth 0 the string takes no `$(`, and any stand-in for the
  // missing alternative that begins no string reads the same.
  const command =
    depth === 0
      ? // Stryker disable next-line StringLiteral
        ""
      : String.raw`|\$\((?:[^()"'\x60#\\]|'[^']*'|\([^()"'\x60#\\]*\)|${shellString(depth - 1)})*\)`;
  return String.raw`"(?:\\[\s\S]|\$\{[^{}"'\x60]*\}${command}|(?!\$[({])[^"\\\x60])*"`;
}

const BASH: Syntax = {
  literals: [
    String.raw`\\[\s\S]`,
    String.raw`\$#`,
    SHELL_PARAMETER,
    String.raw`\$'(?:\\[\s\S]|[^'\\])*'`,
    String.raw`'[^']*'`,
    shellString(3),
    String.raw`\x60[^\x60"'#\\]*\x60`,
  ],
  refuse: [
    String.raw`(?<!<)<<(?!<)`,
    String.raw`\$\{`,
    // After these a `#` may or may not open a comment.
    String.raw`(?<=[)<>])#`,
    // A \`#\` inside the parentheses of a \`=~\` pattern is part of it.
    String.raw`=~[^\n]*\([^)\n]*[ \t|(]#`,
    // Nor does a \`#\` in an extended glob group, \`@(a| # b)\`.
    String.raw`[?*+@!]\((?:[^()]|\([^()]*\))*#`,
  ],
  // `#` starts a comment only at the start of a word, which an escaped blank
  // or operator does not end.
  line: String.raw`(?<![^ \t\n;&|(])(?<!(?<!\\)(?:\\\\)*\\[ \t;&|(])#`,
  quotes: `"'\``,
};

const POWERSHELL: Syntax = {
  literals: [
    String.raw`@"[ \t]*\n[\s\S]*?\n"@`,
    String.raw`@'[ \t]*\n[\s\S]*?\n'@`,
    String.raw`\x60[\s\S]`,
    String.raw`"(?:\x60[\s\S]|""|(?!\$\()[^"\x60])*"`,
    String.raw`'(?:''|[^'])*'`,
  ],
  // Mid-word, or after an escaped blank, `<#` is part of a word.
  block: String.raw`(?<![^\s;|&(){}[])(?<!\x60[ \t])<#[\s\S]*?#>`,
  refuse: [
    "<#",
    "@[\"']",
    // Curly quotes quote too, and `--%` stops parsing.
    String.raw`[\u2018-\u201f]`,
    "--%",
    String.raw`(?<=[^\s;|&(){}])#`,
  ],
  // An escaped blank does not end a word.
  line: String.raw`(?<!\x60[ \t])#`,
  quotes: `"'`,
};

const LUA: Syntax = {
  literals: [String.raw`\[(=*)\[[\s\S]*?\]\1\]`, LONG_STRING, LONG_CHAR],
  block: String.raw`--\[(=*)\[[\s\S]*?\]\1\]`,
  refuse: [String.raw`--\[=*\[`, String.raw`\[=*\[`],
  line: "--",
  quotes: `"'`,
};

const HCL: Syntax = {
  literals: [
    String.raw`"(?:\\.|\$\$\{|%%\{|[$%]\{(?:[^{}"\n]|"(?:\\.|[^"\\\n{}$])*")*\}|(?![$%]\{)[^"\\\n])*"`,
  ],
  block: C_BLOCK,
  refuse: [C_UNCLOSED, String.raw`<<-?[A-Za-z_]`],
  line: "#|//",
  quotes: `"'`,
};

/** A `{$ }` or `${ }` holding a quote may nest the literal. */
const PHP: Syntax = {
  literals: [
    String.raw`"(?:\\[\s\S]|\{\$[^{}"']*\}|\$\{[^{}"']*\}|(?!\{\$|\$\{)[^"\\])*"`,
    LONG_CHAR,
    String.raw`\x60[^\x60"'#\\]*\x60`,
  ],
  block: C_BLOCK,
  refuse: [C_UNCLOSED, "<<<"],
  line: "//|#(?!\\[)",
  quotes: `"'\``,
};

const PROLOG: Syntax = {
  literals: [
    // A character code (`0'%`, `0''`) or a number in another radix.
    String.raw`0'(?:''|\\x[0-9a-fA-F]+\\|\\[0-7]+\\|\\[\s\S]|[\s\S])`,
    String.raw`\d+'[0-9a-zA-Z]+`,
    String.raw`"(?:""|\\[\s\S]|[^"\\])*"`,
    String.raw`'(?:''|\\[\s\S]|[^'\\])*'`,
    String.raw`\x60(?:\x60\x60|\\[\s\S]|[^\x60\\])*\x60`,
  ],
  block: C_BLOCK,
  nests: true,
  // Quasi quotations hold any text.
  refuse: [C_UNCLOSED, String.raw`\{\|`],
  line: "%",
  quotes: `"'\``,
};

/**
 * The comment syntax of each language, by the name `plainCommentLanguage`
 * gives it.
 */
const SYNTAX = {
  bash: BASH,
  c: C,
  cpp: CPP,
  csharp: CSHARP,
  dart: DART,
  elixir: ELIXIR,
  gdscript: GDSCRIPT,
  go: GO,
  hcl: HCL,
  java: JAVA,
  kotlin: KOTLIN,
  lua: LUA,
  php: PHP,
  powershell: POWERSHELL,
  prolog: PROLOG,
  python: PYTHON,
  ruby: RUBY,
  rust: RUST,
  scala: SCALA,
  swift: SWIFT,
  zig: ZIG,
} as const;

export type LexedLanguage = keyof typeof SYNTAX;

/** Java reads `\uXXXX` before it lexes: one may end a comment or a string. */
const JAVA_ESCAPED_DELIMITER = /\\u+00(?:0a|0d|22|27|2a|2f|5c)/i;

/** A Scala XML literal, whose text may hold `//` that is no comment. */
const SCALA_XML = /<\/[\p{L}_>]|\/>/u;

/** PHP is PHP only between its tags; the rest is output. */
const PHP_WHOLE_FILE = /^(?:#!.*\n)?<\?php\b(?![\s\S]*\?>\s*\S)/;

const WORD = String.raw`[\p{L}\p{N}_]+`;

/**
 * Every comment of `text` (LF line endings) outside a literal, in order, or
 * undefined when the lexer cannot vouch for where they are.
 */
export function lexComments(
  text: string,
  language: LexedLanguage,
): Comment[] | undefined {
  if (language === "java" && JAVA_ESCAPED_DELIMITER.test(text))
    return undefined;
  if (language === "php" && !PHP_WHOLE_FILE.test(text)) return undefined;
  if (language === "scala" && SCALA_XML.test(text)) return undefined;
  const syntax: Syntax = SYNTAX[language];
  const sticky = (source: string) => new RegExp(source, "muy");
  const literals = syntax.literals.map(sticky);
  const block = syntax.block === undefined ? [] : [sticky(syntax.block)];
  // rationale: a language with nothing to refuse reads the same with any
  // pattern its sources never hold.
  // Stryker disable next-line ArrayDeclaration
  const refuse = (syntax.refuse ?? []).map(sticky);
  const line = sticky(syntax.line);
  const word = sticky(WORD);

  const comments: Comment[] = [];
  let index = 0;
  const match = (pattern: RegExp): string | undefined => {
    pattern.lastIndex = index;
    return pattern.exec(text)?.[0];
  };
  const first = (patterns: readonly RegExp[]): string | undefined => {
    for (const pattern of patterns) {
      const found = match(pattern);
      if (found !== undefined) return found;
    }
    return undefined;
  };
  // rationale: at the end of the text no pattern matches and the index steps
  // past it, so <= reads the same.
  // Stryker disable next-line EqualityOperator
  while (index < text.length) {
    // A block comment before the literals: Lua's opens like a line comment.
    const comment = first(block);
    if (comment !== undefined) {
      if (syntax.nests && comment.includes("/*", 2)) return undefined;
      comments.push({
        start: index,
        end: index + comment.length,
        block: true,
      });
      index += comment.length;
      continue;
    }
    const literal = first(literals);
    if (literal !== undefined) {
      index += literal.length;
      continue;
    }
    if (first(refuse) !== undefined) return undefined;
    if (match(line) !== undefined) {
      const newline = text.indexOf("\n", index);
      const end = newline === -1 ? text.length : newline;
      if (syntax.splices && /(?:\\|\?\?\/)[ \t]*$/.test(text.slice(index, end)))
        return undefined;
      comments.push({ start: index, end, block: false });
      index = end;
      continue;
    }
    if (syntax.quotes.includes(text[index] as string)) return undefined;
    index += match(word)?.length ?? 1;
  }
  return comments;
}
