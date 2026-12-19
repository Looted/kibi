/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

/**
 * The claims ledger for pending changesets.
 *
 * A changeset says what a release does. Four kinds of sentence promise
 * something a reader will rely on, and each one needs a test that asserts it:
 *
 *   equivalence  "the same output as before", "unchanged"
 *   refusal      "refuses ... with CODE", "fails with CODE"
 *   universality "on every host", "all harnesses", "every operation"
 *   removal      "no longer needs/requires/asks X"
 *
 * The author links a sentence to its test with an inline comment after the
 * sentence: `<!-- test: path/to/file.test.ts::test name -->`. This module
 * extracts the claims, checks each link against the test file, and finds two
 * changesets that say opposite things about one subject. It is pure: it reads
 * through the `ClaimRepo` it is given, so the commit gate, `release:check`
 * and CI all run the same code.
 */

export type ClaimKind = "equivalence" | "refusal" | "universality" | "removal";

/** The two methods of the repository the ledger reads through. */
export type ClaimRepo = Readonly<{
  read: (relativePath: string) => string | undefined;
  list: (relativeDir: string) => readonly string[];
}>;

export type TestLink = Readonly<{ path: string; name: string }>;

export type Claim = Readonly<{
  file: string;
  kind: ClaimKind;
  sentence: string;
  /** Error codes such as `IMPACT_POLICY_MISSING` the sentence names. */
  codes: readonly string[];
  /** Backticked tokens the sentence names. */
  refs: readonly string[];
  /** For universality: the domain whose registry the test must iterate. */
  domain?: string;
  /** For removal: the first backticked token after the verb, if any. */
  removed?: string;
  links: readonly TestLink[];
  /** Link comments that are not `path::name`. */
  badLinks: readonly string[];
}>;

export type UnclassifiedSentence = Readonly<{
  file: string;
  sentence: string;
  keyword: string;
}>;

export type Extraction = Readonly<{
  claims: readonly Claim[];
  unclassified: readonly UnclassifiedSentence[];
  /** Every sentence with the stance it takes, for the contradiction check. */
  stances: readonly Stance[];
}>;

/* ------------------------------------------------------------------ */
/* Claim patterns. Each is explicit so a change to one is a reviewed diff. */

/** "the same output", "identical findings", "byte-identical", "unchanged". */
export const EQUIVALENCE_PATTERNS: readonly RegExp[] = [
  /\b(?:same|identical)\s+(?:\w+\s+){0,3}?(?:output|findings?|results?|answers?|reports?|text|behaviou?r|exit codes?)\b/i,
  /\bbyte-identical\b/i,
  /\bidentical\s+(?:to|with)\b/i,
  /\bunchanged\b/i,
  /\bno (?:behaviou?r|output) change\b/i,
];

/** The verbs of a refusal claim that need no error code to be a claim. */
export const REFUSAL_VERBS = /\b(?:refus(?:e|es|ed|al)|reject(?:s|ed)?)\b/i;

