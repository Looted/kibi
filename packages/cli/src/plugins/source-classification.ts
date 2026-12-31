export type SourceClassification =
  | Readonly<{
      kind: "language";
      language: string;
      source: "extension" | "shebang" | "explicit" | "content";
    }>
  | Readonly<{
      kind: "file-level";
      language: string;
      source: "extension" | "shebang" | "explicit" | "content";
      reason: string;
    }>
  | Readonly<{
      kind: "ambiguous";
      language: string;
      candidates: readonly string[];
      reason: string;
    }>
  | Readonly<{
      kind: "conflict";
      language: "unknown";
      extensionLanguage?: string;
      shebangLanguage?: string;
      explicitLanguage?: string;
      reason: string;
    }>
  | Readonly<{
      kind: "unknown";
      language: "unknown";
      reason: string;
    }>;

type ShebangInterpreter = Readonly<{
  name: string;
  language?: string;
  family?: "shell";
}>;

type ExtensionSignal =
  | Readonly<{ kind: "language"; language: string }>
  | Readonly<{ kind: "file-level"; language: string; reason: string }>
  | Readonly<{
      kind: "ambiguous";
      language: string;
      candidates: readonly string[];
    }>;

const MAX_SHEBANG_LENGTH = 512;
const MAX_CONTENT_SNIFF_LENGTH = 65_536;
const MAX_SHEBANG_TOKENS = 16;
const MAX_TOKEN_LENGTH = 128;

const LANGUAGE_EXTENSIONS: Readonly<Record<string, string>> = {
  ".bash": "bash",
  ".c": "c",
  ".cc": "cpp",
  ".cjs": "javascript",
  ".cpp": "cpp",
  ".cs": "csharp",
  ".cts": "typescript",
  ".cxx": "cpp",
  ".dart": "dart",
  ".ex": "elixir",
  ".exs": "elixir",
  ".gd": "gdscript",
  ".go": "go",
  ".hcl": "hcl",
  ".hh": "cpp",
  ".hpp": "cpp",
  ".hxx": "cpp",
  ".java": "java",
  ".js": "javascript",
  ".jsx": "javascript",
  ".kt": "kotlin",
  ".kts": "kotlin",
  ".lua": "lua",
  ".mjs": "javascript",
  ".mts": "typescript",
  ".php": "php",
  ".plt": "prolog",
  ".ps1": "powershell",
  ".psm1": "powershell",
  ".py": "python",
  ".pyi": "python",
  ".rb": "ruby",
  ".rs": "rust",
  ".sc": "scala",
  ".scala": "scala",
  ".swift": "swift",
  ".ts": "typescript",
  ".tsx": "typescript",
  ".tf": "terraform",
  ".zig": "zig",
  ".m": "objc",
  ".mm": "objcpp",
};

const EXTENSIONS: Readonly<Record<string, ExtensionSignal>> = {
  ...Object.fromEntries(
    Object.entries(LANGUAGE_EXTENSIONS).map(([extension, language]) => [
      extension,
      { kind: "language", language },
    ]),
  ),
  ".h": {
    kind: "ambiguous",
    language: "c-or-cpp",
    candidates: ["c", "cpp", "objc", "objcpp"],
  },
  ".html": {
    kind: "file-level",
    language: "html",
    reason: "HTML is classified as a file-level document.",
  },
  ".json": {
    kind: "file-level",
    language: "json",
    reason: "JSON is classified as a file-level document.",
  },
  ".pl": {
    kind: "ambiguous",
    language: "perl-or-prolog",
    candidates: ["perl", "prolog"],
  },
  ".sh": {
    kind: "file-level",
    language: "shell",
    reason: "A .sh extension does not identify a shell dialect.",
  },
  ".sql": {
    kind: "file-level",
    language: "sql",
    reason: "SQL is classified as a file-level document.",
  },
  ".yaml": {
    kind: "file-level",
    language: "yaml",
    reason: "YAML is classified as a file-level document.",
  },
  ".yml": {
    kind: "file-level",
    language: "yaml",
    reason: "YAML is classified as a file-level document.",
  },
  ".css": {
    kind: "file-level",
    language: "css",
    reason: "CSS is classified as a file-level document.",
  },
};

/** Languages whose declarations the host analyzes with a qualified parser. */
const QUALIFIED_SOURCE_LANGUAGES = new Set([
  "typescript",
  "javascript",
  "python",
  "go",
  "rust",
]);

/**
 * Extension-only language label for a path, or "unknown". This is the single
 * extension table; callers that need content-aware classification (shebangs,
 * explicit hints, ambiguity) must use classifySource instead.
 */
