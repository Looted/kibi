/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

/**
 * Did an edited test keep its checks? A heuristic comparison of a test file's
 * source at two revisions, used to tell an old test failing on new code
 * because the checks were lost (assertions or cases removed, bounds widened,
 * checks weakened or skipped) from one failing because they were rewritten.
 *
 * It reads source text, not behaviour: a check moved into a helper or a loop
 * reads as lost. Language coverage is a small table: JavaScript and
 * TypeScript (bun, vitest, jest, node:test), Python (pytest, unittest) and a
 * generic fallback that counts assert-like lines for any other language.
 */

export type CheckLanguage = "javascript" | "python" | "generic";

/** What the comparison of one test's source files at two revisions found. */
export type ChecksComparison = Readonly<{
  languages: readonly CheckLanguage[];
  baseChecks: number;
  headChecks: number;
  baseCases: number;
  headCases: number;
  /** Whether head has strictly fewer or looser checks than base. */
  weakened: boolean;
  /** One line per sign of lost or loosened checks. */
  evidence: readonly string[];
  /**
   * Named cases at base with no case of that name at head. Information, not
   * evidence: a renamed case reads the same way.
   */
  removedCases: readonly string[];
}>;

export type SourcePair = Readonly<{ path: string; base: string; head: string }>;

type Block = Readonly<{ title: string; start: number; end: number }>;

type Rules = Readonly<{
  language: CheckLanguage;
  /** Replace comments and string contents with spaces, keeping the length. */
  mask(text: string): string;
  assertion: RegExp;
  testCase: RegExp;
  skip: RegExp;
  weak: RegExp;
  blocks(masked: string, original: string): Block[];
}>;

/** How a masker treats one kind of source. */
type MaskStyle = Readonly<{
  line: readonly string[];
  block: boolean;
  quotes: string;
  /** `/…/` can start a regular expression literal. */
  regex: boolean;
  /** `"""…"""` and `'''…'''` strings. */
  triple: boolean;
}>;

