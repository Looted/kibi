/**
 * Requirement signoff views. A person signs off requirements at two moments:
 * mid-work, when the agent asks them to confirm rules before recording them
 * (questions), and at the end of the work, before the commit (summary). Both
 * views are one JSON document that every host renders: the CLI prints it as a
 * fenced Markdown block or a self-contained HTML page, and editor plugins read
 * the copies written to `.kb/briefs/signoff/` (latest.json, latest.md and
 * latest.html; `.kb/briefs/` is git-ignored and never synced).
 */

export const SIGNOFF_VERSION = "kibi.signoff.v1";

/** The fence info strings host renderers key on. */
export const SIGNOFF_FENCES = {
  summary: "kibi-signoff",
  questions: "kibi-questions",
} as const;

/** Where the latest signoff view is written, relative to the workspace. */
export const SIGNOFF_BRIEF_DIR = ".kb/briefs/signoff";
export const SIGNOFF_LATEST_JSON = `${SIGNOFF_BRIEF_DIR}/latest.json`;
/** The latest view's Markdown body (no fence), for plain-text host views. */
export const SIGNOFF_LATEST_MARKDOWN = `${SIGNOFF_BRIEF_DIR}/latest.md`;
/** The latest view as a self-contained page, for browsers and webviews. */
export const SIGNOFF_LATEST_HTML = `${SIGNOFF_BRIEF_DIR}/latest.html`;

export type SignoffFirmness = "firm" | "default" | "exploratory";

/** How a requirement entered the change. */
export type SignoffChange = "new" | "changed" | "affected" | "retired";

export type SignoffStatementRef = Readonly<{
  id: string;
  title: string;
  statement: string;
  firmness?: SignoffFirmness;
  /**
   * On a conflicting requirement: the commit that introduced the current
   * behaviour of the code implementing it, as `file: abc1234 "subject"`.
   */
  codeOrigin?: string;
}>;

export type SignoffProof = Readonly<{
  /** Coverage proof status: tested, missing, unresolved or not_applicable. */
  status: string;
  /** The earliest unmet proof gate, or "tested". */
  gate: string;
  testCount: number;
  /**
   * How strong the evidence is: proved, tested, asserted (a person stands
   * behind it, nothing current checks it) or unverified.
   */
  evidenceLevel?: string;
  /**
   * The weakest level the requirement accepts (required_evidence, or tested
   * for a firm requirement), where it comes from, and whether it is met.
   */
  evidenceFloor?: SignoffEvidenceFloor;
  contradictions: readonly string[];
  /** Certificates or claim bindings that no longer re-check, one line each. */
  certificateRejections?: readonly string[];
}>;

export type SignoffEvidenceFloor = Readonly<{
  required: string;
  /** explicit (required_evidence) or firmness (the firm default). */
  source: string;
  /** met, below or pending_reproof. */
  status: string;
}>;

export type SignoffRequirement = Readonly<{
  id: string;
  title: string;
  change: SignoffChange;
  status: string;
  statement: string;
  /** The statement at the base commit, when the change rewrote it. */
  previousStatement?: string;
  firmness?: SignoffFirmness;
  originKind?: string;
  originRef?: string;
  approvedBy?: string;
  supersedes: readonly SignoffStatementRef[];
  scenarios: readonly Readonly<{ id: string; title: string }>[];
  /** Changed code symbols that implement it (affected requirements). */
  symbols: readonly string[];
  /**
   * Firm-edit receipts the change records for it: the agent's verdict on
   * its edit of this firm requirement's code, never the person's approval.
   */
  firmEditReviews?: readonly SignoffFirmEditReview[];
  proof?: SignoffProof;
  source: string;
}>;

export type SignoffFirmEditReview = Readonly<{
  symbol: string;
  sourceFile: string;
  verdict: "keeps" | "changes";
  note: string;
  requestQuote?: string;
}>;