export function extensionLanguage(filePath: string): string {
  return EXTENSIONS[extensionOf(filePath)]?.language ?? "unknown";
}

/** True for TypeScript/JavaScript paths handled by the ts-morph analyzer. */
export function isTsJsSourcePath(filePath: string): boolean {
  const language = extensionLanguage(filePath);
  return language === "typescript" || language === "javascript";
}

/** True for paths whose language has qualified declaration analysis. */
export function isQualifiedSourcePath(filePath: string): boolean {
  const signal = EXTENSIONS[extensionOf(filePath)];
  return (
    signal?.kind === "language" &&
    QUALIFIED_SOURCE_LANGUAGES.has(signal.language)
  );
}

/**
 * True when some source extractor can find declarations in the path: a
 * language or ambiguous-language extension. File-level documents (JSON, YAML,
 * shell, ...) and extensionless or unclassified paths have nothing narrower
 * than the whole file to link.
 */
export function hasDeclarationExtractor(filePath: string): boolean {
  const kind = EXTENSIONS[extensionOf(filePath)]?.kind;
  return kind === "language" || kind === "ambiguous";
}

/** Every classified extension, for parity checks against provider catalogs. */
export function classifiedExtensions(): readonly string[] {
  return Object.keys(EXTENSIONS).sort();
}

const FILE_LEVEL_LANGUAGES = new Set([
  "css",
  "html",
  "json",
  "perl",
  "shell",
  "sql",
  "yaml",
]);

const SHELL_INTERPRETERS = new Set([
  "ash",
  "busybox",
  "csh",
  "dash",
  "fish",
  "ksh",
  "mksh",
  "pwsh",
  "sh",
  "tcsh",
  "yash",
  "zsh",
]);

function basename(value: string): string {
  return value.split(/[\\/]/).at(-1) as string;
}

function extensionOf(filePath: string): string {
  const name = basename(filePath);
  const dot = name.lastIndexOf(".");
  return dot <= 0 ? "" : name.slice(dot).toLowerCase();
}

/** The catalog name for a trimmed, non-empty language hint. */
function canonicalLanguage(value: string): string {
  const language = value.toLowerCase();
  // Names that are already canonical pass through unchanged.
  if (["py", "python2", "python3"].includes(language)) return "python";
  if (language === "bash5") return "bash";
  if (language === "rb" || /^ruby\d+(?:\.\d+)*$/.test(language)) return "ruby";
  if (["js", "node", "nodejs"].includes(language)) return "javascript";
  if (language === "ts") return "typescript";
  if (["c++", "cxx"].includes(language)) return "cpp";
  if (["c#", "c-sharp", "cs"].includes(language)) return "csharp";
  if (language === "pl") return "perl";
  if (language === "swipl") return "prolog";
  if (language === "tf") return "terraform";
  return language;
}

function tokenizeWords(value: string): string[] | undefined {
  const words: string[] = [];
  let current = "";
  let quote: "'" | '"' | undefined;
  let escaped = false;
  let started = false;
  for (const character of value) {
    if (escaped) {
      current += character;
      escaped = false;
      started = true;
      continue;
    }
    // The escaped character, or the opening quote, starts the word.
    if (character === "\\" && quote !== "'") {
      escaped = true;
      continue;
    }
    if (quote !== undefined) {
      if (character === quote) quote = undefined;
      else current += character;
      continue;
    }
    if (character === "'" || character === '"') {
      quote = character;
      started = true;
      continue;
    }
    if (/\s/.test(character)) {
      if (started) {
        words.push(current);
        current = "";
        started = false;
      }
      continue;
    }
    current += character;
    started = true;
    if (current.length > MAX_TOKEN_LENGTH) return undefined;
  }
  if (escaped || quote !== undefined) return undefined;
  if (started) words.push(current);
  return words.length > MAX_SHEBANG_TOKENS ? undefined : words;
}

function envCommand(arguments_: readonly string[]): string | undefined {
  for (let index = 0; index < arguments_.length; index += 1) {
    const argument = arguments_[index] as string;
    if (argument === "--") return arguments_[index + 1];
    if (argument === "-S" || argument === "--split-string") {
      const commandText = arguments_.slice(index + 1).join(" ");
      return commandInSplitString(commandText);
    }
    if (argument.startsWith("--split-string=")) {
      return commandInSplitString(argument.slice("--split-string=".length));
    }
    if (
      argument === "-u" ||
      argument === "--unset" ||
      argument === "-C" ||
      argument === "--chdir" ||
      argument === "-a" ||
      argument === "--argv0"
    ) {
      index += 1;
      continue;
    }
    if (
      argument === "-i" ||
      argument === "--ignore-environment" ||
      argument.startsWith("--unset=") ||
      argument.startsWith("--chdir=") ||
      argument.startsWith("--argv0=") ||
      /^[A-Za-z_][A-Za-z0-9_]*=/.test(argument)
    ) {
      continue;
    }
    if (argument.startsWith("-")) return undefined;
    return argument;
  }
  return undefined;
}

