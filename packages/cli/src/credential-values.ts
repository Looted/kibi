// implements REQ-knowledge-write-refuses-credential-values
// Recognizes a secret value in text, by its shape, and refuses a knowledge
// write that holds one. Words about secrets are not values: "passwords must be
// hashed with argon2id" holds none.

import { parse as parseYaml } from "yaml";
import { KbRejection } from "./cli-errors.js";
import type { RetryAction } from "./public/operations/input-recovery.js";

export const CREDENTIAL_VALUE_CODE = "CREDENTIAL_VALUE_IN_KNOWLEDGE";

// A package integrity string is published, not secret.
export const PUBLISHED_DIGEST_RE =
  /\bsha(?:1|256|384|512)-[A-Za-z0-9+/]{20,}={0,2}/gi;
// Key formats their issuers mark as secret wherever they appear.
const ISSUED_KEY_RE =
  /(?<![A-Za-z0-9_])(?:(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{8,}|whsec_[A-Za-z0-9]{16,}|sk-(?:ant|proj)-[\w-]{20,}|(?:AKIA|ASIA)[0-9A-Z]{16}(?![0-9A-Z])|gh[pousr]_[A-Za-z0-9]{16,}|github_pat_\w{20,}|xox[abprs]-[A-Za-z0-9-]{10,}|AIza[\w-]{30,}|glpat-[\w-]{20,}|npm_[A-Za-z0-9]{30,}|eyJ[\w-]{8,}\.eyJ[\w-]{8,}\.[\w-]{8,}|hooks\.slack\.com\/services\/[\w/]{20,})/g;
// AWS publishes its example keys, which end in EXAMPLE, in its documentation.
const EXAMPLE_KEY_RE = /^(?:AKIA|ASIA)[0-9A-Z]*EXAMPLE$/;
// A password written into a URL; a placeholder in its place is none.
const URL_PASSWORD_RE =
  /:\/\/[^/\s:@"'`]*:(?![.…<${*[]|(?:password|passwd|pass|secret|token|redacted|x{3,})@)[^/\s@"'`]+@/gi;
// The header of a private key with the encoded key under it, also as an
// escaped or quoted block. The header alone is prose.
const PRIVATE_KEY_RE =
  /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY(?: BLOCK)?-----(?:\s|>|\\[rn]|[A-Za-z-]+:[^\n]*\n)*[A-Za-z0-9+/]{24,}(?:[A-Za-z0-9+/=\s]|\\[rn])*/g;
// "NAME=value", "name: value" or "--name=value"; the value is looked at, not
// consumed, so that it can open the next pair.
const ASSIGNMENT_RE =
  /(?:(?<![\w.-])|(?<=(?<![\w.-])--?))([A-Za-z_][\w.-]*)["'`*]*[ \t]*(?::=|=>|[:=])(?=[ \t"'`*]*(?:(?:Bearer|Basic)[ \t]+)?([^\s"'`*]+))/dg;
// An account and its password given to a command, "curl -u name:value".
const USER_OPTION_RE =
  /(?<![\w-])(?:-u|--user)(?:[ \t]+|=)["'`]?[^\s:"'`]+:([^\s"'`]+)/dg;
// What follows a value that its writer marks as an example.
const MARKED_EXAMPLE_RE =
  /^["'`*]*[ \t]*\((?:an? )?(?:example|sample|dummy)(?: (?:value|key|only))?\)/i;
// A name that ends in what it holds: "DB_PASS" and "api_key", not
// "token_count" or "password_hash".
const SECRET_NAME_RE =
  /(?:pass(?:word|wd|phrase|code)|pwd|secret|token|api[_.-]?key|(?:access|private|secret|client|auth|signing|master|deploy|encryption)[_.-]?key(?:[_.-]?id)?|credential|authorization|_auth|(?:^|_)pass)s?(?:[_.-]?(?:v?\d+|prod|dev|staging|test|live|old|new|value))?$/i;
const CAMEL_PASS_RE = /[a-z0-9]Pass$/;
// Values that are written where a secret goes and are not one: a variable or
// placeholder, a call, a path or address, a file, a property read, a
// hyphenated or constant name, a record's id, an algorithm, a tagged digest.
const NOT_A_VALUE_RES = [
  /^[$<{%[]|\(|^[A-Za-z_][\w.]*\[/,
  /^(?:\.{0,2}\/|~\/|[A-Za-z][\w+.-]*:\/\/)/,
  /^[\w./-]*\.[a-z]{1,5}$/,
  /^[A-Za-z_]\w*(?:\??\.[A-Za-z_]\w*)+$/,
  /^[a-z]+(?:[-_](?:[a-z]+|v?\d{1,3}))+$/,
  /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+$/,
  /^(?:REQ|SCEN|TEST|ADR|FACT|SYM|CLAIM|FLAG|EVT|EVENT)-/,
  /^(?:argon2(?:id|i|d)?|bcrypt\d*|scrypt\d*|pbkdf2|sha-?\d+|aes-?\d+(?:-\w+)?|rsa-?\d+|ed25519)$/i,
  /^sha\d+[:-]/i,
  /redacted|x{4,}/i,
  /EXAMPLE(?:KEY)?$/,
];
// Not secrets: a port or a count, a version, a date, a commit, a measure, an
// image tag, a path or "key=value"; a region or a versioned resource; a tool
// and its major version.
const PLAIN_VALUE_RES = [
  /^(?:\d{1,5}|v\d+|v?\d+(?:\.\d+)+(?:[-+][\w.]+)?|\d+(?:\.\d+)?(?:ms|s|m|h|d|x|%|[kmgt]i?b)|\d+-[a-z][a-z.]*|[a-z]+\d+(?:\.\d+)+|\d{4}-?\d\d-?\d\d(?:[-_.t][\w.:+-]*)?|git-[\da-f]{6,40}|(?=\d*[a-f])[\da-f]{7,40}|[a-z_][\w.-]*=.+)$|\//i,
  /^(?:[a-z]{2}(?:-gov)?-[a-z]+-\d|[a-z]+(?:-[a-z]+)*-(?:(?:19|20)\d\d|v\d+|\d+[KMGTkmgt]i?[Bb]?)|[\w.-]+(?::[\w.-]+)+)$/,
  /^(?:helm|python|pip|node|java|jdk|php|ruby|perl|go|vue|gcc|clang|yarn|npm|sha|md|ipv|oauth|http|utf|base|web|es|py)\d{1,2}$/i,
];
// A setting's name in CamelCase, "EnableAudit2".
export const SETTING_NAME_RE = /^[A-Z]?[a-z]+(?:[A-Z][a-z]+)+\d*$/;
// A long hex run is a digest in prose and a secret when a name says so.
const LONG_HEX_RE = /^(?=\d*[a-f])[\da-f]{16,}$/i;

/** True when a value reads as something other than a secret. */
export function isPlainValue(value: string): boolean {
  return PLAIN_VALUE_RES.some((pattern) => pattern.test(value));
}

/** Letters and digits in six characters or more; capitals alone say nothing. */
export function isStrongSecret(value: string): boolean {
  return (
    value.length >= 6 &&
    !isPlainValue(value) &&
    /[a-z]/i.test(value) &&
    /\d/.test(value)
  );
}

export function shannonEntropy(value: string): number {
  const counts = new Map<string, number>();
  for (const ch of value) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  let entropy = 0;
  for (const count of counts.values()) {
    const p = count / value.length;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

/** True when what a secret's name is given is a strong value. */
function isSecretValue(given: string): boolean {
  const value = given.replace(/[.,;:!?)\]}>_=]+$/, "");
  if (NOT_A_VALUE_RES.some((pattern) => pattern.test(value))) return false;
  if (LONG_HEX_RE.test(value)) return true;
  // A base64 secret holds "/", which would read as a path.
  const joined = value.replaceAll("/", "");
  return isStrongSecret(joined) && !SETTING_NAME_RE.test(joined);
}

/** True when what a match gives is a secret, and no example of one. */
function givesSecret(match: RegExpMatchArray, group: number): boolean {
  // The group takes part in every match, and the "d" flag records where.
  const end = (match.indices as RegExpIndicesArray)[group]?.[1] as number;
  return (
    isSecretValue(match[group] as string) &&
    !MARKED_EXAMPLE_RE.test((match.input as string).slice(end))
  );
}

/** True when the text gives a strong value to a secret's name or an account. */
function holdsAssignedSecret(text: string): boolean {
  return (
    [...text.matchAll(ASSIGNMENT_RE)].some((match) => {
      // The name's group takes part in every match.
      const name = match[1] as string;
      return (
        (SECRET_NAME_RE.test(name) || CAMEL_PASS_RE.test(name)) &&
        givesSecret(match, 2)
      );
    }) ||
    [...text.matchAll(USER_OPTION_RE)].some((match) => givesSecret(match, 1))
  );
}

// A run of base64, with its padding.
const BASE64_RE = /[A-Za-z0-9+/]{32,}={0,2}/g;
// The hash a build writes into a file's name, "app-3fA9….js".
const ASSET_HASH_RE =
  /(?<=[-./\\])\w{8,}(?=(?:\.min)?\.(?:js|mjs|cjs|css|map|json|html|png|jpe?g|gif|svg|webp|woff2?|ttf|wasm)(?![A-Za-z0-9]))/g;

/** True when base64 spells ordinary text that holds no secret of its own. */
function encodesPlainText(blob: string): boolean {
  const text = Buffer.from(blob, "base64").toString("latin1");
  return /^[\t\n\r -~]+$/.test(text) && !holdsCredentialValue(text);
}

/**
 * True when the text holds a long random token: thirty-two or more letters and
 * digits in both cases, with digits in three places or more and high entropy.
 * Hex digests, ids, paths, the addresses of documents, the hash in an asset's
 * file name and base64 of ordinary text are not one.
 */
function holdsRandomToken(text: string): boolean {
  // rationale: no pattern can start or end against a letter or digit that
  // stays, so an empty replacement joins nothing and changes no answer.
  // Stryker disable StringLiteral
  return (
    text
      .replace(PUBLISHED_DIGEST_RE, " ")
      .replace(/[A-Za-z][\w+.-]*:\/\/\S+/g, " ")
      .replace(ASSET_HASH_RE, " ")
      .replace(BASE64_RE, (blob) => (encodesPlainText(blob) ? " " : blob))
      // Stryker restore StringLiteral
      .split(/[^A-Za-z0-9]/)
      .some(
        (run) =>
          run.length >= 32 &&
          /[a-z]/.test(run) &&
          /[A-Z]/.test(run) &&
          /\d\D+\d+\D+\d/.test(run) &&
          shannonEntropy(run) >= 4,
      )
  );
}

/**
 * True when the text holds a shape its issuer or its place marks as secret: an
 * issued key, a password in a URL or a private key. These are read in every
 * string, also in an id or a path.
 */
function holdsIssuedValue(text: string): boolean {
  return redactIssued(text, "<redacted>") !== text;
}

/** The text with every value of an issued shape replaced. */
function redactIssued(text: string, mark: string): string {
  return text
    .replace(ISSUED_KEY_RE, (key) => (EXAMPLE_KEY_RE.test(key) ? key : mark))
    .replace(URL_PASSWORD_RE, `://${mark}@`)
    .replace(PRIVATE_KEY_RE, mark);
}

/** True when the text holds a recognizable secret value. */
export function holdsCredentialValue(text: string): boolean {
  return (
    holdsIssuedValue(text) ||
    holdsAssignedSecret(text) ||
    holdsRandomToken(text)
  );
}

export type CredentialValueField = Readonly<{
  /** The nearest id above the field, when there is one. */
  entityId: string | undefined;
  /** Where the value is, as keys and indexes; never the value. */
  field: string;
}>;

/**
 * A copy of a logged record with every string that holds a secret value
 * replaced, so a refused write does not leave its value in a log or a retry.
 * A string is judged with the names of the fields it sits under, since some
 * values are secret only by the name they are given. A message to be read,
 * `within` "text", keeps its words: only the issued values in it are replaced.
 */
export function redactCredentialValues(
  value: string,
  mark: string,
  within: "text",
): string;
export function redactCredentialValues(value: unknown, mark?: string): unknown;
export function redactCredentialValues(
  value: unknown,
  mark = "[REDACTED]",
  within?: "text",
): unknown {
  // The overloads allow "text" with a string only.
  if (within === "text") return redactIssued(value as string, mark);
  return redactUnder(value, mark);
}

/** `value` without the secrets it holds as the field reached through `names`. */
function redactUnder(
  value: unknown,
  mark: string,
  ...names: readonly string[]
): unknown {
  if (typeof value === "string")
    return holdsCredentialValue(value) ||
      names.some((name) =>
        holdsCredentialValue(`${name}=${JSON.stringify(value)}`),
      )
      ? mark
      : value;
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value))
    return value.map((item) => redactUnder(item, mark, ...names));
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      shown(key),
      redactUnder(item, mark, ...names, key),
    ]),
  );
}

// Keys that hold identifiers, paths, hashes and code coordinates, not prose:
// under them only an issued shape is a secret.
const NOT_PROSE_KEY_RE =
  /^(?:id|type|from|to|path|source|sourceFile|sourcePath|source_file|links|logic_claims|claim_key|subject_key|property_key|symbol|testId|requirementId|entityIds)$|(?:hash|hashes|fingerprint|digest|snapshot|snapshotId)$/i;

/** A name safe to repeat in a message: one that holds a value is not. */
function shown(name: string): string {
  return holdsCredentialValue(name) ? "<redacted>" : name;
}

/** Every field under `value` that holds a secret value. */
export function credentialValueFields(value: unknown): CredentialValueField[] {
  const found: CredentialValueField[] = [];
  // A YAML alias can point back into its own parents.
  const seen = new Set<object>();
  const visit = (
    node: unknown,
    field: string,
    holds: (text: string) => boolean,
    entityId?: string,
  ): void => {
    if (typeof node === "string") {
      if (holds(node)) found.push({ entityId, field });
      return;
    }
    if (!(node instanceof Object) || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) {
      node.forEach((item, index) =>
        visit(item, `${field}[${index}]`, holds, entityId),
      );
      return;
    }
    const own = (node as { id?: unknown }).id;
    const id = typeof own === "string" ? shown(own) : entityId;
    for (const [key, item] of Object.entries(node)) {
      const name = shown(key);
      const at = field === "" ? name : `${field}.${name}`;
      // A value written as a property's name is one too.
      if (name !== key) found.push({ entityId: id, field: at });
      const judge = NOT_PROSE_KEY_RE.test(key) ? holdsIssuedValue : holds;
      visit(item, at, judge, id);
    }
  };
  visit(value, "", holdsCredentialValue);
  return found;
}

/** "REQ-a: properties.title, document.body; FACT-b: properties.title". */
function describeCredentialFields(
  fields: readonly CredentialValueField[],
): string {
  const byEntity = new Map<string, string[]>();
  for (const { entityId, field } of fields) {
    const entity = entityId ?? "the call";
    byEntity.set(entity, [...(byEntity.get(entity) ?? []), field || "text"]);
  }
  return [...byEntity]
    .map(([entity, names]) => `${entity}: ${names.join(", ")}`)
    .join("; ");
}

const REMEDY =
  "Write <redacted> in its place and keep the real value outside the knowledge base";

/** The refusal of a write that would store a secret value. */
export function credentialValueRefusal(
  fields: readonly CredentialValueField[],
  retry?: RetryAction,
): KbRejection {
  return new KbRejection(
    CREDENTIAL_VALUE_CODE,
    `Knowledge write refused (${CREDENTIAL_VALUE_CODE}): a secret value is written in ${describeCredentialFields(fields)}. ${REMEDY}, then send the write again. Nothing was written.`,
    fields.map(() => ({ rule: "credential_value" })),
    retry,
  );
}

/**
 * Refuse a write whose prose holds a secret value. `entityId` names a write
 * that carries its id apart from the text.
 */
export function assertNoCredentialValue(
  value: unknown,
  entityId?: string,
): void {
  const fields = credentialValueFields(value);
  if (fields.length === 0) return;
  throw credentialValueRefusal(
    fields.map((found) => ({ ...found, entityId: found.entityId ?? entityId })),
  );
}

/** The parsed form of a knowledge file, or its whole text when unreadable. */
function knowledgeDocument(file: string, content: string): unknown {
  try {
    if (/\.(?:ya?ml|json)$/.test(file))
      // rationale: the parser prints warnings only at "warn" and "debug".
      // Stryker disable next-line StringLiteral
      return parseYaml(content, { logLevel: "error" });
    if (!file.endsWith(".md")) return { text: content };
    const front = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(content);
    if (front === null) return { body: content };
    return {
      ...(parseYaml(front[1] as string, { logLevel: "error" }) as object),
      body: content.slice(front[0].length),
    };
  } catch {
    return { text: content };
  }
}

/** One message per staged knowledge file that holds a secret value. */
export function stagedCredentialViolations(
  files: readonly { path: string; status: string; content?: string }[],
): { rule: string; message: string }[] {
  return files.flatMap((file) => {
    if (!/(?:^|\/)\.kb\//.test(file.path) || file.status === "D") return [];
    const fields = [
      ...(holdsIssuedValue(file.path)
        ? [{ entityId: undefined, field: "the file's path" }]
        : []),
      // rationale: a file listed without content parses to no string, so
      // there is nothing for any pattern to find either way.
      // Stryker disable next-line ConditionalExpression
      ...(file.content === undefined
        ? []
        : credentialValueFields(knowledgeDocument(file.path, file.content))),
    ];
    return fields.length === 0
      ? []
      : [
          {
            rule: CREDENTIAL_VALUE_CODE,
            message: `${CREDENTIAL_VALUE_CODE}: ${redactCredentialValues(file.path, "<redacted>", "text")}: a secret value is written in ${describeCredentialFields(fields)}. ${REMEDY}, then stage the file again.`,
          },
        ];
  });
}