/** How a firm-edit receipt reads to the person signing off. */
export function firmEditReviewLabel(review: SignoffFirmEditReview): string {
  const verdict =
    review.verdict === "keeps" ? "keeps the rule" : "changes the rule";
  return `${review.symbol} in ${review.sourceFile}: the agent judged that the change ${verdict} (${review.note}); judged by the agent, not approved by you`;
}

/** The project's Kibi level, as the view shows it. */
export type SignoffLevel = Readonly<{
  /** remember or test. */
  level: string;
  /**
   * Where it is recorded ("kibi.level in package.json" or "level in
   * .kb/setup.json"), or "the default" when the project sets none.
   */
  setting: string;
  /** The level at the base commit, when the reviewed change moves it. */
  previous?: string;
}>;

/** The person's recorded answer to a decision, in their own words. */
export type SignoffApproval = Readonly<{
  approvedBy: string;
  ref: string;
  recordedAt: string;
}>;

/**
 * A change in the reviewed range that only the person decides: a new Kibi
 * level, or a requirement whose evidence floor is lower than it was. It
 * carries the person's approval once one is recorded; until then the commit
 * gate blocks the change.
 */
export type SignoffDecision = (
  | Readonly<{ kind: "level"; from: string; to: string; setting: string }>
  | Readonly<{
      kind: "evidence";
      requirementId: string;
      title: string;
      from: string;
      to: string;
    }>
) &
  Readonly<{ approval?: SignoffApproval }>;

/** One line naming the project's level, and the level it moves from. */
export function levelLabel(level: SignoffLevel): string {
  const moved =
    level.previous !== undefined && level.previous !== level.level
      ? `, was ${level.previous}`
      : "";
  return `Kibi level: ${level.level} (${level.setting}${moved})`;
}

/** How a decision reads to the person signing off. */
export function decisionLabel(decision: SignoffDecision): string {
  const text =
    decision.kind === "level"
      ? `The change moves the Kibi level from ${decision.from} to ${decision.to} (${decision.setting}). ${
          decision.to === "remember"
            ? "At remember, Kibi stops asking for the scenarios, tests and proofs that show each requirement holds."
            : "At test, Kibi asks for the scenarios and linked tests that show each requirement holds, and blocks commits that leave them out."
        } Keep it only if you chose this level.`
      : `The change lowers the evidence ${decision.requirementId} (${decision.title}) must reach from ${decision.from} to ${decision.to}, so kibi check stops asking for the evidence it asked for before. Keep it only if you agree the requirement needs less evidence.`;
  return `${text} ${decisionStatus(decision)}`;
}

/** Whether the person has approved a decision, in their own words, or it waits. */
export function decisionStatus(decision: SignoffDecision): string {
  return decision.approval === undefined
    ? "Waiting for your answer: until you approve it, kibi check --staged blocks the commit, or, where it is recorded as an assumption, no pull request opens."
    : `Approved by ${decision.approval.approvedBy}: "${decision.approval.ref}"`;
}

/** An implemented requirement no person approved within the grace period. */
export type SignoffUnapproved = Readonly<{
  requirement: string;
  title: string;
  symbols: readonly string[];
}>;

/** One line for an unapproved requirement. */
export function unapprovedLabel(row: SignoffUnapproved): string {
  const shown = row.symbols.slice(0, 4).join(", ");
  const more =
    row.symbols.length > 4 ? ` (+${row.symbols.length - 4} more)` : "";
  return `${row.requirement} (${row.title}), implemented by ${shown}${more}`;
}

/** A choice the agent made that waits for the person. */
export type SignoffAssumption = Readonly<{
  requirement: string;
  question: string;
  recommendation: string;
  /** The side the agent took, in words; absent for kinds without sides. */
  took?: string;
  /** `symbol in file`, when the assumption is about code. */
  code?: string;
  /** The commit behind that code. */
  behaviourCommit?: string;
  /** How to accept it. */
  confirm: string;
  /** How to undo its work. */
  reverse: string;
}>;

