import {
  FIRM_EDIT_REMOVED_CODE_HASH,
  FIRM_EDIT_REVIEWS_DIR,
  firmEditReceiptPath,
  firmEditStatementHash,
} from "@getkibi/agent-core/firm-edit-review";
import { isRetiredStatus } from "@getkibi/agent-core/snippets";
import type {
  ExtractedEntity,
  ExtractionResult,
} from "../../extractors/markdown.js";
import type { KibiImpactDiagnostic } from "../../traceability/staged-diagnostics.js";
import type { ExtractedSymbol } from "../../traceability/symbol-extract.js";
import { fileCode, symbolCode } from "./firm-edit-code.js";
import { requirementStatement } from "./firm-edit-gate.js";

/**
 * Sibling rules of new code. When a commit links code to a requirement it
 * did not implement before, the other current requirements on the same
 * subject are rules the new code may have to honour too (a new write route
 * that skips a check every other write route makes). The commit gate lists
 * them and refuses the commit until the agent has recorded, for each, that it
 * holds for the new code (with a test that covers the code) or does not apply
 * (with a reason). The verdict is one file under `.kb/sibling-reviews/`,
 * bound to the sibling's statement and the symbol's code, so it stops
 * matching when either changes. `kibi review-firm-edit` records it.
 */

/** Workspace-relative directory holding one verdict file per sibling and symbol. */
export const SIBLING_REVIEWS_DIR = ".kb/sibling-reviews";

export const SIBLING_REVIEW_VERSION = 1;

/** The verdicts a sibling review records. */
export type SiblingVerdict = "holds" | "not_applicable";

/**
 * The fewest words a `not_applicable` reason may have: a bare "n/a" or "not
 * relevant" says nothing a reviewer can check.
 */
export const SIBLING_REASON_MIN_WORDS = 6;

export type SiblingReview = {
  version: typeof SIBLING_REVIEW_VERSION;
  /** The sibling requirement the verdict is about. */
  requirementId: string;
  sourceFile: string;
  symbol: string;
  verdict: SiblingVerdict;
  /** For `holds`: the test that covers the symbol. */
  testId?: string;
  /** Why the rule holds, or why it does not apply. */
  note: string;
  statementHash: string;
  codeHash: string;
  recordedAt: string;
};

const REQUIREMENT_ID = /^REQ-[A-Za-z0-9._-]+$/;

/** Where the verdict for one sibling requirement and symbol lives. */
export function siblingReviewPath(
  requirementId: string,
  sourceFile: string,
  symbol: string,
): string | undefined {
  // The same file name the firm-edit receipts use, under this directory.
  const receipt = firmEditReceiptPath(requirementId, sourceFile, symbol);
  return receipt === undefined
    ? undefined
    : `${SIBLING_REVIEWS_DIR}${receipt.slice(FIRM_EDIT_REVIEWS_DIR.length)}`;
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

/** A verdict read from its file's text; undefined when it is not one. */
export function parseSiblingReview(
  text: string | undefined,
): SiblingReview | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text as string);
  } catch {
    // No text, or not JSON: nothing to read.
  }
  const review = (value ?? {}) as Record<string, unknown>;
  if (
    review.version !== SIBLING_REVIEW_VERSION ||
    !isText(review.requirementId) ||
    !REQUIREMENT_ID.test(review.requirementId) ||
    !isText(review.sourceFile) ||
    !isText(review.symbol) ||
    (review.verdict !== "holds" && review.verdict !== "not_applicable") ||
    (review.testId !== undefined && !isText(review.testId)) ||
    !isText(review.note) ||
    !isText(review.statementHash) ||
    !isText(review.codeHash) ||
    typeof review.recordedAt !== "string"
  )
    return undefined;
  return review as SiblingReview;
}

/** The verdict as written to its file: stable key order and a final newline. */
export function serializeSiblingReview(review: SiblingReview): string {
  const ordered: SiblingReview = {
    version: review.version,
    requirementId: review.requirementId,
    sourceFile: review.sourceFile,
    symbol: review.symbol,
    verdict: review.verdict,
    // JSON.stringify leaves out a test that is undefined.
    testId: review.testId as string,
    note: review.note,
    statementHash: review.statementHash,
    codeHash: review.codeHash,
    recordedAt: review.recordedAt,
  };
  return `${JSON.stringify(ordered, null, 2)}\n`;
}

/**
 * The code hash a sibling verdict binds to: the declaration `title` names in
 * `content`, else, for a record no declaration matches (a private helper, a
 * config artifact), the whole file. A file that is not there hashes as
 * removed. The gate and the review route both call it, so a verdict the
 * route writes is one the gate matches.
 */
export function siblingCodeHash(
  content: string | undefined,
  sourceFile: string,
  title: string,
  declared: readonly ExtractedSymbol[],
): string {
  if (content === undefined) return FIRM_EDIT_REMOVED_CODE_HASH;
  const symbol = declared.find((candidate) => candidate.name === title);
  const code =
    (symbol === undefined ? undefined : symbolCode(content, symbol)) ??
    fileCode(content, sourceFile, declared);
  return code.hash;
}

/** A symbol the commit links to a requirement it did not implement before. */
export type NewSymbolLink = {
  symbolId: string;
  sourceFile: string;
  symbol: string;
  requirementId: string;
};

