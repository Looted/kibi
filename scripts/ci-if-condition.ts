/*
 * Can a workflow `if:` hold on a pull request?
 *
 * Only the forms handled here are decided. A condition that depends on
 * anything else is treated as never holding, so a step behind it owns no test
 * until the form is added.
 */

/** `maybe` differs between pull requests; `unknown` cannot be decided. */
type Truth = "yes" | "no" | "maybe" | "unknown";

export type ConditionScope = Readonly<{
  /** `env:` blocks, the closest first. */
  env?: ReadonlyArray<Readonly<Record<string, unknown>> | undefined>;
  matrix?: Readonly<Record<string, unknown>> | undefined;
  /** Whether a job this one needs can run on a pull request. */
  jobRuns?: (job: string) => boolean;
}>;

type Operand =
  | Readonly<{ kind: "literal"; value: string | number | boolean | null }>
  | Readonly<{ kind: "context"; name: string }>;

const TOKEN_RE =
  /\s*(?:(&&|\|\||==|!=|!|\(|\)|,)|'((?:[^']|'')*)'|(-?\d+(?:\.\d+)?)|([A-Za-z_][\w.*-]*))/y;

type Token = Readonly<{
  kind: "operator" | "string" | "number" | "name";
  text: string;
}>;

function tokenize(source: string): Token[] | undefined {
  const tokens: Token[] = [];
  const text = source.trim();
  TOKEN_RE.lastIndex = 0;
  while (TOKEN_RE.lastIndex < text.length) {
    const match = TOKEN_RE.exec(text);
    if (match === null) return undefined;
    const [, operator, string, number, name] = match;
    if (operator !== undefined)
      tokens.push({ kind: "operator", text: operator });
    else if (string !== undefined)
      tokens.push({ kind: "string", text: string.replaceAll("''", "'") });
    else if (number !== undefined)
      tokens.push({ kind: "number", text: number });
    else tokens.push({ kind: "name", text: name ?? "" });
  }
  return tokens;
}

function not(value: Truth): Truth {
  if (value === "yes") return "no";
  return value === "no" ? "yes" : value;
}

function and(left: Truth, right: Truth): Truth {
  if (left === "no" || right === "no") return "no";
  if (left === "unknown" || right === "unknown") return "unknown";
  return left === "yes" && right === "yes" ? "yes" : "maybe";
}

function or(left: Truth, right: Truth): Truth {
  return not(and(not(left), not(right)));
}

const STATUS_FUNCTIONS: Readonly<Record<string, Truth>> = {
  always: "yes",
  success: "yes",
  cancelled: "no",
  failure: "no",
};

function known(value: boolean): Truth {
  return value ? "yes" : "no";
}

/** `context == literal` on a pull request. */
function equals(scope: ConditionScope, name: string, literal: string): Truth {
  if (name === "github.event_name") return known(literal === "pull_request");
  if (name === "github.ref")
    return literal.startsWith("refs/heads/") ? "no" : "unknown";
  if (name === "github.actor")
    return literal === "nektos/act" ? "no" : "unknown";
  if (name === "github.base_ref" || name === "github.head_ref") return "maybe";
  if (name === "runner.os")
    return ["Linux", "Windows", "macOS"].includes(literal) ? "maybe" : "no";

  const need = /^needs\.([\w-]+)\.(result|outputs\.[\w-]+)$/.exec(name);
  if (need) {
    if (need[2] !== "result") return "maybe";
    if (literal === "failure" || literal === "cancelled") return "no";
    if (literal === "success" && scope.jobRuns?.(need[1] ?? "") === false)
      return "no";
    return "maybe";
  }

  if (name.startsWith("matrix.")) {
    const key = name.slice("matrix.".length);
    const include = scope.matrix?.include;
    const values = [
      ...[scope.matrix?.[key] ?? []].flat(),
      ...(Array.isArray(include) ? include : []).flatMap((row) =>
        row?.[key] === undefined ? [] : [row[key]],
      ),
    ].map(String);
    if (values.length === 0) return "unknown";
    if (!values.includes(literal)) return "no";
    return values.every((value) => value === literal) ? "yes" : "maybe";
  }

  if (name.startsWith("env.")) {
    const key = name.slice("env.".length);
    const value = scope.env?.find((block) => block?.[key] !== undefined)?.[key];
    if (value === undefined) return "unknown";
    const text = String(value);
    if (!text.includes("${{")) return known(text === literal);
    return /^\$\{\{\s*needs\.[\w-]+\.outputs\.[\w-]+\s*\}\}$/.test(text)
      ? "maybe"
      : "unknown";
  }
  return "unknown";
}

