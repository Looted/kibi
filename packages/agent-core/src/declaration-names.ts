/**
 * The names a change renamed anywhere, found without a language server: every
 * declaration a file introduces (functions, constants, classes, methods and
 * function-valued properties, exported or not, nested or not) is read with
 * a few line-start patterns, and an old name is paired with a new one only
 * when the declaration text is the same with the one written as the other.
 * A call or a property access (`repo.countX(`) is then renamed by writing
 * the whole word, so the text of a declaration that calls a renamed helper in
 * another file can still be compared.
 */

export interface NameRename {
  from: string;
  to: string;
}

const NAME = "[A-Za-z_$][\\w$]*";
const NAME_CHAR = "\\p{L}\\p{N}_$";
const PLACEHOLDER = "\u0001";
/** Shortest name taken for a declaration; shorter ones are too common. */
const MIN_NAME = 3;
const KEYWORDS = new Set([
  "if",
  "for",
  "while",
  "switch",
  "catch",
  "function",
  "return",
  "with",
  "else",
  "do",
  "try",
  "new",
  "typeof",
  "await",
  "constructor",
]);

const PATTERNS: RegExp[] = [
  new RegExp(
    `^[ \\t]*(?:export\\s+)?(?:default\\s+)?(?:async\\s+)?function\\*?\\s+(${NAME})`,
    "gm",
  ),
  new RegExp(`^[ \\t]*(?:export\\s+)?(?:const|let|var)\\s+(${NAME})`, "gm"),
  new RegExp(
    `^[ \\t]*(?:export\\s+)?(?:default\\s+)?(?:abstract\\s+)?class\\s+(${NAME})`,
    "gm",
  ),
  new RegExp(
    `^[ \\t]*(?:(?:public|private|protected|static|readonly|override|async|get|set)\\s+)*\\*?(${NAME})\\s*(?:<[^>\\n]*>)?\\([^)\\n]*\\)\\s*(?::\\s*[^{;=\\n]+)?\\{`,
    "gm",
  ),
  new RegExp(
    `^[ \\t]*(${NAME})\\s*:\\s*(?:async\\s*)?(?:function\\b|\\([^)\\n]*\\)\\s*=>|${NAME}\\s*=>)`,
    "gm",
  ),
];

const OPENERS = "([{";
const CLOSERS = ")]}";
const CONTINUES = "=>(,+&|?:.";