const sourceFileOf = (result: ExtractionResult): string =>
  result.sourceFile ?? result.entity.source;

/** The requirements a symbol record implements. */
function implementedBy(result: ExtractionResult): string[] {
  return [
    ...new Set(
      result.relationships
        .filter(
          (relationship) =>
            relationship.type === "implements" &&
            relationship.to.startsWith("REQ-"),
        )
        .map((relationship) => relationship.to),
    ),
  ];
}

/**
 * The requirements that are not current: retired by status, or superseded by
 * a requirement that is not retired itself.
 */
function notCurrentRequirements(
  results: readonly ExtractionResult[],
): Set<string> {
  const retired = (entity: ExtractedEntity) => isRetiredStatus(entity.status);
  const gone = new Set<string>();
  for (const { entity, relationships } of results) {
    if (entity.type !== "req") continue;
    if (retired(entity)) gone.add(entity.id);
    else
      for (const relationship of relationships)
        if (relationship.type === "supersedes") gone.add(relationship.to);
  }
  return gone;
}

/** The files a change renames, by their new path. */
export function renamedFilesOf(
  inventory: readonly { path: string; oldPath?: string }[],
): ReadonlyMap<string, string> {
  return new Map(
    inventory.flatMap((file) =>
      file.oldPath === undefined ? [] : [[file.path, file.oldPath] as const],
    ),
  );
}

/** Whether the change makes a requirement current again. */
function revivedRequirements(
  base: readonly ExtractionResult[],
  head: readonly ExtractionResult[],
): (requirementId: string) => boolean {
  const goneInBase = notCurrentRequirements(base);
  const goneInHead = notCurrentRequirements(head);
  const inHead = new Set(
    head
      .filter((result) => result.entity.type === "req")
      .map((result) => result.entity.id),
  );
  return (requirementId) =>
    goneInBase.has(requirementId) &&
    inHead.has(requirementId) &&
    !goneInHead.has(requirementId);
}

/** A symbol the change re-created under a new id: the one it replaces. */
export type RenamedSymbol = {
  previousId: string;
  /** The requirements the pairing is for: their links are not new. */
  requirements: ReadonlySet<string>;
};

/**
 * The symbols a change re-creates under a new id (a rename recorded with a
 * fresh record, as `kb_upsert implementedBy` does), paired with the symbol
 * they replace. A removed base symbol and an added head symbol are a pair
 * only when they are the only ones to share a source file (or, under a git
 * rename, its old path) and a requirement; any other case is judged as new.
 */
export function renamedSymbols(
  base: readonly ExtractionResult[],
  head: readonly ExtractionResult[],
  renames: ReadonlyMap<string, string> = new Map(),
): ReadonlyMap<string, RenamedSymbol> {
  const symbolIds = (results: readonly ExtractionResult[]) =>
    new Set(
      results
        .filter((result) => result.entity.type === "symbol")
        .map((result) => result.entity.id),
    );
  const baseIds = symbolIds(base);
  const headIds = symbolIds(head);
  const revived = revivedRequirements(base, head);
  const key = (requirementId: string, file: string) =>
    `${requirementId}\u0000${file}`;
  const removed = new Map<string, string[]>();
  for (const result of base)
    if (
      result.entity.type === "symbol" &&
      !headIds.has(result.entity.id) &&
      !isRetiredStatus(result.entity.status as string | undefined)
    )
      for (const requirementId of implementedBy(result))
        removed.set(key(requirementId, sourceFileOf(result)), [
          ...(removed.get(key(requirementId, sourceFileOf(result))) ?? []),
          result.entity.id,
        ]);
  const added = new Map<string, string[]>();
  for (const result of head)
    if (
      result.entity.type === "symbol" &&
      !baseIds.has(result.entity.id) &&
      !isRetiredStatus(result.entity.status as string | undefined)
    ) {
      const file = sourceFileOf(result);
      for (const requirementId of implementedBy(result)) {
        const at = key(requirementId, renames.get(file) ?? file);
        added.set(at, [...(added.get(at) ?? []), result.entity.id]);
      }
    }
  const pairs = new Map<string, Map<string, Set<string>>>();
  for (const [at, [symbolId, ...others]] of added) {
    const [previousId, ...more] = removed.get(at) ?? [];
    const requirementId = at.split("\u0000")[0] as string;
    if (
      previousId === undefined ||
      more.length > 0 ||
      others.length > 0 ||
      revived(requirementId)
    )
      continue;
    const olds = pairs.get(symbolId as string) ?? new Map();
    olds.set(
      previousId,
      (olds.get(previousId) ?? new Set()).add(requirementId),
    );
    pairs.set(symbolId as string, olds);
  }
  // A symbol is paired with one old symbol, and an old symbol with one.
  const claimed = new Map<string, number>();
  for (const olds of pairs.values())
    for (const previousId of olds.keys())
      claimed.set(previousId, (claimed.get(previousId) ?? 0) + 1);
  const result = new Map<string, RenamedSymbol>();
  for (const [symbolId, olds] of pairs) {
    const [only, ...rest] = [...olds];
    if (rest.length > 0 || claimed.get((only as [string, unknown])[0]) !== 1)
      continue;
    result.set(symbolId, {
      previousId: (only as [string, Set<string>])[0],
      requirements: (only as [string, Set<string>])[1],
    });
  }
  return result;
}