function commandInSplitString(value: string): string | undefined {
  const words = tokenizeWords(value);
  if (!words) return undefined;
  let index = 0;
  while (index < words.length) {
    const argument = words[index] as string;
    if (argument === "--") return words[index + 1];
    if (argument === "-i" || argument === "--ignore-environment") {
      index += 1;
      continue;
    }
    if (argument === "-u" || argument === "--unset") {
      const name = words[index + 1];
      // A missing name ends the loop below without a command.
      if (name === "") return undefined;
      index += 2;
      continue;
    }
    if (argument.startsWith("--unset=")) {
      if (argument.length === "--unset=".length) return undefined;
      index += 1;
      continue;
    }
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(argument)) {
      index += 1;
      continue;
    }
    if (argument.startsWith("-")) return undefined;
    return argument;
  }
  return undefined;
}

function interpreterFor(command: string): ShebangInterpreter {
  const name = basename(command).toLowerCase();
  const withoutExe = name.endsWith(".exe") ? name.slice(0, -4) : name;
  if (/^(?:python|python\d+(?:\.\d+)*)$/.test(withoutExe)) {
    return { name: withoutExe, language: "python" };
  }
  if (/^ruby(?:\d+(?:\.\d+)*)?$/.test(withoutExe)) {
    return { name: withoutExe, language: "ruby" };
  }
  if (["node", "nodejs"].includes(withoutExe)) {
    return { name: withoutExe, language: "javascript" };
  }
  if (withoutExe === "bash" || /^bash\d+$/.test(withoutExe)) {
    return { name: withoutExe, language: "bash" };
  }
  if (SHELL_INTERPRETERS.has(withoutExe)) {
    return { name: withoutExe, family: "shell" };
  }
  if (/^(?:perl|perl\d+(?:\.\d+)*)$/.test(withoutExe)) {
    return { name: withoutExe, language: "perl" };
  }
  if (["prolog", "swipl", "gprolog"].includes(withoutExe)) {
    return { name: withoutExe, language: "prolog" };
  }
  return { name: withoutExe || "unknown" };
}

function shebangFor(content: string): ShebangInterpreter | undefined {
  const bomOffset = content.charCodeAt(0) === 0xfeff ? 1 : 0;
  const prefix = content.slice(bomOffset, bomOffset + MAX_SHEBANG_LENGTH + 2);
  if (!prefix.startsWith("#!")) return undefined;
  const line = prefix.split(/[\r\n]/, 1)[0] as string;
  if (line === prefix && content.length > bomOffset + MAX_SHEBANG_LENGTH + 2) {
    return { name: "overlong-shebang" };
  }
  // The tokenizer skips the blanks around words.
  const [first, ...rest] = tokenizeWords(line.slice(2)) ?? [];
  if (first === undefined) {
    return { name: "malformed-shebang" };
  }
  const executable = basename(first).toLowerCase();
  if (executable === "env") {
    const command = envCommand(rest);
    return command === undefined
      ? { name: "malformed-env-shebang" }
      : interpreterFor(command);
  }
  return interpreterFor(first);
}

// Lines only Prolog source starts with: a directive, a clause or DCG rule
// whose head is an atom or compound term, or a one-line fact.
const PROLOG_LINE =
  /^(?::-\s|[a-z][A-Za-z0-9_]*(?:\([^\n]*\))?\s*(?::-|-->)(?:\s|$)|[a-z][A-Za-z0-9_]*\([^\n;]*\)\.[ \t]*(?:%[^\n]*)?$)/m;
