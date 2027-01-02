import type { RejectionIssue } from "@getkibi/agent-core/usage-telemetry";
import type { RetryAction } from "./public/operations/input-recovery.js";
import type { BranchResolutionError } from "./utils/branch-resolver.js";
export class InputError extends Error {
  readonly exitCode = 2;
  readonly retryable = false;

  constructor(
    readonly code: string,
    readonly detail: string,
    /** The call to send again once the caller has filled its placeholders. */
    readonly retry?: RetryAction,
    /**
     * Why, as fixed rule ids and Kibi schema field paths (never values), for
     * the anonymous telemetry that shows where agents struggle.
     */
    readonly issues: readonly RejectionIssue[] = [],
  ) {
    super(detail);
    this.name = "InputError";
  }
}

/**
 * A failed operation. It is not retryable unless the caller says so: only a
 * failure that the same call, repeated unchanged, may get past (a lock held
 * by a live owner, an unexplained engine failure) sets `retryable`, so a
 * refusal the agent must fix never invites a blind retry.
 */
export class OperationError extends Error {
  readonly exitCode = 1;

  constructor(
    readonly code: string,
    readonly detail: string,
    readonly retryable = false,
  ) {
    super(detail);
    this.name = "OperationError";
  }
}

/**
 * A KB operation refusing its input or the workspace state: a payload that
 * fails validation, a contradiction, an id that does not exist. The message
 * is what the caller always got; `code` names the refusal for anonymous
 * telemetry, which counts it as an expected outcome rather than a failure.
 * It is not an envelope error: the result still reports OPERATION_FAILED.
 */
export class KbRejection extends Error {
  constructor(
    readonly code: KbRejectionCode,
    message: string,
    /**
     * Why, as fixed rule ids and Kibi schema field paths (never values), for
     * the anonymous telemetry that shows where agents struggle.
     */
    readonly issues: readonly RejectionIssue[] = [],
    /** The call to send again once the caller has filled its placeholders. */
    readonly retry?: RetryAction,
  ) {
    super(message);
  }
}

/**
 * The retry a refusal carries, itself or as the cause of a wrapper, so the
 * error envelope can offer the corrected call.
 */
export function retryOf(error: unknown): RetryAction | undefined {
  let current = error;
  for (let depth = 0; depth < 5 && current instanceof Error; depth += 1) {
    const retry = (current as { retry?: RetryAction }).retry;
    if (retry !== undefined) return retry;
    current = current.cause;
  }
  return undefined;
}

/**
 * Whether a failure is a KB rejection, itself or as the cause of a wrapper,
 * so the error envelope never offers to retry a refusal unchanged.
 */
export function isKbRejection(error: unknown): boolean {
  let current = error;
  for (let depth = 0; depth < 5 && current instanceof Error; depth += 1) {
    if (current instanceof KbRejection) return true;
    current = current.cause;
  }
  return false;
}

/**
 * Rejections that keep their own code on the public routes (the CLI JSON
 * route and MCP) instead of the generic OPERATION_FAILED, because the caller
 * has to tell them apart: an impact review without a committed base policy
 * needs that file committed, not a different input, and a write that holds a
 * secret value needs the value taken out.
 */
export const PUBLIC_REJECTION_CODES: readonly KbRejectionCode[] = [
  "IMPACT_POLICY_MISSING",
  "CREDENTIAL_VALUE_IN_KNOWLEDGE",
];

/**
 * The public code of a rejection, itself or as the cause of a wrapper, when it
 * is one of PUBLIC_REJECTION_CODES, and VALIDATION_FAILED when it refuses the
 * shape of an entity the caller sent; undefined for any other failure.
 */
export function publicRejectionCode(error: unknown): string | undefined {
  let current = error;
  for (let depth = 0; depth < 5 && current instanceof Error; depth += 1) {
    if (current instanceof KbRejection) {
      if (current.code === "ENTITY_VALIDATION_FAILED")
        return "VALIDATION_FAILED";
      if (PUBLIC_REJECTION_CODES.includes(current.code)) return current.code;
    }
    current = current.cause;
  }
  return undefined;
}

/**
 * Wrap a failure in a message prefix such as `Upsert execution failed: `,
 * keeping an input error and a rejection's code so the refusal is not counted
 * as a fault, and any other failure as the `cause`, so telemetry names the error underneath
 * instead of the wrapper.
 */
export function prefixedFailure(prefix: string, error: unknown): Error {
  const message = `${prefix}${error instanceof Error ? error.message : String(error)}`;
  if (error instanceof InputError)
    return new InputError(error.code, message, error.retry, error.issues);
  return error instanceof KbRejection
    ? new KbRejection(error.code, message, error.issues, error.retry)
    : new Error(message, { cause: error });
}

export type KbRejectionCode =
  | "BRANCH_IDENTITY_MISMATCH"
  | "BRANCH_MIGRATION_APPROVAL"
  | "BRANCH_MIGRATION_UNSUPPORTED"
  | "BRANCH_STORE_EXISTS"
  | "BRANCH_STORE_NOT_FOUND"
  | "CREDENTIAL_VALUE_IN_KNOWLEDGE"
  | "ENTITY_NOT_FOUND"
  | "ENTITY_VALIDATION_FAILED"
  | "FIRM_DECISION_LOCKED"
  | "IMPACT_POLICY_MISSING"
  | "INCOMPLETE_PROPOSITIONS"
  | "INVALID_BRANCH_NAME"
  | "INVALID_RELATIONSHIP"
  | "LEGACY_BRANCH_STORAGE"
  | "LEVEL_DOES_NOT_CHECK_EVIDENCE"
  | "RELATIONSHIP_ENDPOINT_MISSING"
  | "RELATIONSHIP_SELF_REFERENCE"
  | "RELATIONSHIP_SOURCE_MISMATCH"
  | "RELATIONSHIP_VALIDATION_FAILED"
  | "SEMANTIC_CONTRADICTION"
  | "SKILL_NOT_FOUND"
  | "SKILL_RESOURCE_NOT_FOUND"
  | "UNCOMPILED_SOURCE"
  | "VALIDATION_FAILED";