/**
 * The symbols that keep their id and change their title, with the
 * requirements they implemented before: a retitle is a rename of the code,
 * or a different function under the old record.
 */
function retitledSymbols(
  base: readonly ExtractionResult[],
  head: readonly ExtractionResult[],
): ReadonlyMap<string, RenamedSymbol> {
  const live = (result: ExtractionResult) =>
    result.entity.type === "symbol" &&
    !isRetiredStatus(result.entity.status as string | undefined);
  const before = new Map(
    base.filter(live).map((result) => [result.entity.id, result] as const),
  );
  return new Map(
    head.flatMap((result) => {
      const previous = before.get(result.entity.id);
      return live(result) &&
        previous !== undefined &&
        previous.entity.title !== result.entity.title
        ? [
            [
              result.entity.id,
              {
                previousId: result.entity.id,
                requirements: new Set(implementedBy(previous)),
              },
            ] as const,
          ]
        : [];
    }),
  );
}

const escapeIdentifier = (name: string): string =>
  name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const swapIdentifier = (text: string, from: string, to: string): string =>
  text.replace(
    new RegExp(`(?<![\\w$])${escapeIdentifier(from)}(?![\\w$])`, "g"),
    () => to,
  );

/** The comment syntax of a source file, by extension; none for another language. */
function commentStyle(file: string): "slash" | "hash" | "none" {
  const extension = file.slice(file.lastIndexOf(".") + 1).toLowerCase();
  if (["py", "pyi", "rb", "sh", "bash", "pl"].includes(extension))
    return "hash";
  return [
    "ts",
    "tsx",
    "mts",
    "cts",
    "js",
    "jsx",
    "mjs",
    "cjs",
    "go",
    "java",
    "c",
    "h",
    "cpp",
    "cs",
    "rs",
    "php",
  ].includes(extension)
    ? "slash"
    : "none";
}

/** The text without its comments; a comment marker inside a string is text. */
function withoutComments(text: string, style: "slash" | "hash"): string {
  let out = "";
  let at = 0;
  while (at < text.length) {
    const char = text[at] as string;
    const comment =
      style === "hash"
        ? char === "#"
        : char === "/" && (text[at + 1] === "/" || text[at + 1] === "*");
    if (comment) {
      const block = style === "slash" && text[at + 1] === "*";
      const end = block ? text.indexOf("*/", at + 2) : text.indexOf("\n", at);
      at = end === -1 ? text.length : block ? end + 2 : end;
      out += " ";
    } else if (char === '"' || char === "'" || char === "`") {
      const fence =
        style === "hash" && text.startsWith(char.repeat(3), at)
          ? char.repeat(3)
          : char;
      let end = at + fence.length;
      while (end < text.length && !text.startsWith(fence, end))
        end += text[end] === "\\" ? 2 : 1;
      out += text.slice(at, end + fence.length);
      at = end + fence.length;
    } else {
      out += char;
      at += 1;
    }
  }
  return out;
}

/**
 * The code as a formatter leaves it alone: comments out, whitespace
 * collapsed (and dropped next to punctuation), a trailing comma before a
 * closing bracket dropped. A body change still differs.
 */
function normalizedCode(text: string, file: string): string {
  const style = commentStyle(file);
  return (style === "none" ? text : withoutComments(text, style))
    .replace(/\s+/g, " ")
    .replace(/ ?([^\w$ ]) ?/g, "$1")
    .replace(/,([)\]}])/g, "$1")
    .trim();
}

/** The lines of a declaration. */
function declarationText(
  content: string,
  symbol: Pick<ExtractedSymbol, "location">,
): string {
  return content
    .split(/\r?\n/)
    .slice(symbol.location.startLine - 1, symbol.location.endLine)
    .join("\n");
}

/** The text with each changed segment of a qualified title swapped; undefined for another shape. */
function swapTitle(text: string, from: string, to: string): string | undefined {
  const before = from.split(".");
  const after = to.split(".");
  if (before.length !== after.length) return undefined;
  let swapped = text;
  for (const [index, segment] of before.entries())
    swapped = swapIdentifier(swapped, segment, after[index] as string);
  return swapped;
}

/**
 * The pairs of `renamedSymbols`, and the symbols that keep their id and
 * change their title, that are a rename and nothing else. Where the
 * declarations of both files are known, the predecessor's declaration, with
 * the renamed identifiers swapped (the last segment of a qualified title for
 * a method, the qualifier for a class, both if both changed), is the new
 * declaration; an edit elsewhere in the file does not matter. Without
 * declarations (a language nothing reads) the whole file is compared with the
 * title swapped. New code that replaces a linked function, or a rename with an
 * edit inside the declaration, is not paired and its links are judged as new,
 * so without both files' text nothing is paired.
 */