/** "fails with CODE", "exits with CODE": a claim only with the code. */
export const REFUSAL_WITH_CODE =
  /\b(?:fails?|failed|errors?|exits?|stops?)\b[^.]*?\bwith\s+`?[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+/i;

/** An error code: upper-case words joined by underscores. */
export const ERROR_CODE = /\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g;

export type ClaimDomain = Readonly<{
  /** Nouns of the universal quantifier that belong to this domain. */
  nouns: readonly string[];
  /** Identifiers of the registries a matrix test iterates. */
  registries: readonly string[];
}>;

/**
 * The sets a universality claim quantifies over, and the registry each is read
 * from. A test for "every host" must use one of these (or a `for`/`each` over
 * it), never a list typed into the test. Add the registry here when a new one
 * lands.
 */
export const CLAIM_DOMAINS: Readonly<Record<string, ClaimDomain>> = {
  hosts: {
    nouns: ["host", "harness", "platform", "editor", "agent"],
    registries: [
      "HOST_CAPABILITIES",
      "HOST_ENV_KEYS",
      "HOST_MATRIX",
      "hostMatrix",
    ],
  },
  operations: {
    nouns: ["operation", "tool", "command", "route"],
    registries: ["OPERATION_REGISTRY", "OPERATION_CATALOG"],
  },
  packages: {
    nouns: ["package", "plugin"],
    registries: ["PACKAGE_CATALOG"],
  },
};

/** `every host`, `all harnesses`, `each operation`, `any tool`. */
function universalityPattern(): RegExp {
  const nouns = Object.values(CLAIM_DOMAINS)
    .flatMap((domain) => domain.nouns)
    .map((noun) => `${noun}(?:es|s)?`);
  return new RegExp(
    `\\b(?:every|all|each|any)\\s+(?:(?:supported|other|single)\\s+)?(${nouns.join("|")})\\b`,
    "i",
  );
}

export const UNIVERSALITY_PATTERN = universalityPattern();

/** "no longer needs `X`", "no longer requires", "no longer asks for". */
export const REMOVAL_PATTERN =
  /\bno longer\s+(?:needs?|requires?|asks?(?:\s+for)?|demands?|expects?)\b/i;

/** Words that suggest a claim the patterns above did not classify. */
export const CLAIM_KEYWORDS: readonly RegExp[] = [
  /\bno longer\b/i,
  /\bsame as\b/i,
  /\bidentical\b/i,
  /\b(?:on|in|for|across) (?:every|all)\b/i,
  /\brefus\w*/i,
  /\breject(?:s|ed)?\b/i,
];

/* ------------------------------------------------------------------ */
/* Parsing */

const LINK_COMMENT = /<!--\s*test:\s*([\s\S]*?)\s*-->/g;
const RELEASE_MARKER = /<!--\s*release:[^>]*-->/g;
const FRONT_MATTER = /^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;
const ABBREVIATIONS = /\b(e\.g|i\.e|vs|etc|cf)\./gi;
const LINK_TOKEN = /\uE000(\d+)\uE000/g;

/** Strips the link comments from text shown to users (notes, changelog). */
export function stripClaimLinks(text: string): string {
  return text.replace(/[ \t]*<!--\s*test:[\s\S]*?-->/g, "");
}

function parseLink(raw: string): TestLink | undefined {
  const at = raw.indexOf("::");
  if (at <= 0 || at + 2 >= raw.length) return undefined;
  const path = raw.slice(0, at).trim();
  const name = raw.slice(at + 2).trim();
  return path && name ? { path, name } : undefined;
}

/** The paragraphs of a changeset body, with fenced code and markers removed. */
function paragraphs(markdown: string): string[] {
  const body = markdown
    .replace(FRONT_MATTER, "")
    .replace(/```[\s\S]*?```/g, "")
    .replace(RELEASE_MARKER, "");
  const out: string[] = [];
  let current: string[] = [];
  const flush = () => {
    if (current.length > 0) out.push(current.join(" "));
    current = [];
  };
  for (const line of body.split(/\r?\n/)) {
    if (line.trim() === "") flush();
    else if (/^\s*(?:[-*]|\d+\.)\s/.test(line)) {
      flush();
      current.push(line.trim());
    } else current.push(line.trim());
  }
  flush();
  return out;
}

type RawSentence = { text: string; links: string[] };

/** Splits a changeset into sentences; each carries the links that follow it. */
export function splitSentences(markdown: string): RawSentence[] {
  const raws: string[] = [];
  const text = paragraphs(markdown)
    .join("\n\n")
    .replace(LINK_COMMENT, (_all, raw: string) => {
      raws.push(raw);
      return `\uE000${raws.length - 1}\uE000`;
    })
    .replace(ABBREVIATIONS, (_all, word: string) => `${word}\uE001`);
  const sentences: RawSentence[] = [];
  for (const paragraph of text.split("\n\n")) {
    for (const piece of paragraph.split(/(?<=[.!?])\s+(?=[A-Z`"'(*[\uE000])/)) {
      let sentence = piece;
      const links: string[] = [];
      // Links written after the full stop belong to the sentence before.
      const leading = /^(?:\uE000\d+\uE000\s*)+/.exec(sentence);
      const previous = sentences[sentences.length - 1];
      if (leading && previous) {
        for (const token of leading[0].matchAll(LINK_TOKEN)) {
          previous.links.push(raws[Number(token[1])]);
        }
        sentence = sentence.slice(leading[0].length);
      }
      sentence = sentence.replace(LINK_TOKEN, (_all, index: string) => {
        links.push(raws[Number(index)]);
        return "";
      });
      sentence = sentence
        .replace(/\uE001/g, ".")
        .replace(/\s+/g, " ")
        .trim();
      if (sentence !== "") sentences.push({ text: sentence, links });
    }
  }
  return sentences;
}