/** The error envelope fields a thrown Kibi error carries. */
export type CodedErrorFields = {
  readonly code: string;
  readonly message: string;
  readonly retryable: boolean;
};

const ERROR_CODE = /^[A-Z][A-Z0-9_]*$/;

/**
 * The code, message and retryability of a thrown InputError or
 * OperationError, so the CLI JSON route and the MCP server answer it with the
 * same error envelope. A copy of these classes bundled into another package
 * fails `instanceof`, so an error with the same name and a code-shaped `code`
 * counts too. Any other error carries no Kibi code and returns null.
 */
export function codedErrorOf(error: unknown): CodedErrorFields | null {
  if (error instanceof InputError || error instanceof OperationError)
    return {
      code: error.code,
      message: error.detail,
      retryable: error.retryable,
    };
  if (!(error instanceof Error)) return null;
  const candidate = error as Error & {
    readonly code?: unknown;
    readonly detail?: unknown;
    readonly retryable?: unknown;
  };
  if (
    (candidate.name !== "InputError" && candidate.name !== "OperationError") ||
    typeof candidate.code !== "string" ||
    !ERROR_CODE.test(candidate.code)
  )
    return null;
  return {
    code: candidate.code,
    message:
      typeof candidate.detail === "string" ? candidate.detail : error.message,
    retryable:
      typeof candidate.retryable === "boolean" ? candidate.retryable : false,
  };
}

/**
 * The workspace's branch cannot be resolved, so Kibi cannot attach a store.
 * A workspace outside any Git repository is not one of these: it attaches
 * the no-Git store. What is left is a repository Kibi must not guess about (a
 * `.git` entry without a usable Git, a repository Git refuses to read, a
 * detached HEAD for a write, a bare repository), each a coded refusal that is
 * not retryable, with the one step that fixes it. The message always starts
 * with "Failed to resolve active branch", which callers that tolerate a
 * missing attachment match on.
 */
export class BranchResolutionFailure extends OperationError {
  constructor(attachment: BranchResolutionError) {
    const [code, detail] = branchFailureDetail(attachment);
    // The name stays OperationError, so codedErrorOf still reads a copy
    // bundled into another package.
    super(code, `Failed to resolve active branch: ${detail}`, false);
  }
}

/** What to do about a Git that cannot run, after the reason. */
const INSTALL_GIT_STEPS: Partial<Record<NodeJS.Platform, string>> = {
  win32:
    "install it yourself with `winget install --id Git.Git -e --source winget`",
  darwin:
    "install it yourself with `brew install git` where Homebrew is present, or else ask them to run `xcode-select --install`, which opens a window only they can confirm",
};

/**
 * What to do about a Git that Kibi could not find or run, written for the
 * agent reading the refusal. It names only commands an agent can finish: one
 * that asks for a password or opens a window is left to the person.
 */
export function installGitHint(platform: NodeJS.Platform): string {
  const step =
    INSTALL_GIT_STEPS[platform] ??
    "ask them to install it with the system's package manager, which needs their password";
  return `If Git is installed somewhere else, add its folder to PATH for your session. Otherwise ask the person once whether to install Git; if they agree, ${step}. Then retry.`;
}

export const INSTALL_GIT_HINT = installGitHint(process.platform);

function branchFailureDetail(
  attachment: BranchResolutionError,
): [code: string, detail: string] {
  switch (attachment.code) {
    case "GIT_NOT_AVAILABLE":
      return ["GIT_NOT_AVAILABLE", `${attachment.error} ${INSTALL_GIT_HINT}`];
    case "GIT_REPOSITORY_UNREADABLE":
      return [
        "GIT_REPOSITORY_UNREADABLE",
        `${attachment.error} Make the repository readable for this user (run 'git status' to see why Git refuses it), then retry.`,
      ];
    case "DETACHED_HEAD":
      return ["DETACHED_HEAD", attachment.error];
    default:
      return ["BRANCH_UNRESOLVED", attachment.error];
  }
}

/**
 * A feature that reads Git, asked for in a workspace outside any Git
 * repository. Everything else works there; the message names what to run
 * instead and how to turn the feature on.
 */
export class GitRequired extends OperationError {
  constructor(message: string) {
    super("GIT_REQUIRED", message, false);
  }
}

/**
 * Git is installed and the workspace has a repository, yet listing its files
 * failed (a repository owned by another user, an unreadable index, git
 * killed). A coded refusal with the cause kept, so the failure never reaches
 * the top level as a bare child-process error.
 */
export class GitListingFailure extends OperationError {
  constructor(code: string, reason: string, cause: unknown) {
    super(
      code,
      `Git could not list the workspace files: ${reason}. Run 'git status' in the workspace to see why Git refuses it (a repository owned by another user needs 'git config --global --add safe.directory <path>'), then retry.`,
      false,
    );
    this.cause = cause;
  }
}

/** The first line of what a failed command said, without its command line. */
export function failureReason(error: unknown): string {
  const { stderr, message } = (error ?? {}) as {
    stderr?: unknown;
    message?: unknown;
  };
  const text = [stderr, message].find(
    (value): value is string =>
      typeof value === "string" && value.trim() !== "",
  );
  return (text ?? String(error)).trim().split("\n")[0] as string;
}