export async function confirmedRenames(input: {
  base: readonly ExtractionResult[];
  head: readonly ExtractionResult[];
  renames?: ReadonlyMap<string, string> | undefined;
  readBaseFile?: ((file: string) => string | null | undefined) | undefined;
  readHeadFile?: ((file: string) => string | null | undefined) | undefined;
  declarationsOf?:
    | ((file: string, content: string) => Promise<readonly ExtractedSymbol[]>)
    | undefined;
}): Promise<ReadonlyMap<string, RenamedSymbol>> {
  const places = (results: readonly ExtractionResult[]) =>
    new Map(
      results
        .filter((result) => result.entity.type === "symbol")
        .map((result) => [
          result.entity.id,
          { sourceFile: sourceFileOf(result), symbol: result.entity.title },
        ]),
    );
  const was = places(input.base);
  const now = places(input.head);
  const declared = async (file: string, content: string, title: string) =>
    (await input.declarationsOf?.(file, content))?.find(
      (candidate) => candidate.name === title,
    );
  const same = async (
    previous: { sourceFile: string; symbol: string },
    next: typeof previous,
  ): Promise<boolean> => {
    const before = input.readBaseFile?.(previous.sourceFile) ?? undefined;
    const after = input.readHeadFile?.(next.sourceFile) ?? undefined;
    if (before === undefined || after === undefined) return false;
    const oldDeclaration = await declared(
      previous.sourceFile,
      before,
      previous.symbol,
    );
    const newDeclaration = await declared(next.sourceFile, after, next.symbol);
    const known = oldDeclaration !== undefined && newDeclaration !== undefined;
    const swapped = swapTitle(
      known ? declarationText(before, oldDeclaration) : before,
      previous.symbol,
      next.symbol,
    );
    return (
      swapped !== undefined &&
      normalizedCode(swapped, next.sourceFile) ===
        normalizedCode(
          known ? declarationText(after, newDeclaration) : after,
          next.sourceFile,
        )
    );
  };
  const confirmed = new Map<string, RenamedSymbol>();
  for (const [symbolId, pair] of [
    ...renamedSymbols(input.base, input.head, input.renames),
    ...retitledSymbols(input.base, input.head),
  ])
    if (
      await same(
        was.get(pair.previousId) as { sourceFile: string; symbol: string },
        now.get(symbolId) as { sourceFile: string; symbol: string },
      )
    )
      confirmed.set(symbolId, pair);
  return confirmed;
}

/**
 * The record of a symbol before the change: the one with its id, else the
 * one it replaces under a new id.
 */
export function previousSymbolRecord(
  base: readonly ExtractionResult[],
  head: readonly ExtractionResult[],
  symbolId: string,
  renames?: ReadonlyMap<string, string>,
): ExtractionResult | undefined {
  const previousId =
    renamedSymbols(base, head, renames).get(symbolId)?.previousId ?? symbolId;
  return base.find(
    (result) =>
      result.entity.type === "symbol" &&
      (result.entity.id === symbolId || result.entity.id === previousId),
  );
}

/**
 * The (symbol, requirement) links `head` has that `base` does not, whether
 * or not the change edits the symbol's file (a relink in the manifest alone
 * is new): a link the base already had is not new. A symbol keeps its id
 * when it is renamed or its file moves, so neither makes it new; one
 * re-created under a new id is paired with the symbol it replaces
 * (`confirmedRenames`), and its links are not new either. A link to a requirement that is not current in the
 * base and is current in `head` (the change revives it) is new too.
 */
export function newImplementsLinks(
  base: readonly ExtractionResult[],
  head: readonly ExtractionResult[],
  renamed: ReadonlyMap<string, RenamedSymbol> = new Map(),
): NewSymbolLink[] {
  const retired = (result: ExtractionResult) =>
    isRetiredStatus(result.entity.status as string | undefined);
  const liveInHead = new Set(
    head
      .filter((result) => result.entity.type === "symbol" && !retired(result))
      .map((result) => result.entity.id),
  );
  // A retired symbol's links are not known code: when the change revives it
  // (drops the status), its links are new, as they are for a new symbol.
  const revived = revivedRequirements(base, head);
  const before = new Map(
    base
      .filter(
        (result) =>
          result.entity.type === "symbol" &&
          !(retired(result) && liveInHead.has(result.entity.id)),
      )
      .map((result) => [
        result.entity.id,
        new Set(implementedBy(result).filter((id) => !revived(id))),
      ]),
  );
  const retitled = retitledSymbols(base, head);
  return head.flatMap((result) => {
    if (result.entity.type !== "symbol") return [];
    // A retitle that is not a rename of the same code is another function
    // under the old record: nothing it implements is known.
    const known =
      retitled.has(result.entity.id) && !renamed.has(result.entity.id)
        ? undefined
        : before.get(result.entity.id);
    // A symbol re-created under a new id keeps the links of the one it replaces.
    const replaced = renamed.get(result.entity.id)?.requirements;
    const sourceFile = sourceFileOf(result);
    return implementedBy(result)
      .filter((requirementId) => known?.has(requirementId) !== true)
      .filter((requirementId) => replaced?.has(requirementId) !== true)
      .map((requirementId) => ({
        symbolId: result.entity.id,
        sourceFile,
        symbol: result.entity.title,
        requirementId,
      }));
  });
}

/**
 * The knowledge a merge starts from: the base's, with what each merged side
 * holds added. A symbol keeps every requirement any side links it to, and a
 * symbol or requirement is current when any side has it current, so a link a
 * merge only brings in is not new in the merge. Requirements keep the
 * statuses and links of the first side that has them current.
 */