function backticked(sentence: string): string[] {
  return [...sentence.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
}

function codesIn(sentence: string): string[] {
  return [...new Set(sentence.match(ERROR_CODE) ?? [])];
}

function domainOf(noun: string): string | undefined {
  const word = noun.toLowerCase();
  return Object.entries(CLAIM_DOMAINS).find(([, domain]) =>
    domain.nouns.some(
      (n) => word === n || word === `${n}s` || word === `${n}es`,
    ),
  )?.[0];
}

/** The claim kinds a sentence makes, without its links. */
export function classifySentence(
  sentence: string,
): { kind: ClaimKind; domain?: string; removed?: string }[] {
  const kinds: { kind: ClaimKind; domain?: string; removed?: string }[] = [];
  if (EQUIVALENCE_PATTERNS.some((pattern) => pattern.test(sentence))) {
    kinds.push({ kind: "equivalence" });
  }
  if (REFUSAL_VERBS.test(sentence) || REFUSAL_WITH_CODE.test(sentence)) {
    kinds.push({ kind: "refusal" });
  }
  const universal = UNIVERSALITY_PATTERN.exec(sentence);
  if (universal) {
    kinds.push({ kind: "universality", domain: domainOf(universal[1]) });
  }
  const removal = REMOVAL_PATTERN.exec(sentence);
  if (removal) {
    const after = sentence.slice(removal.index + removal[0].length);
    kinds.push({ kind: "removal", removed: backticked(after)[0] });
  }
  return kinds;
}

/* ------------------------------------------------------------------ */
/* Stances, for the contradiction check */

export type StanceKind = "refuse" | "accept" | "require" | "unrequire";

export type Stance = Readonly<{
  file: string;
  sentence: string;
  stance: StanceKind;
  /** Error codes and backticked tokens that name the subject. */
  codes: readonly string[];
  refs: readonly string[];
}>;

const STANCE_PATTERNS: readonly (readonly [StanceKind, RegExp])[] = [
  ["unrequire", /\bno longer\s+(?:needs?|requires?|asks?(?:\s+for)?)\b/i],
  [
    "accept",
    /\b(?:no longer\s+(?:refus|reject|fail|block)\w*|(?:now\s+)?(?:accepts?|accepted|allows?|allowed|permits?|permitted|passes|succeeds)|stops?\s+(?:refusing|rejecting|failing|blocking))\b/i,
  ],
  ["refuse", /\b(?:refus(?:e|es|ed|al)|reject(?:s|ed)?|blocks?)\b/i],
  ["require", /\b(?:needs?|requires?|asks? for)\b/i],
];

/** The stance a sentence takes, `undefined` when it takes none. */
export function stanceOf(sentence: string): StanceKind | undefined {
  return STANCE_PATTERNS.find(([, pattern]) => pattern.test(sentence))?.[0];
}

/* ------------------------------------------------------------------ */
/* Extraction */

/** The claims, unclassified claim-like sentences and stances of one changeset. */
export function extractClaims(file: string, markdown: string): Extraction {
  const claims: Claim[] = [];
  const unclassified: UnclassifiedSentence[] = [];
  const stances: Stance[] = [];
  for (const { text, links } of splitSentences(markdown)) {
    const refs = backticked(text);
    const codes = codesIn(text);
    const stance = stanceOf(text);
    if (stance) {
      stances.push({ file, sentence: text, stance, codes, refs });
    }
    const kinds = classifySentence(text);
    const parsed = links.map((raw) => ({ raw, link: parseLink(raw) }));
    for (const { kind, domain, removed } of kinds) {
      claims.push({
        file,
        kind,
        sentence: text,
        codes,
        refs,
        domain,
        removed,
        links: parsed.flatMap((p) => (p.link ? [p.link] : [])),
        badLinks: parsed.filter((p) => !p.link).map((p) => p.raw),
      });
    }
    if (kinds.length === 0) {
      const keyword = CLAIM_KEYWORDS.map((pattern) => pattern.exec(text)).find(
        Boolean,
      );
      if (keyword)
        unclassified.push({ file, sentence: text, keyword: keyword[0] });
    }
  }
  return { claims, unclassified, stances };
}

/* ------------------------------------------------------------------ */
/* Linking */

const TEST_FILE = /\.(?:test|spec)\.(?:[cm]?[jt]sx?)$/;

/**
 * What makes a test reach a public route: it runs the CLI binary, calls an
 * MCP tool, or feeds a host hook. An inner function test does not count.
 *
 * Evidence is code, not text: comments and string contents are removed first,
 * and a name counts only when the file imports it from a module (the Node
 * process API, or a test helper or driver), or the call is `Bun.spawn*`.
 */
export const CHILD_PROCESS_CALLS: readonly string[] = [
  "spawn",
  "spawnSync",
  "execFile",
  "execFileSync",
  "exec",
  "execSync",
  "fork",
];

/** Test helpers and drivers whose call runs the CLI, MCP or a host hook. */
export const ROUTE_HELPERS: readonly string[] = [
  "createConsumerWorkspace",
  "consumerWorkspaceAt",
  "runCliJsonRoute",
  "runMCPAdapter",
  "startMcpStdioServer",
  "openBundleSession",
  "openOpenCodeSession",
  "callTool",
  "kibi",
  "kibiMcp",
  "runHook",
];

/** Methods of a workspace, session or client that run a route. */
const ROUTE_METHODS = "kibi|json|mcp|shell|stop|callTool";

/** The code of a source: comments removed, string and template contents emptied. */
export function stripNoise(source: string): string {
  let out = "";
  let at = 0;
  while (at < source.length) {
    const char = source[at] as string;
    const next = source[at + 1];
    if (char === "/" && next === "/") {
      while (at < source.length && source[at] !== "\n") at++;
    } else if (char === "/" && next === "*") {
      const close = source.indexOf("*/", at + 2);
      const end = close < 0 ? source.length : close + 2;
      out += source.slice(at, end).replace(/[^\n]/g, " ");
      at = end;
    } else if (char === '"' || char === "'" || char === "`") {
      out += char;
      at++;
      while (at < source.length && source[at] !== char) {
        if (source[at] === "\\") at++;
        else if (source[at] === "\n" && char !== "`") break;
        if (source[at] === "\n") out += "\n";
        at++;
      }
      out += char;
      // The closing quote is skipped; the line break of an unterminated
      // string stays.
      if (source[at] === char) at++;
    } else {
      out += char;
      at++;
    }
  }
  return out;
}

/** The local names a file imports (or requires), with the module of each. */
export function importedNames(source: string): Map<string, string> {
  const names = new Map<string, string>();
  const add = (clause: string, module: string) => {
    for (const part of clause.split(/[{},]/)) {
      const words = part
        .replace(/^\s*type\s+/, "")
        .trim()
        .split(/\s+as\s+|\s*:\s*/);
      const imported = words[0] ?? "";
      const local = words[words.length - 1] ?? "";
      if (/^[A-Za-z_$][\w$]*$/.test(local) && /^[\w$*]+$/.test(imported)) {
        names.set(local, `${module}\u0000${imported}`);
      }
    }
  };
  for (const match of source.matchAll(
    /\bimport\s+(?:type\s+)?([^;'"]*?)\s+from\s+["']([^"']+)["']/g,
  )) {
    add(match[1] as string, match[2] as string);
  }
  for (const match of source.matchAll(
    /\b(?:const|let|var)\s*(\{[^}]*\})\s*=\s*require\(\s*["']([^"']+)["']\s*\)/g,
  )) {
    add(match[1] as string, match[2] as string);
  }
  return names;
}

/** Whether the text calls a route: see `CHILD_PROCESS_CALLS` and `ROUTE_HELPERS`. */
export function reachesRoute(source: string, text: string): boolean {
  const code = stripNoise(text);
  if (/\bBun\.spawn(?:Sync)?\(/.test(code)) return true;
  const imports = importedNames(source);
  const importedRoute = (name: string): boolean => {
    const entry = imports.get(name);
    if (entry === undefined) return false;
    const [module, imported] = entry.split("\u0000") as [string, string];
    return /^(?:node:)?child_process$/.test(module)
      ? CHILD_PROCESS_CALLS.includes(imported)
      : ROUTE_HELPERS.includes(imported);
  };
  for (const call of code.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\(/g)) {
    if (importedRoute(call[1] as string)) return true;
  }
  // `ws.kibi(...)`: the receiver must be bound to a route helper's result.
  const wholeFile = stripNoise(source);
  const method = new RegExp(
    `(?<![\\w$.])([A-Za-z_$][\\w$]*)\\.(?:${ROUTE_METHODS})\\(`,
    "g",
  );
  for (const call of code.matchAll(method)) {
    const receiver = call[1] as string;
    const bound = new RegExp(
      `(?<![\\w$.])${receiver.replace(/\$/g, "\\$")}\\s*(?::[^=;\\n]+)?=\\s*(?:await\\s+)?([A-Za-z_$][\\w$]*)\\(`,
      "g",
    );
    for (const binding of wholeFile.matchAll(bound)) {
      if (importedRoute(binding[1] as string)) return true;
    }
  }
  return false;
}

/** Words that make an equivalence test a comparison against something older. */
export const BASELINE_EVIDENCE =
  /baseline|differential|last release|previous release|published|golden|before the change|old output/i;

type FoundTest = {
  context: string;
  body: string;
  title: string;
  /** The test, or a block that encloses it, is skipped or only a todo. */
  skipped: boolean;
};

/** `test.skip(`, `it.todo(`, `describe.skip(`, `xit(`, `xdescribe(`. */
const SKIPPED_HEADER =
  /\b(?:(?:test|it|describe|suite)(?:\.\w+)*\.(?:skip|todo)|x(?:it|test|describe))\(|\.if\(\s*false\s*\)|\.skipIf\(\s*true\s*\)/;

function titleMatches(title: string, name: string): boolean {
  const plain = title.replace(/\\(.)/g, "$1");
  if (plain === name) return true;
  if (!plain.includes("${")) return false;
  const pattern = plain
    .split(/\$\{[^}]*\}/)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join(".+");
  return new RegExp(`^${pattern}$`).test(name);
}

/**
 * Finds the `test(...)`/`it(...)` whose title is `name`; its context is the
 * test's own text plus the headers of the blocks that enclose it (a `for`
 * over a registry, a `describe`).
 */
export function findTest(source: string, name: string): FoundTest | undefined {
  const lines = source.split(/\r?\n/);
  // `test("t"`, `test.skip("t"`, and `test.if(cond)("t"` with a condition.
  const call =
    /^([ \t]*)(?:test|it)(?:\.\w+)*(?:\((?!\s*["'`])[^()\n]*(?:\([^()\n]*\)[^()\n]*)*\))?\(\s*(["'`])((?:\\.|(?!\2)[^\\\n])*)\2/gm;
  for (const match of source.matchAll(call)) {
    if (!titleMatches(match[3], name)) continue;
    const indent = match[1].length;
    const start = source.slice(0, match.index).split("\n").length - 1;
    const body = [lines[start]];
    for (let at = start + 1; at < lines.length; at++) {
      body.push(lines[at]);
      const line = lines[at];
      if (
        line.trim() !== "" &&
        line.length - line.trimStart().length <= indent
      ) {
        break;
      }
    }
    const headers: string[] = [];
    let depth = indent;
    for (let at = start - 1; at >= 0 && depth > 0; at--) {
      const line = lines[at];
      const lineIndent = line.length - line.trimStart().length;
      if (line.trim() !== "" && lineIndent < depth) {
        headers.unshift(line);
        depth = lineIndent;
      }
    }
    const text = body.join("\n");
    return {
      title: match[3],
      skipped: [lines[start], ...headers].some((line) =>
        SKIPPED_HEADER.test(line),
      ),
      body: text,
      context: `${headers.join("\n")}\n${text}`,
    };
  }
  return undefined;
}

/**
 * The text of the same-file definitions a test body uses (`function f`,
 * `const f` or `class f` at the top level), followed through their own uses,
 * so a `turnWith(...)` helper or an `OPENERS` table counts as part of the
 * test.
 */
export function helperSource(source: string, text: string): string {
  const lines = source.split(/\r?\n/);
  const seen = new Set<string>();
  const found: string[] = [];
  const queue = [text];
  while (queue.length > 0 && found.length < 40) {
    for (const call of stripNoise(queue.pop() as string).matchAll(
      /(?<![\w$.])([A-Za-z_$][\w$]*)/g,
    )) {
      const name = call[1] as string;
      if (seen.has(name)) continue;
      seen.add(name);
      const definition = new RegExp(
        `^\\s*(?:export\\s+)?(?:async\\s+)?(?:function\\s+${name}\\b|(?:const|let|var|class)\\s+${name}\\b)`,
      );
      const start = lines.findIndex((line) => definition.test(line));
      if (start < 0) continue;
      const margin = (lines[start] as string).search(/\S/);
      let end = start;
      // The definition runs to the next line at its own indent or less (its
      // closing `}` or `);`), which belongs to it.
      while (end + 1 < lines.length) {
        end++;
        const line = lines[end] as string;
        if (line.trim() !== "" && line.search(/\S/) <= margin) break;
      }
      const body = lines.slice(start, end + 1).join("\n");
      found.push(body);
      queue.push(body);
    }
  }
  return found.join("\n");
}

function mentions(context: string, token: string): boolean {
  return context.toLowerCase().includes(token.toLowerCase());
}

function hasWord(context: string, word: string): boolean {
  return new RegExp(
    `(?<![\\w])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w])`,
  ).test(context);
}

/** Problems with the links of every claim; each says how to fix it. */
export function linkProblems(
  claims: readonly Claim[],
  repo: Pick<ClaimRepo, "read">,
): string[] {
  const problems: string[] = [];
  for (const claim of claims) {
    const where = `.changeset/${claim.file}`;
    const quote =
      claim.sentence.length > 90
        ? `${claim.sentence.slice(0, 87)}...`
        : claim.sentence;
    const say = (message: string) =>
      problems.push(`${where}: ${claim.kind} claim "${quote}" ${message}`);
    for (const bad of claim.badLinks) {
      say(`has a test link '${bad}' that is not 'path::test name'`);
    }
    if (claim.links.length === 0) {
      if (claim.badLinks.length === 0) {
        say(
          "has no test. Add `<!-- test: path/to/file.test.ts::test name -->` after the sentence, naming a test that asserts it through the CLI, MCP or a hook; or reword the sentence so it does not make the claim",
        );
      }
      continue;
    }
    const verdicts = claim.links.map((link) => checkLink(claim, link, repo));
    // One passing link is enough; report the first failure when none passes.
    if (verdicts.every((verdict) => verdict !== undefined)) {
      for (const verdict of verdicts) say(verdict as string);
    }
  }
  return problems;
}

function checkLink(
  claim: Claim,
  link: TestLink,
  repo: Pick<ClaimRepo, "read">,
): string | undefined {
  const label = `${link.path}::${link.name}`;
  if (!TEST_FILE.test(link.path)) {
    return `links '${label}', which is not a test file (*.test.ts, *.test.mjs, ...)`;
  }
  const source = repo.read(link.path);
  if (source === undefined)
    return `links '${label}', but ${link.path} does not exist`;
  const found = findTest(source, link.name);
  if (!found) {
    return `links '${label}', but ${link.path} has no test titled '${link.name}'`;
  }
  if (found.skipped) {
    return `links '${label}', which is skipped or a todo (test.skip, it.todo, describe.skip, ...); a test that never runs proves nothing`;
  }
  const code = stripNoise(found.body);
  if (!code.includes("expect(") && !/\bassert(?:\w*|\.\w+)\s*\(/.test(code)) {
    return `links '${label}', which asserts nothing (no expect call in its body)`;
  }
  if (
    !reachesRoute(source, `${found.body}\n${helperSource(source, found.body)}`)
  ) {
    return `links '${label}', but its body (and the helpers of ${link.path} it calls) never reaches a public route (CLI binary, MCP tool or host hook); an inner-function test does not count`;
  }
  const context = found.context;
  for (const code of claim.codes) {
    if (claim.kind === "refusal" && !hasWord(context, code)) {
      return `links '${label}', whose body and title never mention ${code}; assert the code from the result`;
    }
  }
  if (claim.kind === "equivalence" && !BASELINE_EVIDENCE.test(context)) {
    return `links '${label}', which compares with nothing older; an equivalence test reads a baseline, a golden file or the last release (words such as baseline, differential, golden, last release, published)`;
  }
  if (
    claim.kind === "removal" &&
    claim.removed &&
    !mentions(context, claim.removed)
  ) {
    return `links '${label}', whose body and title never name ${claim.removed}; send the input without it and say so`;
  }
  if (claim.kind === "universality") {
    const domains = claim.domain ? [claim.domain] : Object.keys(CLAIM_DOMAINS);
    const registries = domains.flatMap(
      (domain) => CLAIM_DOMAINS[domain]?.registries ?? [],
    );
    if (!registries.some((registry) => hasWord(context, registry))) {
      return `links '${label}', which does not iterate a registry; a universal claim needs a test that loops over ${registries.join(" or ")} instead of a list typed into the test`;
    }
  }
  return undefined;
}

/* ------------------------------------------------------------------ */
/* Contradictions */

const CONDITION =
  /\b(?:when|if|unless|under|below|over|above|without|only|except|until|before|after|while)\b/i;

/**
 * Codes many unrelated operations return. Two changesets that both name one
 * say nothing about a shared subject, so it counts only beside a shared
 * backticked name.
 */
export const GENERIC_ERROR_CODES: readonly string[] = [
  "VALIDATION_FAILED",
  "OPERATION_FAILED",
];

const OPPOSITE: Readonly<Record<StanceKind, StanceKind>> = {
  refuse: "accept",
  accept: "refuse",
  require: "unrequire",
  unrequire: "require",
};

/**
 * Pairs of stances from two different changesets that take opposite sides
 * of one subject: the same error code, or at least two shared backticked
 * names.
 */
export function contradictionProblems(stances: readonly Stance[]): string[] {
  const problems: string[] = [];
  for (let i = 0; i < stances.length; i++) {
    for (let j = i + 1; j < stances.length; j++) {
      const a = stances[i];
      const b = stances[j];
      if (a.file === b.file || OPPOSITE[a.stance] !== b.stance) continue;
      const sharedRefs = [
        ...new Set(a.refs.filter((ref) => b.refs.includes(ref))),
      ];
      const sharedCodes = a.codes.filter(
        (code) =>
          b.codes.includes(code) &&
          (!GENERIC_ERROR_CODES.includes(code) ||
            sharedRefs.some((ref) => !GENERIC_ERROR_CODES.includes(ref))),
      );
      // A sentence with a condition ("under 12 words", "when ...") says
      // something about that case only, so shared names alone are not enough.
      const unconditional =
        !CONDITION.test(a.sentence) && !CONDITION.test(b.sentence);
      const subject =
        sharedCodes[0] ??
        (unconditional && sharedRefs.length >= 2
          ? sharedRefs.join(", ")
          : undefined);
      if (subject === undefined) continue;
      problems.push(
        `.changeset/${a.file} and .changeset/${b.file} contradict each other about ${subject}: "${shorten(a.sentence)}" (${a.stance}) against "${shorten(b.sentence)}" (${b.stance}); keep one, or supersede the earlier changeset`,
      );
    }
  }
  return problems;
}

function shorten(sentence: string): string {
  return sentence.length > 90 ? `${sentence.slice(0, 87)}...` : sentence;
}

/* ------------------------------------------------------------------ */
/* Entry points */

export type LedgerReport = Readonly<{
  problems: readonly string[];
  /** Claim-like sentences no pattern classified; advice, never a failure. */
  notes: readonly string[];
  claims: readonly Claim[];
}>;

/** Pending changeset files, the way `changeset version` sees them. */
export function pendingChangesetFiles(repo: Pick<ClaimRepo, "list">): string[] {
  return repo
    .list(".changeset")
    .filter((file) => file.endsWith(".md") && file !== "README.md")
    .sort();
}

/** Extracts, links and cross-checks every pending changeset. */
export function checkChangesetClaims(repo: ClaimRepo): LedgerReport {
  const claims: Claim[] = [];
  const stances: Stance[] = [];
  const notes: string[] = [];
  for (const file of pendingChangesetFiles(repo)) {
    const extraction = extractClaims(
      file,
      repo.read(`.changeset/${file}`) ?? "",
    );
    claims.push(...extraction.claims);
    stances.push(...extraction.stances);
    for (const sentence of extraction.unclassified) {
      notes.push(
        `.changeset/${file}: "${shorten(sentence.sentence)}" contains '${sentence.keyword}' but matches no claim form; if it promises behaviour, link a test the same way`,
      );
    }
  }
  return {
    problems: [
      ...linkProblems(claims, repo),
      ...contradictionProblems(stances),
    ],
    notes,
    claims,
  };
}