/** The text of the declaration that starts at `start`, to its closing brace or end of statement. */
function blockFrom(text: string, start: number): string {
  let depth = 0;
  let braces = false;
  let quote: string | null = null;
  for (let index = start; index < text.length; index++) {
    const char = text[index] as string;
    if (quote !== null) {
      if (char === "\\") index++;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'" || char === "`") quote = char;
    else if (OPENERS.includes(char)) {
      depth++;
      if (char === "{") braces = true;
    } else if (CLOSERS.includes(char)) {
      depth--;
      if (depth <= 0 && char === "}" && braces)
        return text.slice(start, index + 1);
    } else if (depth === 0 && (char === ";" || char === "\n")) {
      const before = text.slice(start, index).trimEnd();
      const next = text.slice(index + 1).trimStart()[0] ?? "";
      if (
        char === ";" ||
        before === "" ||
        (!CONTINUES.includes(before[before.length - 1] as string) &&
          !".?:".includes(next || "x"))
      )
        return text.slice(start, index);
    }
  }
  return text.slice(start);
}

/** A declaration read from a text; `real` is a function, constant or class declaration, not a method or function-valued property. */
interface Declared {
  name: string;
  block: string;
  real: boolean;
}

/** Patterns 0 to 2 (function, constant, class) are real declarations; methods and function-valued properties are not. */
const REAL_PATTERNS = 3;

function declarations(text: string): Declared[] {
  const found: Declared[] = [];
  PATTERNS.forEach((pattern, index) => {
    for (const match of text.matchAll(pattern)) {
      const name = match[1] as string;
      if (name.length < MIN_NAME || KEYWORDS.has(name)) continue;
      const start = (match.index as number) + match[0].search(/\S/);
      found.push({
        name,
        block: blockFrom(text, start),
        real: index < REAL_PATTERNS,
      });
    }
  });
  return found;
}

/** Every declaration of a text by name; a name declared twice has two blocks. */
export function declaredBlocks(text: string): Map<string, string[]> {
  const found = new Map<string, string[]>();
  for (const { name, block } of declarations(text))
    found.set(name, [...(found.get(name) ?? []), block]);
  return found;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** `text` with the whole identifier `from` written as `to`. */
export function renameWord(text: string, from: string, to: string): string {
  return text.replace(
    new RegExp(
      `(?<![${NAME_CHAR}])${escapeRegExp(from)}(?![${NAME_CHAR}])`,
      "gu",
    ),
    () => to,
  );
}

/**
 * `text` with every whole identifier a rename names written as its new name,
 * all at once, so a swap or a chain of renames is not applied twice.
 */
export function renameWords(
  text: string,
  renames: readonly NameRename[],
): string {
  if (renames.length === 0) return text;
  const to = new Map(renames.map((rename) => [rename.from, rename.to]));
  const names = [...to.keys()]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join("|");
  return text.replace(
    new RegExp(`(?<![${NAME_CHAR}])(?:${names})(?![${NAME_CHAR}])`, "gu"),
    (name) => to.get(name) ?? name,
  );
}

/**
 * The blocks of each name across the texts. A name with a real declaration
 * (function, constant or class) keeps only those: a dependency-injection
 * property or a test stub that carries the same name is not another
 * declaration of it.
 */
function gather(texts: readonly string[]): Map<string, string[]> {
  const all = new Map<string, { real: string[]; other: string[] }>();
  for (const text of texts)
    for (const { name, block, real } of declarations(text)) {
      const kinds = all.get(name) ?? { real: [], other: [] };
      (real ? kinds.real : kinds.other).push(block);
      all.set(name, kinds);
    }
  const blocks = new Map<string, string[]>();
  for (const [name, kinds] of all)
    blocks.set(name, kinds.real.length > 0 ? kinds.real : kinds.other);
  return blocks;
}

/**
 * The one-to-one renames between the declarations of the old texts and the
 * new ones: an old name the new texts no longer declare and a new name the
 * old ones did not declare whose blocks are equal once each rename found so
 * far is written into the old block and the two names are made the same.
 * A name declared several times (stubs, wrappers) pairs when its blocks equal
 * the new name's as a multiset. Rounds repeat until one finds nothing new; a name that two names fit is
 * left out.
 */
export function detectNameRenames(
  before: readonly string[],
  after: readonly string[],
): NameRename[] {
  const old = gather(before);
  const fresh = gather(after);
  const declaredBefore = new Set<string>();
  for (const text of before)
    for (const name of declaredBlocks(text).keys()) declaredBefore.add(name);
  const declaredAfter = new Set<string>();
  for (const text of after)
    for (const name of declaredBlocks(text).keys()) declaredAfter.add(name);
  let pending = [...old.keys()].filter((name) => !declaredAfter.has(name));
  const candidates = [...fresh.keys()].filter(
    (name) => !declaredBefore.has(name),
  );
  const renames: NameRename[] = [];
  const claimed = new Set<string>();
  for (let progress = true; progress && pending.length > 0; ) {
    progress = false;
    const matches = new Map<string, string[]>();
    for (const name of pending) {
      const expected = (old.get(name) as string[]).map((block) =>
        renameWord(renameWords(block, renames), name, PLACEHOLDER),
      );
      const key = [...expected].sort().join("\u0002");
      matches.set(
        name,
        candidates.filter(
          (candidate) =>
            !claimed.has(candidate) &&
            expected.every((block) => block.includes(PLACEHOLDER)) &&
            (fresh.get(candidate) as string[]).length === expected.length &&
            (fresh.get(candidate) as string[])
              .map((block) => renameWord(block, candidate, PLACEHOLDER))
              .sort()
              .join("\u0002") === key,
        ),
      );
    }
    const wanted = new Map<string, number>();
    for (const found of matches.values())
      for (const candidate of found)
        wanted.set(candidate, (wanted.get(candidate) ?? 0) + 1);
    const unresolved: string[] = [];
    for (const name of pending) {
      const found = matches.get(name) as string[];
      const only = found[0];
      if (found.length === 1 && only !== undefined && wanted.get(only) === 1) {
        renames.push({ from: name, to: only });
        claimed.add(only);
        progress = true;
      } else unresolved.push(name);
    }
    pending = unresolved;
  }
  return renames;
}