const REGEX_PREFIX = /[(,=:[!&|?{};+\-*%<>~^]|\breturn|\btypeof/;

function blank(text: string): string {
  return text.replace(/[^\n]/g, " ");
}

/** Keep code, blank comments and the insides of string literals. */
function maskSource(text: string, style: MaskStyle): string {
  let out = "";
  let i = 0;
  const n = text.length;
  while (i < n) {
    const rest = text.slice(i, i + 3);
    const line = style.line.find((marker) => text.startsWith(marker, i));
    if (line !== undefined) {
      const end = text.indexOf("\n", i);
      const stop = end === -1 ? n : end;
      out += blank(text.slice(i, stop));
      i = stop;
      continue;
    }
    if (style.block && text.startsWith("/*", i)) {
      const end = text.indexOf("*/", i + 2);
      const stop = end === -1 ? n : end + 2;
      out += blank(text.slice(i, stop));
      i = stop;
      continue;
    }
    const ch = text[i] as string;
    if (style.triple && (rest === '"""' || rest === "'''")) {
      const end = text.indexOf(rest, i + 3);
      const stop = end === -1 ? n : end + 3;
      out += rest + blank(text.slice(i + 3, Math.max(i + 3, stop - 3)));
      out += end === -1 ? "" : rest;
      i = stop;
      continue;
    }
    if (style.quotes.includes(ch)) {
      let j = i + 1;
      while (j < n && text[j] !== ch && (ch === "`" || text[j] !== "\n")) {
        j += text[j] === "\\" ? 2 : 1;
      }
      const stop = Math.min(j, n);
      const closed = text[stop] === ch;
      out += ch + blank(text.slice(i + 1, stop)) + (closed ? ch : "");
      // A string cut short by a newline or the end leaves them in place.
      i = closed ? stop + 1 : stop;
      continue;
    }
    if (style.regex && ch === "/") {
      const before = out.trimEnd().slice(-12);
      if (before === "" || REGEX_PREFIX.test(before.slice(-7))) {
        let j = i + 1;
        let inClass = false;
        while (j < n && text[j] !== "\n") {
          const c = text[j] as string;
          if (c === "\\") j += 1;
          else if (c === "[") inClass = true;
          else if (c === "]") inClass = false;
          else if (c === "/" && !inClass) break;
          j += 1;
        }
        if (text[j] === "/") {
          out += `/${blank(text.slice(i + 1, j))}/`;
          i = j + 1;
          continue;
        }
      }
    }
    out += ch;
    i += 1;
  }
  return out;
}

/** The index just past the parenthesis that closes the one at `open`. */
function closeParen(masked: string, open: number): number {
  let depth = 0;
  for (let i = open; i < masked.length; i += 1) {
    const ch = masked[i];
    if (ch === "(") depth += 1;
    else if (ch === ")") {
      depth -= 1;
      if (depth === 0) return i + 1;
    }
  }
  return masked.length;
}

const JS_CASE_CALL =
  /(?<![.\w$])(?:it|test)(?:\s*\.\s*(?:only|skip|todo|concurrent|failing|sequential))?\s*\(\s*(['"`])/g;

function javascriptBlocks(masked: string, original: string): Block[] {
  const blocks: Block[] = [];
  for (const match of masked.matchAll(JS_CASE_CALL)) {
    const quote = match[1] as string;
    const titleStart = match.index + match[0].length;
    const titleEnd = masked.indexOf(quote, titleStart);
    if (titleEnd === -1) continue;
    const open = masked.indexOf("(", match.index);
    blocks.push({
      title: original.slice(titleStart, titleEnd),
      start: open,
      end: closeParen(masked, open),
    });
  }
  return blocks;
}

function pythonBlocks(masked: string): Block[] {
  const lines = masked.split("\n");
  const offsets: number[] = [];
  let at = 0;
  for (const line of lines) {
    offsets.push(at);
    at += line.length + 1;
  }
  const blocks: Block[] = [];
  for (const [index, line] of lines.entries()) {
    const head = /^(\s*)(?:async\s+)?def\s+(test\w*)/.exec(line);
    if (head === null) continue;
    const indent = (head[1] as string).length;
    let last = index;
    for (let next = index + 1; next < lines.length; next += 1) {
      const text = lines[next] as string;
      if (text.trim() === "") continue;
      if (text.length - text.trimStart().length <= indent) break;
      last = next;
    }
    blocks.push({
      title: head[2] as string,
      start: offsets[index] as number,
      end: (offsets[last] as number) + (lines[last] as string).length,
    });
  }
  return blocks;
}

const JS_STYLE: MaskStyle = {
  line: ["//"],
  block: true,
  quotes: "\"'`",
  regex: true,
  triple: false,
};
const PY_STYLE: MaskStyle = {
  line: ["#"],
  block: false,
  quotes: "\"'",
  regex: false,
  triple: true,
};
const GENERIC_STYLE: MaskStyle = {
  line: ["//"],
  block: true,
  quotes: "",
  regex: false,
  triple: false,
};

const RULES: Readonly<Record<CheckLanguage, Rules>> = {
  javascript: {
    language: "javascript",
    mask: (text) => maskSource(text, JS_STYLE),
    assertion:
      /(?<![.\w$])(?:expect(?:\s*\.\s*soft)?|expectTypeOf|assert(?:\s*\.\s*\w+)*|(?:expect|assert)[A-Z]\w*)\s*\(/g,
    testCase:
      /(?<![.\w$])(?:it|test)(?:\s*\.\s*(?:only|skip|todo|concurrent|failing|sequential|each))?\s*\(/g,
    skip: /(?<![.\w$])(?:(?:it|test|describe|suite)\s*\.\s*(?:skip|skipIf|todo|only)\b|x(?:it|test|describe)\b|(?:fit|fdescribe|pending)\s*\()/g,
    weak: /\.\s*(?:toBeDefined|toBeTruthy|toBeFalsy)\s*\(|\.\s*not\s*\.\s*(?:toBeNull|toBeUndefined|toBe\s*\(\s*(?:null|undefined))\b/g,
    blocks: javascriptBlocks,
  },
  python: {
    language: "python",
    mask: (text) => maskSource(text, PY_STYLE),
    assertion:
      /^[ \t]*assert\b|\bself\s*\.\s*assert\w*\s*\(|\bpytest\s*\.\s*(?:raises|warns)\s*\(|(?<![.\w])assert_\w+\s*\(/gm,
    testCase: /^[ \t]*(?:async\s+)?def\s+test\w*/gm,
    skip: /@\s*(?:pytest\s*\.\s*mark\s*\.\s*(?:skip\w*|xfail)|unittest\s*\.\s*skip\w*|skip\w*)\b|\bpytest\s*\.\s*(?:skip|importorskip|xfail)\s*\(/g,
    weak: /\bis\s+not\s+None\b|\bassertIsNotNone\b|\bassertTrue\b|^[ \t]*assert\s+[\w.]+[ \t]*$/gm,
    blocks: (masked) => pythonBlocks(masked),
  },
  generic: {
    language: "generic",
    mask: (text) => maskSource(text, GENERIC_STYLE),
    assertion:
      /\b(?:assert|expect|ensure|verify|check)\w*(?:\s*\.\s*\w+)*\s*[!(]|\bt\s*\.\s*(?:Error|Fatal)f?\s*\(|^[ \t]*(?:grep\s+-\w*q|test\s|\[\[?\s)/gm,
    testCase:
      /\bfunc\s+Test\w+|\bfn\s+test_\w+|#\[test\]|@Test\b|\bdef\s+test\w*|(?<![.\w])(?:it|test)\s*\(/g,
    skip: /\bt\s*\.\s*Skip\w*\s*\(|#\[ignore\]|@(?:Ignore|Disabled)\b|\.skip\b|\bxfail\b/g,
    weak: /(?!)/g,
    blocks: () => [],
  },
};

const JS_EXTENSIONS = /\.(?:[cm]?[jt]sx?)$/i;
const PY_EXTENSIONS = /\.pyi?$/i;

function rulesFor(file: string): Rules {
  if (JS_EXTENSIONS.test(file)) return RULES.javascript;
  if (PY_EXTENSIONS.test(file)) return RULES.python;
  return RULES.generic;
}

function count(masked: string, pattern: RegExp): number {
  return [...masked.matchAll(pattern)].length;
}

/** Number bounds in assertion lines: `< n` is an upper bound, `> n` a lower. */
function bounds(
  masked: string,
  assertion: RegExp,
): { upper: number[]; lower: number[] } {
  const upper: number[] = [];
  const lower: number[] = [];
  const number = (text: string): number => Number(text.replaceAll("_", ""));
  for (const line of masked.split("\n")) {
    if (count(line, assertion) === 0) continue;
    for (const match of line.matchAll(
      /\.\s*toBeLessThan(?:OrEqual)?\s*\(\s*(-?\d[\d_]*(?:\.\d+)?)/g,
    ))
      upper.push(number(match[1] as string));
    for (const match of line.matchAll(
      /\.\s*toBeGreaterThan(?:OrEqual)?\s*\(\s*(-?\d[\d_]*(?:\.\d+)?)/g,
    ))
      lower.push(number(match[1] as string));
    for (const match of line.matchAll(
      /(?<![=<>-])(<|>)=?\s*(-?\d[\d_]*(?:\.\d+)?)\b/g,
    ))
      (match[1] === "<" ? upper : lower).push(number(match[2] as string));
  }
  return {
    upper: upper.sort((a, b) => a - b),
    lower: lower.sort((a, b) => a - b),
  };
}

type Summary = Readonly<{
  checks: number;
  cases: number;
  skips: number;
  weak: number;
  upper: number[];
  lower: number[];
  perCase: ReadonlyMap<string, number>;
}>;

function summarize(rules: Rules, text: string): Summary {
  const masked = rules.mask(text);
  const perCase = new Map<string, number>();
  for (const block of rules.blocks(masked, text)) {
    const inside = masked.slice(block.start, block.end);
    perCase.set(
      block.title,
      (perCase.get(block.title) ?? 0) + count(inside, rules.assertion),
    );
  }
  return {
    checks: count(masked, rules.assertion),
    cases: count(masked, rules.testCase),
    skips: count(masked, rules.skip),
    weak: count(masked, rules.weak),
    ...bounds(masked, rules.assertion),
    perCase,
  };
}

/** The positions at which `head` allows more than `base` (`widen`) or less. */
function loosenedBounds(
  base: readonly number[],
  head: readonly number[],
  looser: (before: number, now: number) => boolean,
): string[] {
  const found: string[] = [];
  if (base.length !== head.length) return found;
  for (const [index, before] of base.entries()) {
    const now = head[index] as number;
    if (looser(before, now)) found.push(`${before} -> ${now}`);
  }
  return found;
}

/**
 * Compare a test's source files at base and head. `weakened` holds when head
 * has strictly fewer assertions or cases, a named case that lost assertions,
 * more skip/only/todo markers, more trivially true assertions, or a widened
 * numeric bound; a rewrite that keeps the count and the strength is not.
 */
export function compareChecks(files: readonly SourcePair[]): ChecksComparison {
  const evidence: string[] = [];
  const removedCases: string[] = [];
  const languages = new Set<CheckLanguage>();
  let baseChecks = 0;
  let headChecks = 0;
  let baseCases = 0;
  let headCases = 0;
  let baseSkips = 0;
  let headSkips = 0;
  let baseWeak = 0;
  let headWeak = 0;
  for (const file of files) {
    const rules = rulesFor(file.path);
    languages.add(rules.language);
    const before = summarize(rules, file.base);
    const now = summarize(rules, file.head);
    baseChecks += before.checks;
    headChecks += now.checks;
    baseCases += before.cases;
    headCases += now.cases;
    baseSkips += before.skips;
    headSkips += now.skips;
    baseWeak += before.weak;
    headWeak += now.weak;
    for (const [title, checks] of before.perCase) {
      const after = now.perCase.get(title);
      if (after === undefined) removedCases.push(`${file.path}: ${title}`);
      else if (after < checks)
        evidence.push(
          `${file.path}: case "${title}" has ${after} assertion(s), was ${checks}`,
        );
    }
    for (const change of loosenedBounds(
      before.upper,
      now.upper,
      (was, is) => is > was,
    ))
      evidence.push(`${file.path}: upper bound widened ${change}`);
    for (const change of loosenedBounds(
      before.lower,
      now.lower,
      (was, is) => is < was,
    ))
      evidence.push(`${file.path}: lower bound lowered ${change}`);
  }
  const lead: string[] = [];
  if (headChecks < baseChecks)
    lead.push(`assertions ${baseChecks} -> ${headChecks}`);
  if (headCases < baseCases)
    lead.push(`test cases ${baseCases} -> ${headCases}`);
  if (headSkips > baseSkips)
    lead.push(`skip/only/todo markers ${baseSkips} -> ${headSkips}`);
  if (headWeak > baseWeak)
    lead.push(`trivially true assertions ${baseWeak} -> ${headWeak}`);
  const all = [...lead, ...evidence];
  return {
    languages: [...languages],
    baseChecks,
    headChecks,
    baseCases,
    headCases,
    weakened: all.length > 0,
    evidence: all,
    removedCases,
  };
}
