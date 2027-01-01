import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { FIRM_EDIT_REMOVED_CODE_HASH } from "@getkibi/agent-core/firm-edit-review";
import { firmEditStatementHash } from "@getkibi/agent-core/firm-edit-review";
import { isRetiredStatus } from "@getkibi/agent-core/snippets";
import type { ExtractionResult } from "../../extractors/markdown.js";
import type { schemaObjectCode } from "../../schema-objects/object-code.js";
import { readBlobsInBatches } from "../../traceability/git-change-snapshot.js";
import {
  readSnapshotKnowledge,
  readWorkspaceKnowledge,
} from "../../traceability/snapshot-knowledge.js";
import type { ExtractedSymbol } from "../../traceability/symbol-extract.js";
import {
  normalizeRepoRelativePath,
  resolveWorkspaceSourceAbsolute,
} from "../../utils/repo-relative-path.js";
import { requirementStatement } from "../impact/firm-edit-gate.js";
import {
  SIBLING_REASON_MIN_WORDS,
  SIBLING_REVIEW_VERSION,
  type SiblingReview,
  type SiblingVerdict,
  parseSiblingReview,
  previousSymbolRecord,
  serializeSiblingReview,
  siblingCodeHash,
  siblingIndex,
  siblingReviewPath,
  siblingRulesOf,
} from "../impact/sibling-rules.js";
import { placeholder } from "./input-recovery.js";

/**
 * Sibling-rule verdicts, recorded through `kb_review_firm_edit` (CLI
 * `kibi review-firm-edit`): for a symbol the commit links to a requirement,
 * the verdict that another current requirement on the same subject holds for
 * its code (`sibling_holds`, with a test that covers the symbol) or does not
 * apply (`sibling_not_applicable`, with a reason). The commit gate
 * (`createSiblingRuleDiagnostics`) lists the siblings and reads the files
 * this writes.
 */

/** The verdict names a review entry uses for a sibling-rule verdict. */
export const SIBLING_ENTRY_VERDICTS = {
  sibling_holds: "holds",
  sibling_not_applicable: "not_applicable",
} as const satisfies Record<string, SiblingVerdict>;

export type SiblingReviewEntry = {
  requirementId: string;
  sourceFile: string;
  symbol: string;
  verdict: keyof typeof SIBLING_ENTRY_VERDICTS;
  note: string;
  testId?: string;
};

/** Whether a review entry is a sibling-rule verdict. */
export function isSiblingReviewEntry(entry: {
  verdict: string;
}): entry is SiblingReviewEntry {
  return Object.hasOwn(SIBLING_ENTRY_VERDICTS, entry.verdict);
}

export type SiblingReviewDeps = {
  /** The symbols of a workspace file. */
  symbolsOf: (
    workspaceRoot: string,
    sourceFile: string,
    content: string,
  ) => Promise<readonly ExtractedSymbol[]>;
  /** A file's text in the Git index; undefined when it is not there. */
  readStaged: (
    workspaceRoot: string,
    relativePath: string,
  ) => string | undefined;
  /**
   * The authored knowledge the verdict is judged against: the Git index's
   * when `staged`, else the working tree's. Throws when it cannot be read.
   */
  knowledge: (workspaceRoot: string, staged: boolean) => ExtractionResult[];
  /** The authored knowledge the change starts from (HEAD); empty without one. */
  baseKnowledge: (workspaceRoot: string) => readonly ExtractionResult[];
  /**
   * The files the change renames, by new path (see `readReviewRenames`), so a
   * symbol re-created in a renamed file is found where it was.
   */
  renames?:
    | ((workspaceRoot: string, staged: boolean) => ReadonlyMap<string, string>)
    | undefined;
  /** The definition hash of a schema object a record names. */
  schemaObject?: typeof schemaObjectCode | undefined;
};