export function withMergedSides(
  base: readonly ExtractionResult[],
  sides: readonly (readonly ExtractionResult[])[],
): readonly ExtractionResult[] {
  if (sides.length === 0) return base;
  const groups = new Map<string, ExtractionResult[]>();
  for (const result of [...base, ...sides.flat()])
    groups.set(result.entity.id, [
      ...(groups.get(result.entity.id) ?? []),
      result,
    ]);
  return [...groups.values()].map((group) => {
    const [first] = group as [ExtractionResult, ...ExtractionResult[]];
    const live =
      group.find(
        (result) =>
          !isRetiredStatus(result.entity.status as string | undefined),
      ) ?? first;
    if (first.entity.type !== "symbol") return live;
    const links = new Map<string, ExtractionResult["relationships"][number]>();
    for (const result of group)
      for (const link of result.relationships)
        links.set(`${link.type}\u0000${link.to}`, link);
    return { ...live, relationships: [...links.values()] };
  });
}

/** Another current requirement on a subject the new code's requirement is about. */
export type SiblingRule = {
  id: string;
  title: string;
  /** The subjects it shares with a requirement the new symbol implements. */
  subjects: readonly string[];
  entity: ExtractedEntity;
};

/** What the sibling search reads of the knowledge, built once per change. */
export type SiblingIndex = {
  /** The current requirements, by id. */
  current: ReadonlyMap<string, ExtractedEntity>;
  subjects: ReadonlyMap<string, readonly string[]>;
  /** Subject key to the current requirements that name it. */
  bySubject: ReadonlyMap<string, readonly string[]>;
};

/** The subjects a requirement is about: its claims' and its constrained facts'. */
function subjectsOf(
  result: ExtractionResult,
  factSubjects: ReadonlyMap<string, string>,
): string[] {
  const claimed = (result.entity.semantic_inventory ?? []).flatMap((claim) =>
    Array.isArray(claim.subjects)
      ? (claim.subjects as unknown[]).filter(
          (subject): subject is string => typeof subject === "string",
        )
      : [],
  );
  const constrained = result.relationships
    .filter((relationship) => relationship.type === "constrains")
    .flatMap((relationship) => factSubjects.get(relationship.to) ?? []);
  return [...new Set([...claimed, ...constrained])];
}

/**
 * The current requirements, and the subjects each requirement is about. Not
 * current: one that is retired, or that a current requirement supersedes; its
 * subjects are still recorded (with its successors'), so code linked to it is
 * judged against the current requirements on them. A closed
 * requirement is done, not gone: it still governs. A requirement no code
 * implements yet is listed too: new code may have to honour it.
 */
export function siblingIndex(head: readonly ExtractionResult[]): SiblingIndex {
  const factSubjects = new Map(
    head.flatMap((result) =>
      result.entity.type === "fact" &&
      result.entity.fact_kind === "subject" &&
      result.entity.subject_key !== undefined
        ? [[result.entity.id, result.entity.subject_key] as const]
        : [],
    ),
  );
  const gone = notCurrentRequirements(head);
  const current = new Map<string, ExtractedEntity>();
  const subjects = new Map<string, readonly string[]>();
  const bySubject = new Map<string, string[]>();
  const successors = new Map<string, string[]>();
  for (const result of head) {
    const { entity } = result;
    if (entity.type !== "req") continue;
    const own = subjectsOf(result, factSubjects);
    // A requirement that is not current still has subjects: new code linked
    // to it is judged against the current requirements on them.
    subjects.set(entity.id, own);
    for (const relationship of result.relationships)
      if (relationship.type === "supersedes")
        successors.set(relationship.to, [
          ...(successors.get(relationship.to) ?? []),
          entity.id,
        ]);
    if (gone.has(entity.id)) continue;
    current.set(entity.id, entity);
    for (const subject of own)
      bySubject.set(subject, [...(bySubject.get(subject) ?? []), entity.id]);
  }
  // A superseded requirement is also about what its successors are about.
  for (const [id, own] of [...subjects]) {
    const reached = new Set(own);
    const queue = [...(successors.get(id) ?? [])];
    for (const seen = new Set<string>(); queue.length > 0; ) {
      const next = queue.shift() as string;
      if (seen.has(next)) continue;
      seen.add(next);
      for (const subject of subjects.get(next) ?? []) reached.add(subject);
      queue.push(...(successors.get(next) ?? []));
    }
    subjects.set(id, [...reached]);
  }
  return { current, subjects, bySubject };
}

/**
 * The sibling rules of a new symbol: every other current requirement that
 * shares a subject with a requirement the symbol implements, whatever its
 * code or directory.
 */
export function siblingRulesOf(
  index: SiblingIndex,
  input: { implemented: readonly string[] },
): SiblingRule[] {
  const own = new Set(input.implemented);
  const found = new Map<string, Set<string>>();
  for (const id of input.implemented)
    for (const subject of index.subjects.get(id) ?? []) {
      for (const sibling of index.bySubject.get(subject) ?? []) {
        if (own.has(sibling)) continue;
        found.set(sibling, (found.get(sibling) ?? new Set()).add(subject));
      }
    }
  return [...found]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([id, subjects]) => {
      const entity = index.current.get(id) as ExtractedEntity;
      return {
        id,
        title: entity.title,
        subjects: [...subjects].sort(),
        entity,
      };
    });
}