function compare(scope: ConditionScope, left: Operand, right: Operand): Truth {
  if (left.kind === "context" && right.kind === "literal")
    return equals(scope, left.name, String(right.value));
  // A branch of this repository and a fork differ only in the head repository.
  if (
    left.kind === "context" &&
    right.kind === "context" &&
    left.name === "github.event.pull_request.head.repo.full_name" &&
    right.name === "github.repository"
  )
    return "maybe";
  return "unknown";
}

function truthOf(operand: Operand): Truth {
  if (operand.kind === "literal") return known(Boolean(operand.value));
  // A pull_request event passes no inputs.
  return operand.name.startsWith("inputs.") ? "no" : "unknown";
}

function evaluate(tokens: readonly Token[], scope: ConditionScope): Truth {
  let at = 0;
  let broken = false;
  const eat = (operator: string): boolean => {
    const token = tokens[at];
    if (token?.kind !== "operator" || token.text !== operator) return false;
    at += 1;
    return true;
  };
  const asTruth = (value: Operand | Truth): Truth =>
    typeof value === "string" ? value : truthOf(value);
  const call = (name: string): Truth => {
    const start = at;
    while (!broken && !eat(")")) {
      disjunction();
      eat(",");
      if (at > tokens.length) broken = true;
    }
    const status = STATUS_FUNCTIONS[name];
    if (status !== undefined) return status;
    // A pull request may or may not come from a given head branch.
    return name === "startsWith" && tokens[start]?.text === "github.head_ref"
      ? "maybe"
      : "unknown";
  };
  const unary = (): Operand | Truth => {
    if (eat("!")) return not(asTruth(unary()));
    if (eat("(")) {
      const inner = disjunction();
      if (!eat(")")) broken = true;
      return inner;
    }
    const token = tokens[at];
    at += 1;
    if (token?.kind === "string") return { kind: "literal", value: token.text };
    if (token?.kind === "number")
      return { kind: "literal", value: Number(token.text) };
    if (token?.kind !== "name") {
      broken = true;
      return "unknown";
    }
    if (eat("(")) return call(token.text);
    if (token.text === "true" || token.text === "false")
      return { kind: "literal", value: token.text === "true" };
    if (token.text === "null") return { kind: "literal", value: null };
    return { kind: "context", name: token.text };
  };
  const comparison = (): Truth => {
    const left = unary();
    const equal = eat("==");
    if (!equal && !eat("!=")) return asTruth(left);
    const right = unary();
    // `!a == b` negates `a` first, which this does not decide.
    if (typeof left === "string" || typeof right === "string") return "unknown";
    const result = compare(scope, left, right);
    return equal ? result : not(result);
  };
  const conjunction = (): Truth => {
    let value = comparison();
    while (eat("&&")) value = and(value, comparison());
    return value;
  };
  const disjunction = (): Truth => {
    let value = conjunction();
    while (eat("||")) value = or(value, conjunction());
    return value;
  };
  const result = disjunction();
  return broken || at !== tokens.length ? "unknown" : result;
}

/** True when a job or step with this `if:` can run on some pull request. */
export function canHoldOnPullRequest(
  condition: unknown,
  scope: ConditionScope = {},
): boolean {
  if (condition === undefined || condition === null) return true;
  const text = String(condition).trim();
  const wrapped = /^\$\{\{([\s\S]*)\}\}$/.exec(text)?.[1] ?? text;
  const tokens = tokenize(wrapped);
  if (tokens === undefined) return false;
  const result = evaluate(tokens, scope);
  return result === "yes" || result === "maybe";
}