/** The files a change renames: the index's against HEAD, else the working tree's. */
export function readReviewRenames(
  workspaceRoot: string,
  staged: boolean,
): ReadonlyMap<string, string> {
  try {
    const listed = execFileSync(
      "git",
      [
        "diff",
        ...(staged ? ["--cached"] : ["HEAD"]),
        "-M",
        "--name-status",
        "-z",
      ],
      {
        cwd: workspaceRoot,
        maxBuffer: 64 * 1024 * 1024,
        stdio: ["ignore", "pipe", "ignore"],
      },
    )
      .toString("utf8")
      .split("\u0000");
    const renamed = new Map<string, string>();
    // `-z` lists a status, then one path (two for a rename or a copy).
    for (let at = 0; at < listed.length - 1; ) {
      const paired = /^[RC]/.test(listed[at] as string);
      if (listed[at]?.startsWith("R"))
        renamed.set(listed[at + 2] as string, listed[at + 1] as string);
      at += paired ? 3 : 2;
    }
    return renamed;
  } catch {
    // Without a HEAD there is nothing to rename from.
    return new Map();
  }
}

function readIndexKnowledge(workspaceRoot: string): ExtractionResult[] {
  const git = (args: readonly string[]): Buffer =>
    execFileSync("git", args, {
      cwd: workspaceRoot,
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
    });
  return readSnapshotKnowledge(
    git,
    git(["write-tree"]).toString("utf8").trim(),
    (oids) => readBlobsInBatches(workspaceRoot, oids),
  );
}

/** The knowledge the sibling verdicts are judged against, as the route reads it. */
export function readReviewKnowledge(
  workspaceRoot: string,
  staged: boolean,
): ExtractionResult[] {
  return staged
    ? readIndexKnowledge(workspaceRoot)
    : readWorkspaceKnowledge(workspaceRoot);
}

/** Why a sibling-rule verdict was refused, for the refusal telemetry. */
export const SIBLING_REVIEW_ISSUE = {
  rule: "sibling_review_invalid",
  field: "reviews",
};

/** What a retry puts in a field only the caller can supply. */
export const SIBLING_PLACEHOLDERS = {
  testId: "a TEST id the symbol is covered_by",
  note: "how the code keeps the rule, or why it does not apply",
} as const;

/**
 * What the retry of a refused sibling review puts in place of what was sent,
 * where only the caller can choose the value.
 */
export type SiblingFix = Readonly<
  Partial<
    Record<
      "requirementId" | "sourceFile" | "symbol" | "verdict" | "note" | "testId",
      string
    >
  >
>;

/** One refused sibling review, with what its retry asks the caller for. */
export class SiblingRefusal extends Error {
  constructor(
    message: string,
    readonly fix: SiblingFix,
  ) {
    super(message);
  }
}

function refuse(message: string, fix: SiblingFix): never {
  throw new SiblingRefusal(message, fix);
}

export type PlannedSiblingReview = {
  path: string;
  review: SiblingReview & { deletedVerdictFiles?: string[] };
  /**
   * The verdict file of the same requirement under the name and file the
   * recorded symbol had before it moved or was renamed (found by its id):
   * this verdict replaces it.
   */
  orphans: string[];
};

/**
 * The verdict file of one requirement that the symbol being recorded left
 * behind: the symbol is found by its id in the knowledge the change starts
 * from, as the commit gate finds it, and the file is the one filed under the
 * name and file it had there when it has since moved or been renamed. Another
 * symbol's verdicts are never touched, even one with the same name, so the
 * gate still asks about them.
 */
function orphanedVerdicts(
  workspaceRoot: string,
  requirementId: string,
  knowledge: readonly ExtractionResult[],
  base: readonly ExtractionResult[],
  symbolId: string,
  keep: string,
  renames: ReadonlyMap<string, string>,
): string[] {
  // A symbol re-created under a new id (a rename recorded with a fresh
  // record) left its verdicts under its predecessor's name.
  const previous = previousSymbolRecord(base, knowledge, symbolId, renames);
  if (previous === undefined) return [];
  const file = siblingReviewPath(
    requirementId,
    previous.sourceFile ?? previous.entity.source,
    previous.entity.title,
  );
  if (file === undefined || file === keep) return [];
  const review = parseSiblingReview(readText(path.join(workspaceRoot, file)));
  // A symbol now at the old place owns the file there.
  const occupied = knowledge.some(
    (result) =>
      result.entity.type === "symbol" &&
      !isRetiredStatus(result.entity.status as string | undefined) &&
      result.entity.title === previous.entity.title &&
      (result.sourceFile ?? result.entity.source) ===
        (previous.sourceFile ?? previous.entity.source),
  );
  return review === undefined || occupied ? [] : [file];
}