/** Code the agent recorded as contradicting a firm requirement. */
export type SignoffContradiction = Readonly<{
  requirement: string;
  /** `symbol in file` of the contradicting code. */
  code: string;
  /** What in that code contradicts which part of the statement. */
  note: string;
  /** The commit behind that code, when Git says. */
  behaviourCommit?: string;
  /** What the agent asks the person, when it recorded a question. */
  question?: string;
  /** How the person settles it. */
  confirm: string;
}>;

export type SignoffSummary = Readonly<{
  version: typeof SIGNOFF_VERSION;
  kind: "summary";
  scope: "staged" | "working";
  generatedAt: string;
  branch?: string;
  level: SignoffLevel;
  /** The open assumptions, listed before anything else; absent with none. */
  assumptions?: readonly SignoffAssumption[];
  /**
   * The open code contradictions no assumption covers, listed right after
   * the assumptions; absent with none.
   */
  contradictions?: readonly SignoffContradiction[];
  /**
   * The must requirements an agent wrote that code implements and no person
   * approved within the grace period; absent with none.
   */
  unapproved?: readonly SignoffUnapproved[];
  /** Changes only the person decides, in the order the view lists them. */
  decisions: readonly SignoffDecision[];
  requirements: readonly SignoffRequirement[];
  /** Parts of the view Kibi could not compute, in plain words. */
  notes: readonly string[];
}>;

/** One decision the agent asks the person to confirm. */
export type SignoffQuestionInput = Readonly<{
  /** Existing or proposed requirement id. */
  id?: string;
  title?: string;
  /** The rule as it would be recorded. */
  statement: string;
  /** The person's words that would go in origin.ref. */
  quote?: string;
  firmness?: SignoffFirmness;
  /** Files or symbols the rule governs. */
  governs?: readonly string[];
  /** Recorded requirements the rule conflicts with. */
  conflictsWith?: readonly string[];
  /** What the agent asks, when it is more than "record this?". */
  question?: string;
  /** The person's answer, once given. */
  answer?: string;
}>;

export type SignoffQuestion = SignoffQuestionInput &
  Readonly<{
    number: number;
    /** The recorded requirement this question would change. */
    current?: SignoffStatementRef;
    conflicts: readonly SignoffStatementRef[];
  }>;

export type SignoffQuestions = Readonly<{
  version: typeof SIGNOFF_VERSION;
  kind: "questions";
  generatedAt: string;
  level: SignoffLevel;
  questions: readonly SignoffQuestion[];
  notes: readonly string[];
}>;

export type SignoffView = SignoffSummary | SignoffQuestions;

export const SIGNOFF_CHANGE_LABELS: Readonly<Record<SignoffChange, string>> = {
  new: "New",
  changed: "Changed",
  affected: "Affected by the code change (statement unchanged)",
  retired: "Superseded or retired",
};

export const SIGNOFF_GATE_LABELS: Readonly<Record<string, string>> = {
  semantic: "semantic model incomplete",
  scenario: "no scenario yet",
  implementation: "no owning code yet",
  e2e: "no end-to-end test yet",
  evidence: "end-to-end evidence not current",
  tested: "tested",
};

/** A short proof label for one requirement. */
export function proofLabel(proof: SignoffProof | undefined): string {
  if (proof === undefined) return "not checked";
  if (proof.status === "not_applicable") return "not applicable";
  const gate = SIGNOFF_GATE_LABELS[proof.gate] ?? proof.gate;
  const tests = `${proof.testCount} ${proof.testCount === 1 ? "test" : "tests"}`;
  const label = `${gate}, ${tests}`;
  const evidence =
    proof.evidenceLevel === undefined || proof.evidenceLevel === "tested"
      ? label
      : `${label}; evidence ${proof.evidenceLevel}`;
  const floor = floorLabel(proof.evidenceFloor);
  return floor === undefined ? evidence : `${evidence}; ${floor}`;
}

/**
 * The evidence floor as a reviewer reads it. A floor set by
 * required_evidence says so, since lowering it is a decision the person
 * approving the requirement is also accepting.
 */