// Lines only Perl source starts with.
const PERL_LINE =
  /^(?:\s*use\s+(?:strict|warnings|utf8|[A-Z][\w:]*)\b[^\n]*;|\s*package\s+[A-Za-z_][\w:]*\s*;|\s*sub\s+[A-Za-z_]\w*\s*\{|\s*my\s+[$@%]|=(?:pod|head1)\b|__(?:END|DATA)__$)/m;

/**
 * Resolves a `.pl` file without a shebang to Prolog or Perl when only one of
 * them matches its leading content. Both or neither leaves it ambiguous.
 */
function perlOrPrologByContent(content: string): string | undefined {
  const prefix = content.slice(0, MAX_CONTENT_SNIFF_LENGTH);
  const prolog = PROLOG_LINE.test(prefix);
  const perl = PERL_LINE.test(prefix);
  if (prolog === perl) return undefined;
  return prolog ? "prolog" : "perl";
}

// C++-only constructs; `extern "C"` guards and C23 attributes are not among them.
const CPP_ONLY =
  /^[^\S\r\n]*(?:class|namespace|template\s*<|using\s+namespace)\b|^[^\S\r\n]*(?:public|private|protected)\s*:|\b(?:virtual|constexpr|nullptr|static_cast|dynamic_cast|reinterpret_cast|noexcept)\b|\boperator\s*[^\w\s]|\bstd::|\b[A-Za-z_]\w*::[A-Za-z_~]/m;

// A class or protocol of Objective-C, not the `@class` or `@protocol` that only
// names one, in a header that C does not read as well (`__OBJC__`).
const OBJC_ONLY =
  /^[^\S\r\n]*@(?:interface|implementation|protocol(?![^\n<]*[;,]))\b/m;

// Text that is no code: a comment, also one the sniffed prefix cuts off, a
// number, whose digit separators open no character, a raw string, a string and
// a character. A quote that nothing closes holds the rest of its line, so the
// text after it is read once.
const LITERALS = String.raw`\/\/(?:\\\r?\n|[^\n])*|\/\*(?:[^*]|\*(?!\/))*(?:\*\/)?|\b\d(?:'?\w)*|\b(?:u8|[uUL])?R"([^\s()\\]{0,16})\((?:(?!\)\1")[\s\S])*(?:\)\1")?|"(?:\\[\s\S]|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?`;
const LITERAL = new RegExp(LITERALS, "g");

// The same, and a directive with the lines it goes on to.
const NOT_CODE = new RegExp(
  `${LITERALS}|${String.raw`^[^\S\n]*#(?:\\\r?\n|"(?:\\.|[^"\\\n])*"?|\/\*(?:[^*]|\*(?!\/))*(?:\*\/)?|[^\n])*`}`,
  "gm",
);

// A `[[...]]` attribute, which C23 has as well as C++.
const ATTRIBUTE = /\[\[[^[\]]*\]\]/g;

/**
 * Resolves a `.h` header without a shebang: C++ when its code uses a
 * construct only C++ has, Objective-C when it declares a class or protocol,
 * Objective-C++ when it does both, otherwise C (a C header also parses as C++, but the reverse does not hold,
 * so C is the reading that stays exact).
 */
function headerByContent(content: string): string {
  const prefix = content.slice(0, MAX_CONTENT_SNIFF_LENGTH);
  const code = prefix
    .replace(LITERAL, (text) => (/^[uUL8]*R?"/.test(text) ? '""' : " "))
    .replace(ATTRIBUTE, " ");
  const objc =
    OBJC_ONLY.test(prefix.replace(NOT_CODE, " ")) && !/\b__OBJC__\b/.test(code);
  if (CPP_ONLY.test(code)) return objc ? "objcpp" : "cpp";
  return objc ? "objc" : "c";
}

function classificationForLanguage(
  language: string,
  source: "extension" | "shebang" | "explicit" | "content",
): SourceClassification {
  if (FILE_LEVEL_LANGUAGES.has(language)) {
    return {
      kind: "file-level",
      language,
      source,
      reason: `${language} is retained as a file-level classification; no syntax extractor is selected.`,
    };
  }
  return { kind: "language", language, source };
}

function isExtensionCompatibleWith(
  extension: ExtensionSignal,
  language: string,
): boolean {
  if (extension.kind === "ambiguous")
    return extension.candidates.includes(language);
  // Only the file-level .sh extension names the shell family.
  if (extension.language === "shell") {
    return language === "bash" || language === "shell";
  }
  return extension.language === language;
}

function conflict(
  reason: string,
  details: Pick<
    Extract<SourceClassification, { kind: "conflict" }>,
    "extensionLanguage" | "shebangLanguage" | "explicitLanguage"
  >,
): SourceClassification {
  return { kind: "conflict", language: "unknown", reason, ...details };
}

/** Classifies a path and bounded snapshot prefix without executing the source or its interpreter. */
export function classifySource(
  filePath: string,
  content: string,
  explicitLanguageHint?: string,
): SourceClassification {
  const extension = EXTENSIONS[extensionOf(filePath)];
  const explicitRaw = explicitLanguageHint?.trim();
  const explicit = explicitRaw ? canonicalLanguage(explicitRaw) : undefined;
  const shebang = shebangFor(content);
  const shebangLanguage = shebang?.language;

  if (explicit !== undefined) {
    if (
      extension !== undefined &&
      !isExtensionCompatibleWith(extension, explicit)
    ) {
      return conflict(
        `The explicit language '${explicit}' conflicts with the file extension classification.`,
        {
          extensionLanguage: extension.language,
          explicitLanguage: explicit,
          ...(shebangLanguage === undefined ? {} : { shebangLanguage }),
        },
      );
    }
    if (shebang !== undefined) {
      const shebangMatches =
        shebang.language === explicit ||
        (shebang.family === "shell" && explicit === "shell");
      if (!shebangMatches) {
        return conflict(
          `The explicit language '${explicit}' conflicts with the snapshot shebang.`,
          {
            ...(extension === undefined
              ? {}
              : { extensionLanguage: extension.language }),
            ...(shebangLanguage === undefined ? {} : { shebangLanguage }),
            explicitLanguage: explicit,
          },
        );
      }
    }
    return classificationForLanguage(explicit, "explicit");
  }

  if (extension?.kind === "ambiguous") {
    const contentLanguage =
      shebang !== undefined
        ? undefined
        : // The two ambiguous extensions: .pl and .h.
          extension.language === "perl-or-prolog"
          ? perlOrPrologByContent(content)
          : headerByContent(content);
    if (contentLanguage !== undefined)
      return classificationForLanguage(contentLanguage, "content");
    if (shebang === undefined) {
      return {
        kind: "ambiguous",
        language: extension.language,
        candidates: extension.candidates,
        // A .h header always resolves by content, so only .pl stays open.
        reason: "The '.pl' extension does not select one language.",
      };
    }
    const resolvedLanguage = shebang.language as string;
    if (extension.candidates.includes(resolvedLanguage)) {
      return classificationForLanguage(resolvedLanguage, "shebang");
    }
    return conflict(
      "The file extension is ambiguous and the shebang does not resolve it to a supported candidate.",
      {
        extensionLanguage: extension.language,
        ...(shebangLanguage === undefined ? {} : { shebangLanguage }),
      },
    );
  }

  const hasExtension = extensionOf(filePath) !== "";
  if (extension !== undefined) {
    if (shebang !== undefined) {
      if (shebang.family === "shell") {
        if (extension.language === "shell") {
          return {
            kind: "file-level",
            language: "shell",
            source: "shebang",
            reason: `The ${shebang.name} shell dialect is retained as file-level source.`,
          };
        }
        return conflict(
          `The ${shebang.name} shell shebang conflicts with the file extension language.`,
          {
            extensionLanguage: extension.language,
            shebangLanguage: "shell",
          },
        );
      }
      if (shebang.language !== undefined) {
        if (!isExtensionCompatibleWith(extension, shebang.language)) {
          return conflict(
            `The ${shebang.language} shebang conflicts with the file extension language.`,
            {
              extensionLanguage: extension.language,
              shebangLanguage: shebang.language,
            },
          );
        }
        return classificationForLanguage(shebang.language, "shebang");
      }
      return conflict(
        `The shebang interpreter '${shebang.name}' is not qualified for the file extension language.`,
        {
          extensionLanguage: extension.language,
          shebangLanguage: shebang.name,
        },
      );
    }
    if (extension.kind === "file-level") {
      return {
        kind: "file-level",
        language: extension.language,
        source: "extension",
        reason: extension.reason,
      };
    }
    return classificationForLanguage(extension.language, "extension");
  }

  if (hasExtension) {
    return {
      kind: "unknown",
      language: "unknown",
      reason:
        "The file extension is not present in the source language catalog.",
    };
  }

  if (shebang === undefined) {
    return {
      kind: "unknown",
      language: "unknown",
      reason: "No recognized source extension or shebang is present.",
    };
  }
  if (shebang.language !== undefined) {
    return classificationForLanguage(shebang.language, "shebang");
  }
  if (shebang.family === "shell") {
    return {
      kind: "file-level",
      language: "shell",
      source: "shebang",
      reason: `The ${shebang.name} shell dialect is retained as file-level source.`,
    };
  }
  return {
    kind: "unknown",
    language: "unknown",
    reason: `The '${shebang.name}' interpreter is not in the executable source catalog.`,
  };
}