export type SiblingReviewState =
  | "missing"
  | "statement-changed"
  | "code-changed"
  | "test-not-covering"
  | "moved"
  | "reviewed";

/** How the stored verdict for one sibling and symbol stands now. */
export function siblingReviewState(input: {
  review: SiblingReview | undefined;
  statement: string;
  /** The code now; undefined judges the statement and the test only. */
  codeHash: string | undefined;
  /** Whether the symbol is covered by the test the verdict names. */
  covers: (testId: string) => boolean;
  /**
   * The verdict was found where the symbol used to be (it moved or was
   * renamed): even a verdict that still matches has to be recorded again at
   * the symbol's new place.
   */
  moved?: boolean;
}): SiblingReviewState {
  const { review } = input;
  if (review === undefined) return "missing";
  if (review.statementHash !== firmEditStatementHash(input.statement))
    return "statement-changed";
  if (input.codeHash !== undefined && review.codeHash !== input.codeHash)
    return "code-changed";
  if (review.verdict === "holds" && !input.covers(review.testId as string))
    return "test-not-covering";
  if (input.moved === true) return "moved";
  return "reviewed";
}

/**
 * A reader of the symbols' code hashes in one tree: each file is read and its
 * declarations extracted once, whatever the number of symbols asked for.
 */
export function siblingCodeReader(input: {
  /** A file's text in the change; undefined when absent. */
  readFile: (file: string) => string | undefined;
  /** The declarations of a file's text. */
  declarationsOf: (
    file: string,
    content: string,
  ) => Promise<readonly ExtractedSymbol[]>;
}): (sourceFile: string, symbol: string) => Promise<string> {
  const files = new Map<
    string,
    Promise<{
      content: string | undefined;
      declared: readonly ExtractedSymbol[];
    }>
  >();
  return async (sourceFile, symbol) => {
    let entry = files.get(sourceFile);
    if (entry === undefined) {
      entry = (async () => {
        const content = input.readFile(sourceFile);
        return {
          content,
          declared:
            content === undefined
              ? []
              : await input.declarationsOf(sourceFile, content),
        };
      })();
      files.set(sourceFile, entry);
    }
    const { content, declared } = await entry;
    return siblingCodeHash(content, sourceFile, symbol, declared);
  };
}

export type SiblingRuleGateOptions = {
  /** The knowledge after the change. */
  knowledge: readonly ExtractionResult[];
  /** The knowledge before the change. */
  readBaseKnowledge: () => readonly ExtractionResult[];
  /**
   * The knowledge of each side a merge brings in; what any of them holds is
   * not new in the merge.
   */
  readMergedKnowledge?: () => readonly (readonly ExtractionResult[])[];
  /** Paths the change adds, edits or removes. */
  changedPaths: ReadonlySet<string>;
  /** The files the change renames, by new path (see `renamedFilesOf`). */
  renames?: ReadonlyMap<string, string>;
  /**
   * A file's text where the change starts, and in the change. Both are
   * needed to tell a rename from new code that replaces a linked function.
   */
  readBaseFile?: (file: string) => string | null | undefined;
  readHeadFile?: (file: string) => string | null | undefined;
  /** The declarations of a file's text, to compare a renamed declaration alone. */
  declarationsOf?: (
    file: string,
    content: string,
  ) => Promise<readonly ExtractedSymbol[]>;
  /**
   * The symbol's code hash in the change (see `siblingCodeHash`). Without it
   * a verdict is judged on the requirement and the test only: a range of
   * commits (a pull request) may edit the code after the commit that linked
   * it, which the commit gate already judged.
   */
  codeHash?: (sourceFile: string, symbol: string) => Promise<string>;
  /** A requirement document's text in the change; undefined when absent. */
  readRequirementText: (requirement: ExtractedEntity) => string | undefined;
  /** A verdict file's text, by workspace-relative path; undefined when absent. */
  readReview: (relativePath: string) => string | undefined;
  /**
   * A verdict file's text in the tree the change starts from. A moved symbol's
   * old verdict files are asked about even when the change deletes them.
   */
  readBaseReview?: (relativePath: string) => string | undefined;
  /**
   * The verdict files of the change's tree (workspace-relative paths): those
   * whose requirement or file the change edits are checked against the
   * requirement's current statement.
   */
  listReviews?: () => readonly string[];
  /**
   * Staged merge commits: paths the merge takes unchanged from a merged
   * parent. They are not the merge's own changes, but a requirement or a
   * verdict file among them can stale a verdict only in the combination (one
   * side restated a sibling, the other recorded the verdict), so the merged
   * tree's verdicts are judged against the merged statements.
   */
  mergeInherited?: readonly string[];
  /** Whether the working tree holds edits of the file the change does not. */
  hasUnstagedChanges?: (file: string) => boolean;
};