export function floorLabel(
  floor: SignoffEvidenceFloor | undefined,
): string | undefined {
  if (floor === undefined || floor.required === "unverified") return undefined;
  const status =
    floor.status === "pending_reproof"
      ? "pending re-proof"
      : floor.status === "met"
        ? "met"
        : "below";
  const origin = floor.source === "explicit" ? " set by required_evidence" : "";
  return `floor ${floor.required}${origin} (${status})`;
}

/** Whether a question still waits for the person. */
export function questionOpen(question: SignoffQuestionInput): boolean {
  return (question.answer ?? "").trim() === "";
}

/** The kind of decision a question asks for. */
export function questionKind(question: SignoffQuestion): string {
  if (question.current) return `Change ${question.current.id}`;
  if (question.conflicts.length > 0) return "Conflict with a recorded rule";
  return "New rule";
}

/** One sentence of a rewritten statement and how the rewrite changed it. */
export type StatementSentence = Readonly<{
  text: string;
  change: "kept" | "added" | "removed";
}>;

function sentences(statement: string): string[] {
  return statement
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?]) (?=[A-Z0-9"'`(])/)
    .filter((sentence) => sentence.length > 0);
}

/**
 * A rewrite of a statement as its sentences in reading order, each kept,
 * added or removed (a longest-common-subsequence diff), so the person reads
 * what changed instead of comparing two paragraphs. Undefined when no
 * sentence survives the rewrite, where before and after reads better.
 */
export function statementSentenceDiff(
  previous: string,
  statement: string,
): readonly StatementSentence[] | undefined {
  const before = sentences(previous);
  const after = sentences(statement);
  const table = before.map(() => new Array<number>(after.length + 1).fill(0));
  table.push(new Array<number>(after.length + 1).fill(0));
  for (let i = before.length - 1; i >= 0; i -= 1) {
    for (let j = after.length - 1; j >= 0; j -= 1) {
      const row = table[i] as number[];
      const next = table[i + 1] as number[];
      row[j] =
        before[i] === after[j]
          ? (next[j + 1] as number) + 1
          : Math.max(next[j] as number, row[j + 1] as number);
    }
  }
  if ((table[0] as number[])[0] === 0) return undefined;
  const result: StatementSentence[] = [];
  let i = 0;
  let j = 0;
  while (i < before.length || j < after.length) {
    // Past the end of either list the sentence there is undefined, so it
    // never equals one still to place, and once every new sentence is placed
    // the table cell past the row is undefined, so the old sentence goes.
    if (before[i] === after[j]) {
      result.push({ text: after[j] as string, change: "kept" });
      i += 1;
      j += 1;
    } else if (
      i === before.length ||
      ((table[i] as number[])[j + 1] as number) >=
        ((table[i + 1] as number[])[j] as number)
    ) {
      result.push({ text: after[j] as string, change: "added" });
      j += 1;
    } else {
      result.push({ text: before[i] as string, change: "removed" });
      i += 1;
    }
  }
  return result;
}

/**
 * Whether the change asks the person to approve a requirement: the agent
 * wrote or rewrote it and nobody has approved it.
 */
export function awaitsApproval(requirement: SignoffRequirement): boolean {
  return (
    (requirement.change === "new" || requirement.change === "changed") &&
    requirement.originKind === "agent" &&
    !requirement.approvedBy
  );
}

/** The numbers (in view order) of the requirements awaiting approval. */
export function approvalNumbers(
  ordered: readonly SignoffRequirement[],
): number[] {
  return ordered.flatMap((requirement, index) =>
    awaitsApproval(requirement) ? [index + 1] : [],
  );
}

/** One sentence naming the requirements that wait for the person. */
export function approvalSentence(numbers: readonly number[]): string {
  if (numbers.length === 0) return "";
  const list =
    numbers.length === 1
      ? `${numbers[0]}`
      : `${numbers.slice(0, -1).join(", ")} and ${numbers.at(-1)}`;
  return numbers.length === 1
    ? `Requirement ${list} was written by the agent and waits for your approval.`
    : `Requirements ${list} were written by the agent and wait for your approval.`;
}