function readText(absolute: string): string | undefined {
  try {
    return readFileSync(absolute, "utf8");
  } catch {
    // A missing or unreadable file has no text.
  }
  return undefined;
}

const wordCount = (text: string): number =>
  text.trim().split(/\s+/).filter(Boolean).length;

/**
 * One sibling-rule verdict, checked and ready to write. It refuses a
 * requirement that is not a sibling rule of the symbol, a symbol the
 * knowledge does not link to a requirement, a `sibling_holds` whose test the
 * symbol is not covered by, and a `sibling_not_applicable` with a short reason.
 */
export async function planSiblingReview(
  entry: SiblingReviewEntry,
  workspaceRoot: string,
  deps: SiblingReviewDeps,
  recordedAt: string,
  staged: boolean,
): Promise<PlannedSiblingReview> {
  const requirementId = entry.requirementId.trim();
  const name = entry.symbol.trim();
  const outside = () =>
    refuse(`${entry.sourceFile} is not a file inside the workspace.`, {
      sourceFile: placeholder("a file inside the workspace"),
    });
  const sourceFile =
    normalizeRepoRelativePath(workspaceRoot, entry.sourceFile) ?? outside();
  const absolute =
    resolveWorkspaceSourceAbsolute(workspaceRoot, sourceFile) ?? outside();
  const note = entry.note.trim();
  if (note === "")
    refuse(
      `The sibling-rule verdict of ${name} for ${requirementId} needs a note: how the code keeps the rule, or why it does not apply.`,
      { note: placeholder(SIBLING_PLACEHOLDERS.note) },
    );
  if (
    entry.verdict === "sibling_not_applicable" &&
    wordCount(note) < SIBLING_REASON_MIN_WORDS
  )
    refuse(
      `The note of a sibling_not_applicable verdict of ${name} for ${requirementId} must give the reason in at least ${SIBLING_REASON_MIN_WORDS} words; "${note}" does not say why the rule does not apply to this code.`,
      {
        note: placeholder(
          `why the rule does not apply, in at least ${SIBLING_REASON_MIN_WORDS} words`,
        ),
      },
    );
  const knowledge = deps.knowledge(workspaceRoot, staged);
  // The requirement and its document come from the knowledge, as the commit
  // gate reads them, whatever the document's file name or folder.
  const requirement = knowledge.find(
    (result) =>
      result.entity.type === "req" && result.entity.id === requirementId,
  )?.entity;
  if (requirement === undefined)
    refuse(`${requirementId} is not a requirement in the knowledge base.`, {
      requirementId: placeholder(`the REQ id of a sibling rule of ${name}`),
    });
  const record = knowledge.find(
    (result) =>
      result.entity.type === "symbol" &&
      result.entity.title === name &&
      (result.sourceFile ?? result.entity.source) === sourceFile &&
      !isRetiredStatus(result.entity.status as string | undefined),
  );
  const implemented = [
    ...new Set(
      (record?.relationships ?? [])
        .filter(
          (relationship) =>
            relationship.type === "implements" &&
            relationship.to.startsWith("REQ-"),
        )
        .map((relationship) => relationship.to),
    ),
  ];
  if (record === undefined || implemented.length === 0)
    refuse(
      `${name} in ${sourceFile} is not a symbol record that implements a requirement, so it has no sibling rules. Link it first (kb_upsert a symbol with an implements link).`,
      {
        symbol: placeholder(
          "a declaration of the file that implements a requirement",
        ),
      },
    );
  const siblings = siblingRulesOf(siblingIndex(knowledge), {
    implemented,
  });
  if (!siblings.some((sibling) => sibling.id === requirementId)) {
    const siblingIds = siblings.map((sibling) => sibling.id);
    const message = `${requirementId} is not a sibling rule of ${name}: ${
      siblingIds.length === 0
        ? `no other current requirement shares a subject with ${implemented.join(", ")}. sibling_holds and sibling_not_applicable apply only to sibling-rule findings (requirements sharing a subject fact with what ${name} implements); send no sibling review for ${name} (for a firm-edit review, use keeps, changes, or contradicted).`
        : `the siblings are ${siblingIds.join(", ")}.`
    }`;
    // With no sibling to choose, the review left to send is a firm edit's.
    const choices = siblingIds.length > 0 ? siblingIds : implemented;
    refuse(message, {
      requirementId: placeholder(`one of ${choices.slice(0, 8).join(", ")}`),
      ...(siblingIds.length > 0
        ? {}
        : { verdict: placeholder("keeps | changes | contradicted") }),
    });
  }
  const testId = entry.testId?.trim();
  if (entry.verdict === "sibling_holds") {
    if (!testId)
      refuse(
        `A sibling_holds verdict of ${name} for ${requirementId} needs testId: a test that covers ${name} (${placeholder(SIBLING_PLACEHOLDERS.testId)}).`,
        { testId: placeholder(SIBLING_PLACEHOLDERS.testId) },
      );
    const exists = knowledge.some(
      (result) => result.entity.type === "test" && result.entity.id === testId,
    );
    const covers = record.relationships.some(
      (relationship) =>
        relationship.type === "covered_by" && relationship.to === testId,
    );
    if (!exists || !covers)
      refuse(
        exists
          ? `${testId} does not cover ${name}: the symbol has no covered_by link to it. Link the test (kb_upsert covered_by from the symbol) or name a test that covers the code.`
          : `${testId} is not a test in the knowledge base.`,
        { testId: placeholder(SIBLING_PLACEHOLDERS.testId) },
      );
  }
  const content = staged
    ? deps.readStaged(workspaceRoot, sourceFile)
    : readText(absolute);
  if (
    content !== undefined &&
    (content.includes("\u0000") || content.includes("\uFFFD"))
  )
    refuse(
      `${sourceFile} is binary or not UTF-8 text, so Kibi cannot read the code in it.`,
      { sourceFile: placeholder("a file of UTF-8 text") },
    );
  const requirementPath = requirement.source;
  const statement = requirementStatement(
    requirement,
    staged
      ? deps.readStaged(workspaceRoot, requirementPath)
      : readText(path.join(workspaceRoot, requirementPath)),
  );
  const declared =
    content === undefined
      ? []
      : await deps.symbolsOf(workspaceRoot, sourceFile, content);
  // A requirement id always yields a path.
  const reviewPath = siblingReviewPath(
    requirementId,
    sourceFile,
    name,
  ) as string;
  const orphans = orphanedVerdicts(
    workspaceRoot,
    requirementId,
    knowledge,
    deps.baseKnowledge(workspaceRoot),
    record.entity.id,
    reviewPath,
    deps.renames?.(workspaceRoot, staged) ?? new Map(),
  );
  const object = await deps.schemaObject?.(
    workspaceRoot,
    sourceFile,
    name,
    staged,
  );
  if (typeof object === "string")
    refuse(`${name} in ${sourceFile} cannot be reviewed: ${object}`, {});
  return {
    path: reviewPath,
    orphans,
    review: {
      version: SIBLING_REVIEW_VERSION,
      requirementId,
      sourceFile,
      symbol: name,
      verdict: SIBLING_ENTRY_VERDICTS[entry.verdict],
      ...(entry.verdict === "sibling_holds"
        ? { testId: testId as string }
        : {}),
      note,
      statementHash: firmEditStatementHash(statement),
      codeHash:
        object === undefined
          ? siblingCodeHash(content, sourceFile, name, declared)
          : (object.hash ?? FIRM_EDIT_REMOVED_CODE_HASH),
      recordedAt,
      // The route reports it in the receipt: a deleted file is never silent.
      ...(orphans.length === 0 ? {} : { deletedVerdictFiles: orphans }),
    },
  };
}

/** Writes a planned verdict, replacing any earlier one for the same pair. */
export function writeSiblingReview(
  workspaceRoot: string,
  planned: PlannedSiblingReview,
): void {
  const absolute = path.join(workspaceRoot, planned.path);
  mkdirSync(path.dirname(absolute), { recursive: true });
  const temporary = `${absolute}.${process.pid}.tmp`;
  writeFileSync(temporary, serializeSiblingReview(planned.review));
  renameSync(temporary, absolute);
  for (const orphan of planned.orphans)
    rmSync(path.join(workspaceRoot, orphan), { force: true });
}