const REASON: Record<Exclude<SiblingReviewState, "reviewed">, string> = {
  missing: "no verdict recorded",
  "statement-changed": "the requirement changed after the verdict",
  "code-changed": "the code changed after the verdict",
  "test-not-covering": "the test the verdict names no longer covers the symbol",
  moved:
    "the symbol moved or was renamed after the verdict: record it again where it is now",
};

const flat = (text: string): string => text.replace(/\s+/g, " ").trim();

/** How much of a sibling's statement a finding quotes. */
const STATEMENT_CHARS = 300;

const shorten = (text: string): string =>
  text.length > STATEMENT_CHARS
    ? `${text.slice(0, STATEMENT_CHARS - 1)}…`
    : text;

/**
 * One blocking diagnostic per symbol the change links to a requirement and
 * that has a sibling rule without a current verdict: the siblings are listed
 * with what each says, and the finding carries the exact
 * `kb_review_firm_edit` call that records them.
 */
export async function createSiblingRuleDiagnostics(
  options: SiblingRuleGateOptions,
): Promise<KibiImpactDiagnostic[]> {
  const head = options.knowledge;
  const base = withMergedSides(
    options.readBaseKnowledge(),
    options.readMergedKnowledge?.() ?? [],
  );
  type Mode = "new" | "edited" | "statement";
  type Entry = {
    mode: Mode;
    sourceFile: string;
    symbol: string;
    links: NewSymbolLink[];
  };
  // A symbol re-created under a new id with the code of the one it replaces.
  const renamed = await confirmedRenames({
    base,
    head,
    renames: options.renames,
    readBaseFile: options.readBaseFile,
    readHeadFile: options.readHeadFile,
    declarationsOf: options.declarationsOf,
  });
  const entries = new Map<string, Entry>();
  for (const link of newImplementsLinks(base, head, renamed)) {
    const entry = entries.get(link.symbolId) ?? {
      mode: "new" as Mode,
      sourceFile: link.sourceFile,
      symbol: link.symbol,
      links: [],
    };
    entry.links.push(link);
    entries.set(link.symbolId, entry);
  }
  const live = head.filter(
    (result) =>
      result.entity.type === "symbol" &&
      !isRetiredStatus(result.entity.status as string | undefined),
  );
  // A symbol whose file the change edits is asked again about the siblings
  // it already has a verdict for: the verdict was given for the code before
  // the edit. Only where the code is judged (not in a range of commits).
  if (options.codeHash !== undefined)
    for (const result of live)
      if (
        !entries.has(result.entity.id) &&
        options.changedPaths.has(sourceFileOf(result)) &&
        implementedBy(result).length > 0
      )
        entries.set(result.entity.id, {
          mode: "edited",
          sourceFile: sourceFileOf(result),
          symbol: result.entity.title,
          links: [],
        });
  // Where each symbol was before the change: a verdict is filed under the
  // symbol's file and name, so a move or a rename leaves it there.
  const before = new Map(
    base
      .filter((result) => result.entity.type === "symbol")
      .map((result) => [
        result.entity.id,
        { sourceFile: sourceFileOf(result), symbol: result.entity.title },
      ]),
  );
  const index = siblingIndex(head);
  // A verdict on a requirement whose statement the change edits, or a
  // verdict the change adds against an older statement, is asked again.
  const requirementSources = new Set(
    [...index.current.values()].map((entity) => entity.source),
  );
  // Only a change to a requirement or to a verdict can stale one, so the
  // tree's verdict files are listed only then.
  const statementPaths = new Set([
    ...options.changedPaths,
    ...(options.mergeInherited ?? []),
  ]);
  const touched = [...statementPaths].some(
    (file) =>
      requirementSources.has(file) ||
      file.startsWith(`${SIBLING_REVIEWS_DIR}/`),
  );
  for (const file of touched ? (options.listReviews?.() ?? []) : []) {
    const requirementId = file.split("/")[2];
    const requirement = index.current.get(requirementId as string);
    if (
      requirement === undefined ||
      !(statementPaths.has(file) || statementPaths.has(requirement.source))
    )
      continue;
    const review = parseSiblingReview(options.readReview(file));
    const owner = live.find(
      (result) =>
        result.entity.title === review?.symbol &&
        sourceFileOf(result) === review.sourceFile,
    );
    if (
      review === undefined ||
      owner === undefined ||
      review.statementHash ===
        firmEditStatementHash(
          requirementStatement(
            requirement,
            options.readRequirementText(requirement),
          ),
        )
    )
      continue;
    if (!entries.has(owner.entity.id))
      entries.set(owner.entity.id, {
        mode: "statement",
        sourceFile: review.sourceFile,
        symbol: review.symbol,
        links: [],
      });
  }
  if (entries.size === 0) return [];
  // A retired symbol the change adds or revives is judged like any new code.
  const symbols = new Map(
    head
      .filter((result) => result.entity.type === "symbol")
      .map((result) => [result.entity.id, result]),
  );
  const tests = new Set(
    head
      .filter((result) => result.entity.type === "test")
      .map((result) => result.entity.id),
  );
  const diagnostics: KibiImpactDiagnostic[] = [];
  for (const [symbolId, entry] of [...entries].sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    const record = symbols.get(symbolId) as ExtractionResult;
    const first = {
      sourceFile: entry.sourceFile,
      symbol: entry.symbol,
    };
    const previous = before.get(renamed.get(symbolId)?.previousId ?? symbolId);
    const moved =
      previous !== undefined &&
      (previous.sourceFile !== first.sourceFile ||
        previous.symbol !== first.symbol);
    const reviewOf = (
      siblingId: string,
    ): { review: SiblingReview; moved: boolean } | undefined => {
      const read = (
        file: string,
        symbol: string,
        reader: (relativePath: string) => string | undefined,
      ) => {
        const path = siblingReviewPath(siblingId, file, symbol);
        return parseSiblingReview(
          path === undefined ? undefined : reader(path),
        );
      };
      const here = read(first.sourceFile, first.symbol, options.readReview);
      if (here !== undefined) return { review: here, moved: false };
      const old =
        moved && previous !== undefined
          ? (read(previous.sourceFile, previous.symbol, options.readReview) ??
            (options.readBaseReview === undefined
              ? undefined
              : read(
                  previous.sourceFile,
                  previous.symbol,
                  options.readBaseReview,
                )))
          : undefined;
      return old === undefined ? undefined : { review: old, moved: true };
    };
    const siblings = siblingRulesOf(index, {
      implemented: implementedBy(record),
    }).filter(
      (sibling) => entry.mode === "new" || reviewOf(sibling.id) !== undefined,
    );
    if (siblings.length === 0) continue;
    // The code is judged for new and edited code; a symbol asked only
    // because a statement changed keeps the code it was reviewed with.
    const judgeCode = entry.mode !== "statement" || moved;
    const covered = new Set(
      record.relationships
        .filter((relationship) => relationship.type === "covered_by")
        .map((relationship) => relationship.to),
    );
    const codeHash = judgeCode
      ? await options.codeHash?.(first.sourceFile, first.symbol)
      : undefined;
    const open = siblings.flatMap((sibling) => {
      const statement = requirementStatement(
        sibling.entity,
        options.readRequirementText(sibling.entity),
      );
      const found = reviewOf(sibling.id);
      const state = siblingReviewState({
        review: found?.review,
        moved: found?.moved === true,
        statement,
        codeHash,
        covers: (testId) => tests.has(testId) && covered.has(testId),
      });
      return state === "reviewed" ? [] : [{ sibling, statement, state }];
    });
    if (open.length === 0) continue;
    const unstaged = options.hasUnstagedChanges?.(first.sourceFile) === true;
    const reviews = open.map(({ sibling }) => ({
      requirementId: sibling.id,
      sourceFile: first.sourceFile,
      symbol: first.symbol,
      verdict: "",
      note: "",
    }));
    const reviewInput = unstaged ? { reviews, staged: true } : { reviews };
    const implemented =
      entry.links.length > 0
        ? entry.links.map((link) => link.requirementId)
        : implementedBy(record);
    const listed = open
      .map(
        ({ sibling, statement, state }) =>
          `${sibling.id} on ${sibling.subjects.join(", ")} (${REASON[state as Exclude<SiblingReviewState, "reviewed">]}): ${shorten(flat(statement)).replace(/[.!?]+$/, "")}`,
      )
      .join("; ");
    diagnostics.push({
      id: "sibling_rule_unreviewed",
      severity: "error",
      blocking: true,
      category: "requirement",
      entityId: symbolId,
      files: [first.sourceFile],
      docs: ["docs/entity-schema.md"],
      message: `The change ${entry.mode === "new" ? `links ${first.symbol} in ${first.sourceFile} to` : entry.mode === "edited" ? `edits ${first.symbol} in ${first.sourceFile}, which implements` : `edits a requirement with a verdict for ${first.symbol} in ${first.sourceFile}, which implements`} ${implemented.join(", ")}, and ${open.length === 1 ? "another current requirement is" : `${open.length} other current requirements are`} on the same subject without a verdict for this code: ${listed}.`,
      suggestion: `For each requirement listed, decide whether ${first.symbol} has to honour it. If it does, set verdict "sibling_holds" and testId to a test that covers ${first.symbol} (a covered_by link from the symbol to the test), and a note on how the code keeps the rule. If it does not, set verdict "sibling_not_applicable" and a note of at least ${SIBLING_REASON_MIN_WORDS} words saying why. Send it to kb_review_firm_edit (without MCP: pipe it to kibi review-firm-edit --input -), then stage the files it writes under ${SIBLING_REVIEWS_DIR}: ${JSON.stringify(reviewInput)}. If the code breaks a rule, fix the code or ask the person; do not record "sibling_holds" for it. A verdict is the agent's judgment, not the person's approval, and it stops matching when the requirement or the code changes.`,
      evidence: {
        symbol: first.symbol,
        implements: implemented,
        siblings: open.map(({ sibling, statement, state }) => ({
          requirement: sibling.id,
          subjects: sibling.subjects,
          statement: flat(statement),
          state,
        })),
        reviewInput,
        nextActions: [
          {
            operation: "kb_review_firm_edit",
            input: reviewInput,
            reason: `Record a verdict for ${first.symbol} against each sibling rule: sibling_holds with testId and a note, or sibling_not_applicable with a note of at least ${SIBLING_REASON_MIN_WORDS} words.`,
            required: true,
          },
        ],
      },
    });
  }
  return diagnostics;
}
