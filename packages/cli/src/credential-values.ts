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
// Key formats their issuers mark as secret wherever they appear. Sources for
// the later ones: huggingface.co/docs/hub/security-tokens (hf_),
// shopify.dev/docs/apps/build/authentication-authorization (shpat_, shpss_),
// docs.digitalocean.com/reference/api (dop_v1_), documentation.mailgun.com
// (key-), discord.com/developers/docs/reference#authentication (bot token),
// docs.sendgrid.com/ui/account-and-settings/api-keys (SG.),
// developers.google.com/identity/protocols/oauth2 (GOCSPX-),
// api.slack.com/authentication/token-types (xapp-), pypi.org/help/#apitoken,
// grafana.com/docs/grafana/latest/administration/service-accounts (glsa_),
// linear.app/developers (lin_api_), age-encryption.org/v1 (AGE-SECRET-KEY-);
// the lengths follow the gitleaks rules, github.com/gitleaks/gitleaks.
const ISSUED_KEY_RES = [
  /(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{8,}/,
  /whsec_[A-Za-z0-9]{16,}/,
  /sk-(?:ant|proj)-[\w-]{20,}/,
  /(?:AKIA|ASIA)[0-9A-Z]{16}(?![0-9A-Z])/,
  /gh[pousr]_[A-Za-z0-9]{16,}/,
  /github_pat_\w{20,}/,
  /xox[abprs]-[A-Za-z0-9-]{10,}/,
  /AIza[\w-]{30,}/,
  /glpat-[\w-]{20,}/,
  /npm_[A-Za-z0-9]{30,}/,
  /eyJ[\w-]{8,}\.eyJ[\w-]{8,}\.[\w-]{8,}/,
  /hooks\.slack\.com\/services\/[\w/]{20,}/,
  /hf_[A-Za-z0-9]{30,}/,
  /shp(?:at|ss)_[A-Fa-f0-9]{32}/,
  /dop_v1_[a-f0-9]{64}/,
  /(?<!-)key-[a-f0-9]{32}(?![A-Za-z0-9])/,
  // A bot token opens with its numeric id in base64.
  /(?:[MN][DTjz]|O[DT])[A-Za-z\d]{22,24}\.[A-Za-z\d_-]{6}\.[A-Za-z\d_-]{27,}/,
  /SG\.[\w-]{22}\.[\w-]{43}/,
  /GOCSPX-[\w-]{28}/,
  /xapp-\d-[A-Z0-9]+-\d+-[a-f0-9]{32,}/,
  /pypi-AgEIcHlwaS5vcmc[\w-]{50,}/,
  /glsa_[A-Za-z0-9]{32}_[A-Fa-f0-9]{8}/,
  /lin_api_[A-Za-z0-9]{40}/,
  /AGE-SECRET-KEY-1[0-9A-Z]{58}/,
];
const ISSUED_KEY_RE = new RegExp(
  `(?<![A-Za-z0-9_])(?:${ISSUED_KEY_RES.map((key) => key.source).join("|")})`,
  "g",
);
// AWS publishes its example keys, which end in EXAMPLE, in its documentation;
// a key whose body is only X, 0 or * stands where one would go.
const PUBLISHED_KEY_RES = [
  /^(?:AKIA|ASIA)[0-9A-Z]*EXAMPLE$/,
  /^(?:AKIA|ASIA|AIza|(?:[a-z]+[_-])+)[Xx0*_-]+$/,
];
// What behind a placeholder's "@" shows that the address goes on: the host, then
// a query or a fragment that names a parameter, "@host?to=me@x.org".
const HOST_QUERY = String.raw`(?=@(?:\[[^\]\s/]*\]|[\w.-]*)(?::\d+)?[?#][\w.-]+=)`;
// A password written into a URL, to the last "@" before the host; a
// placeholder in its place is none, also when a later "@" stands in the query.
// Any other password is read to the last "@", whatever it holds.
const URL_PASSWORD_RE = new RegExp(
  String.raw`:\/\/[^/\s:@"'\x60]*:(?![.…<$\{*[]|(?:password|passwd|pass|secret|token|redacted|x{3,})(?:@(?![^/\s"'\x60]*@)|${HOST_QUERY}))([^/\s"'\x60]+)@`,
  "dgi",
);
// A secret given to a query parameter of an address.
const QUERY_SECRET_RE =
  /[?&#](?:(?:access|refresh|id|auth)[_-]?token|token|api[_-]?key|client[_-]?secret|secret|password|passwd|sig|signature|x-amz-signature)=([^&#\s"'`<>]{8,})/dgi;
// The encoded lines under an armor header, also escaped or quoted, up to the
// closing line when there is one.
const ARMOR_BODY = String.raw`(?:\s|>|\\[rn]|[A-Za-z-]+:[^\n]*\n)*[A-Za-z0-9+/]{24,}={0,2}(?:(?:[A-Za-z0-9+/=\s>]|\\[rn])*?-----END [A-Z ]+-----|(?:(?:\r?\n|\\[rn])+[ \t>]*[A-Za-z0-9+/=]+(?![^\r\n\\"'\x60]))*)`;
// The header of a private key with the encoded key under it. The header alone
// is prose.
const PRIVATE_KEY_RE = new RegExp(
  `-----BEGIN (?:[A-Z]+ )*PRIVATE KEY(?: BLOCK)?-----${ARMOR_BODY}`,
  "g",
);
// What is published and not secret, although it looks like one: a package
// integrity string, a public key or certificate and a key's fingerprint.
const PUBLISHED_RES = [
  PUBLISHED_DIGEST_RE,
  new RegExp(
    `-----BEGIN (?:(?:RSA |EC )?PUBLIC KEY|(?:NEW )?CERTIFICATE(?: REQUEST)?|PGP PUBLIC KEY BLOCK)-----${ARMOR_BODY}`,
    "g",
  ),
  /(?:ssh-(?:ed25519|rsa|dss)|ecdsa-sha2-nistp\d+|sk-[\w-]+@openssh\.com) +AAAA[A-Za-z0-9+/]+={0,3}/g,
  // A minisign and an age public key.
  /(?<![A-Za-z0-9+/])RW[Q-T][A-Za-z0-9+/]{53}(?![A-Za-z0-9+/=])/g,
  /age1[0-9a-z]{58}/g,
  /SHA256:[A-Za-z0-9+/]{43}=?/g,
];
// The name a secret manager gives a secret. It is one only while none of its
// segments is itself a secret value.
const REFERENCE_RES = [
  /projects\/[\w.-]+\/secrets\/[\w./+=-]+/g,
  /arn:aws[\w-]*:(?:secretsmanager|ssm):[\w.:/+=@!-]+/g,
  /(?<![\w/])(?:vault:(?:\/\/)?[\w.-]+\/[\w./+=#-]+|(?:secret|kv)\/(?:data|[\w.-]+)\/[\w./+=#-]+)/g,
];
// An inline file, "data:image/png;base64,…", and how the bytes of an image, a
// font or a PDF start.
const DATA_URI_RE =
  /data:[\w.+-]+\/[\w.+-]+(?:;[\w-]+=[\w.-]+)*;base64,([A-Za-z0-9+/]+={0,2})/g;
const FILE_START_RE = /^(?:\x89PNG|\xff\xd8\xff|GIF8|RIFF|wOF[F2]|%PDF)/;
// "NAME=value", "name: value" or "--name=value"; the value is looked at, not
// consumed, so that it can open the next pair.
const ASSIGNMENT_RE =
  /(?:(?<![\w.-])|(?<=(?<![\w.-])--?))([A-Za-z_][\w.-]*)["'`*]*[ \t]*(?::=|=>|[:=])(?=[ \t"'`*]*(?:(?:Bearer|Basic)[ \t]+)?([^\s"'`*]+))/dg;
// A password given to a command or a netrc entry: "curl -u name:value",
// "--password value", "docker login -p value", "mysql -pvalue" and
// "machine … login … password value".
const ARGUMENT_RES = [
  /(?<![\w-])(?:-u|--user)(?:[ \t]+|=)["'`]?[^\s:"'`]+:([^\s"'`]+)/dg,
  /(?<![\w-])--password[ \t]+["'`]?([^\s"'`]+)/dg,
  /docker[ \t]+login[^\n|;&]*?[ \t]-p[ \t]+["'`]?([^\s"'`]+)/dg,
  /(?:mysql|mariadb)(?:dump|admin)?[ \t][^\n|;&]*?(?<=[ \t])-p["']?([^\s"'`]+)/dg,
  /(?:machine\s+\S+|default)\s+login\s+\S+\s+(?:account\s+\S+\s+)?password\s+([^\s"'`]+)/dg,
];
// A name and its value written as XML, a table row or a quoted phrase.
const PAIR_RES = [
  /<\w+\s+(?:key|name)\s*=\s*"([^"]*)"\s+value\s*=\s*"([^"]*)"/dg,
  /<([\w.:-]+)(?:\s[^<>]*)?>([^<>]+)<\/\1>/dg,
  /\|[ \t*`]*([A-Za-z_][\w. -]*?)[ \t*`:]*(?=\|[ \t*`"']*([^|\s*`"']+)[ \t*`"']*\|)/dg,
];
// A quoted value given to a name: it may hold spaces.
const QUOTED_RE =
  /\b([A-Za-z_][\w.-]*)["'`]?[ \t]*(:=|=>|[:=])[ \t]*(["'])((?:(?!\3)[^\n])+)\3/dg;
// What a quoted phrase holds when it only stands for a value.
const PLACEHOLDER_PHRASE_RE =
  /[<{$%[…]|\.\.\.|^\s*(?:(?:redacted|x{4,})\s*)+$/i;
// A word that a sentence holds and a passphrase seldom does: "to be provided".
const PROSE_WORD_RE =
  /(?<![\w-])(?:an?|and|are|at|be|by|for|from|here|in|is|it|later|me|no|not|of|on|or|see|set|the|this|to|when|will|with|you|your)(?![\w-])/i;
// A word that says what a secret is, "Personal Access Token": it stands where
// one would go.
const NAME_WORD_RE =
  /(?<![A-Za-z])(?:password|passwd|passphrase|secret|key|token|credential)s?(?![A-Za-z])/i;
// What follows a value that its writer marks as an example.
const MARKED_EXAMPLE_RE =
  /^["'`*]*[ \t]*\((?:an? )?(?:example|sample|dummy)(?: (?:value|key|only))?\)/i;
// A name that ends in what it holds: "DB_PASS" and "api_key", not
// "token_count" or "password_hash".
const SECRET_NAME_RE =
  /(?:pass(?:word|wd|phrase|code)|pwd|secret|token|api[_.-]?key|(?:access|private|secret|client|auth|signing|master|deploy|encryption)[_.-]?key(?:[_.-]?id)?|credential|authorization|_auth|secret[_.-]?key[_.-]?base|(?:^|_)pass)s?(?:[_.-]?(?:v?\d+|prod|dev|staging|test|live|old|new|value))?$/i;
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
  /^(?:(?:hmac|rsa|ecdsa)-)?(?:argon2(?:id|i|d)?|bcrypt\d*|scrypt\d*|pbkdf2|sha-?\d+|aes-?\d+(?:-\w+)?|rsa-?\d+|ed25519)$/i,
  /^sha\d+[:-]/i,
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
// A hex run is a digest in prose and a secret when a name says so.
const HEX_SECRET_RE = /^(?:[a-f]{16,}|(?=\d*[a-f])(?=[a-f]*\d)[\da-f]{8,})$/i;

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

// Where an identifier itself marks a new word: a separator or a change of case.
const WORD_BOUNDARY_RE = /[_.-]|(?<=[a-z\d])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/;

/**
 * How many words an identifier marks, when three quarters of its letters or
 * more stand in them: parts of three to twelve letters with a vowel. An
 * identifier writes a number at the end of a part, so a text with a digit
 * inside one marks none.
 */
function markedWords(text: string): number {
  const parts = text.split(WORD_BOUNDARY_RE);
  if (!parts.every((part) => /^[A-Za-z]*\d*$/.test(part))) return 0;
  // An identifier numbers its words; "X9Y8Z7" numbers letter after letter.
  if (parts.filter((part) => /^[A-Za-z]\d/.test(part)).length > 2) return 0;
  const words = parts
    .map((part) => part.replace(/\d+/, ""))
    .filter((part) => /^(?=.*[aeiou])[a-z]{3,12}$/i.test(part));
  const letters = text.replace(/[^A-Za-z]/g, "").length;
  return words.join("").length >= letters * 0.75 ? words.length : 0;
}

// Words an identifier is put together with. Made-up pronounceable values split
// into word-like parts too, and hold none of these.
const IDENTIFIER_WORD_RE =
  /^(?:add|and|build|check|create|delete|extract|find|for|from|get|handle|list|load|make|parse|read|resolve|set|the|update|with|write)$/i;

/**
 * True when a long run is made of words, as a CamelCase identifier is: three or
 * more marked words, one of them a word identifiers are put together with.
 */
function readsAsWords(run: string): boolean {
  return (
    markedWords(run) >= 3 &&
    run.split(WORD_BOUNDARY_RE).some((part) => IDENTIFIER_WORD_RE.test(part))
  );
}

/** True when a segment of a reference is a secret value and no name. */
function isOpaqueSegment(segment: string): boolean {
  return (
    segment.length >= 8 && isSecretValue(segment) && markedWords(segment) === 0
  );
}

/**
 * True when a segment is a secret written in short parts, "Ab3d-E5gH_7jK9":
 * three or more that mix letters and digits, in both cases and in no words.
 */
function isSplitSecret(segment: string): boolean {
  return (
    /[a-z]/.test(segment) &&
    /[A-Z]/.test(segment) &&
    segment
      .split(/[._-]/)
      .filter(
        (part) => part.length >= 4 && /\d/.test(part) && /[a-z]/i.test(part),
      ).length >= 3 &&
    markedWords(segment) === 0
  );
}

/** True when a reference names a secret and holds none. */
function namesOnly(reference: string): boolean {
  return (
    !reference.split(/[/:#._-]/).some(isOpaqueSegment) &&
    !reference.split(/[/:#]/).some(isSplitSecret)
  );
}

/** True when what a secret's name is given is a strong value. */
function isSecretValue(given: string): boolean {
  const value = given.replace(/[.,;:!?)\]}>_=]+$/, "");
  if (NOT_A_VALUE_RES.some((pattern) => pattern.test(value))) return false;
  if (HEX_SECRET_RE.test(value)) return true;
  // A reference that carries a value is one, although it reads as a path.
  if (
    REFERENCE_RES.some((pattern) => value.search(pattern) === 0) &&
    !namesOnly(value)
  )
    return true;
  // A base64 secret holds "/", which would read as a path.
  const joined = value.replaceAll("/", "");
  return (
    isStrongSecret(joined) &&
    !SETTING_NAME_RE.test(joined) &&
    !(joined.length >= 32 && readsAsWords(joined))
  );
}

/** True when any word of a phrase is a strong value. */
function holdsStrongWord(phrase: string): boolean {
  return phrase.split(/\s/).some(isSecretValue);
}

/** True when a name, as written in a cell or a tag, is a secret's. */
function isSecretName(written: string): boolean {
  const name = written.replaceAll(" ", "_");
  return SECRET_NAME_RE.test(name) || CAMEL_PASS_RE.test(name);
}

/** Where a secret value stands in a text: its start and the end behind it. */
type Span = readonly [number, number];
/** What finds the secret values of a string. */
type Spans = (text: string) => Span[];

/** Where a group of a match stands; the "d" flag records it. */
function groupSpan(match: RegExpMatchArray, group: number): Span {
  return (match.indices as RegExpIndicesArray)[group] as Span;
}

/**
 * The whole of a value that starts at `start` and was read to `end`: up to the
 * closing quote of a quoted one, else to the next blank, without the sentence
 * or markup marks that follow it. A value in a query ends at its parameter.
 */
function wholeValue(text: string, start: number, end: number): Span {
  const before = text.slice(0, start);
  const query = QUERY_BEFORE_RE.test(before);
  // A query's value is read again, to its "&".
  const read = query ? start : end;
  const rest = /["'`]$/.test(before)
    ? new RegExp(`[^${before.at(-1)}\n]*`, "y")
    : query
      ? /[^\s&#"'`<]*/y
      : /(?:(?!<\/)[^\s"'`])*/y;
  rest.lastIndex = read;
  // Every pattern here takes the empty run, so it always matches.
  const run = rest.exec(text) as RegExpExecArray;
  const whole = text.slice(start, read) + run[0];
  return [start, start + whole.replace(/[*.,;:)\]}>|\\]+$/, "").length];
}

/** The span of a match's value, unless its writer marks it as an example. */
function valueSpans(match: RegExpMatchArray, group: number): Span[] {
  const [start, end] = groupSpan(match, group);
  const input = match.input as string;
  return MARKED_EXAMPLE_RE.test(input.slice(end))
    ? []
    : [wholeValue(input, start, end)];
}

/** Where the text gives a strong value to a secret's name or an account. */
function assignedSpans(text: string): Span[] {
  const spans: Span[] = [];
  for (const match of text.matchAll(ASSIGNMENT_RE)) {
    // The name's group takes part in every match.
    if (isSecretName(match[1] as string) && isSecretValue(match[2] as string))
      spans.push(...valueSpans(match, 2));
  }
  for (const pattern of ARGUMENT_RES) {
    for (const match of text.matchAll(pattern)) {
      if (isSecretValue(match[1] as string))
        spans.push(...valueSpans(match, 1));
    }
  }
  for (const pattern of PAIR_RES) {
    for (const match of text.matchAll(pattern)) {
      if (
        isSecretName(match[1] as string) &&
        holdsStrongWord(match[2] as string)
      )
        spans.push(...valueSpans(match, 2));
    }
  }
  for (const match of text.matchAll(QUOTED_RE)) {
    const phrase = match[4] as string;
    // A phrase with a strong word is a value, and so is one set with "=" that
    // reads as no sentence; after ":" a phrase may be a label.
    if (
      isSecretName(match[1] as string) &&
      phrase.trim().includes(" ") &&
      !PLACEHOLDER_PHRASE_RE.test(phrase) &&
      (holdsStrongWord(phrase) ||
        (match[2] === "=" &&
          !PROSE_WORD_RE.test(phrase) &&
          !NAME_WORD_RE.test(phrase)))
    )
      spans.push(...valueSpans(match, 4));
  }
  return spans;
}

/**
 * Where the text holds a shape its issuer or its place marks as secret: an
 * issued key, a password or a secret parameter in a URL, or a private key.
 * These are read in every string, also in an id or a path.
 */
function issuedSpans(text: string): Span[] {
  return [
    ...[...text.matchAll(ISSUED_KEY_RE)].flatMap((match): Span[] => {
      const key = match[0];
      const start = match.index as number;
      return PUBLISHED_KEY_RES.some((pattern) => pattern.test(key))
        ? []
        : [[start, start + key.length]];
    }),
    ...[...text.matchAll(URL_PASSWORD_RE)].map((match) => groupSpan(match, 1)),
    ...[...text.matchAll(QUERY_SECRET_RE)]
      .filter((match) => isSecretValue(match[1] as string))
      .map((match) => groupSpan(match, 1)),
    ...[...text.matchAll(PRIVATE_KEY_RE)].map((match): Span => {
      const start = match.index as number;
      return [start, start + match[0].length];
    }),
  ];
}

// A run of base64, with its padding.
const BASE64_RE = /[A-Za-z0-9+/]{32,}={0,2}/g;
// The hash a build writes into a file's name, "app-3fA9….js".
const ASSET_HASH_RE =
  /(?<=[-./\\])\w{8,}(?=(?:\.min)?\.(?:js|mjs|cjs|css|map|json|html|png|jpe?g|gif|svg|webp|woff2?|ttf|wasm)(?![A-Za-z0-9]))/g;

/** A match blanked in place, so that what stands around it keeps its place. */
function blank(match: string): string {
  return "<".repeat(match.length);
}

/** The text base64 spells, when it is ordinary text. */
function decodedText(blob: string): string | undefined {
  const text = Buffer.from(blob, "base64").toString("latin1");
  return /^[\t\n\r -~]+$/.test(text) ? text : undefined;
}

/** True when base64 spells ordinary text that holds no secret of its own. */
function encodesPlainText(blob: string): boolean {
  const text = decodedText(blob);
  return text !== undefined && !holdsCredentialValue(text);
}

/** Where an inline file spells a text that holds a secret value. */
function inlineSecretSpans(text: string): Span[] {
  return [...text.matchAll(DATA_URI_RE)].flatMap((match): Span[] => {
    const blob = match[1] as string;
    const spelled = decodedText(blob);
    const end = (match.index as number) + match[0].length;
    return spelled !== undefined && holdsCredentialValue(spelled)
      ? [[end - blob.length, end]]
      : [];
  });
}

/** The text with what is published blanked, so that no value is read in it. */
function withoutPublished(text: string): string {
  const unpublished = PUBLISHED_RES.reduce(
    (kept, pattern) => kept.replace(pattern, blank),
    text,
  );
  return REFERENCE_RES.reduce(
    (kept, pattern) =>
      kept.replace(pattern, (name) => (namesOnly(name) ? blank(name) : name)),
    unpublished,
  ).replace(DATA_URI_RE, (uri, blob: string) =>
    // Another inline file is read as any other text is.
    decodedText(blob) !== undefined ||
    FILE_START_RE.test(Buffer.from(blob, "base64").toString("latin1"))
      ? blank(uri)
      : uri,
  );
}

/** True when a run of letters and digits is a long random token. */
function isRandomRun(run: string): boolean {
  return (
    run.length >= 32 &&
    /[a-z]/.test(run) &&
    /[A-Z]/.test(run) &&
    /\d\D+\d+\D+\d/.test(run) &&
    shannonEntropy(run) >= 4 &&
    !readsAsWords(run)
  );
}

/**
 * Where the text holds a long random token: thirty-two or more letters and
 * digits in both cases, with digits in three places or more and high entropy.
 * Hex digests, ids, paths, identifiers made of words, the addresses of
 * documents, the hash in an asset's file name and base64 of ordinary text are
 * not one.
 */
function randomSpans(text: string): Span[] {
  const rest = text
    .replace(/[A-Za-z][\w+.-]*:\/\/\S+/g, blank)
    .replace(ASSET_HASH_RE, blank)
    .replace(BASE64_RE, (blob) =>
      encodesPlainText(blob) ? blank(blob) : blob,
    );
  // A token goes on through the marks base64 and keys are written with, so
  // the whole of it is replaced when one of its runs is random.
  return [...rest.matchAll(/[A-Za-z0-9+/_-]+=*/g)].flatMap((match): Span[] => {
    const start = match.index as number;
    return match[0].split(/[^A-Za-z0-9]/).some(isRandomRun)
      ? [[start, start + match[0].length]]
      : [];
  });
}

/** Where the text holds a secret value, by every shape Kibi knows. */
function secretSpans(text: string): Span[] {
  const rest = withoutPublished(text);
  return [
    ...issuedSpans(text),
    ...inlineSecretSpans(text),
    ...assignedSpans(rest),
    ...randomSpans(rest),
  ];
}

/** The text with each span, and each run of overlapping ones, replaced. */
function replaceSpans(
  text: string,
  spans: readonly Span[],
  mark: string,
): string {
  let result = "";
  let done = 0;
  for (const [start, end] of [...spans].sort((a, b) => a[0] - b[0])) {
    if (start >= done) result += text.slice(done, start) + mark;
    done = Math.max(done, end);
  }
  return result + text.slice(done);
}

/**
 * Where a message holds a secret value, each span widened to the whole of its
 * word so that no part of a value is printed. An issued shape tells its own
 * ends, so it is replaced as it is.
 */
function textSpans(text: string): Span[] {
  const rest = withoutPublished(text);
  // A long random run is looked for where no issued shape stands.
  const unissued = issuedSpans(text).reduce(
    (kept, [start, end]) =>
      kept.slice(0, start) + blank(kept.slice(start, end)) + kept.slice(end),
    rest,
  );
  const widened = [...assignedSpans(rest), ...randomSpans(unissued)].map(
    ([start, end]): Span => {
      if (QUERY_BEFORE_RE.test(text.slice(0, start))) {
        QUERY_REST_RE.lastIndex = end;
        // The pattern takes the empty run, so it always matches.
        const run = QUERY_REST_RE.exec(text) as RegExpExecArray;
        return [start, end + run[0].length];
      }
      const span: Span = [start, end];
      const word = wordSpan(text, span);
      if (word !== undefined) return word;
      // Where a value ends cannot be told: the rest of its line goes.
      const [line] = text.slice(end).split("\n", 1);
      return [start, end + (line as string).length];
    },
  );
  return [...secretSpans(text), ...widened];
}

/** True when the text holds a recognizable secret value. */
export function holdsCredentialValue(text: string): boolean {
  return secretSpans(text).length > 0;
}

export type CredentialValueField = Readonly<{
  /** The nearest id above the field, when there is one. */
  entityId: string | undefined;
  /** Where the value is, as keys and indexes; never the value. */
  field: string;
}>;

/** What the secret values under `value` are written as, names included. */
export function credentialValuesIn(value: unknown): ReadonlySet<string> {
  const values = new Set<string>();
  collectSecrets(value, secretSpans, values);
  return values;
}

/** Values read elsewhere, whose copies to replace; see {@link redactCopied}. */
export type Copies = Readonly<{
  values: ReadonlySet<string>;
  quoted?: number;
}>;

/**
 * A copy of a logged record with every string that holds a secret value
 * replaced, so a refused write does not leave its value in a log. A message to
 * be read, `within` "text", or a report of messages keeps its other words:
 * each word that holds a value is replaced, one a name it quotes holds too.
 * The input of a retry, `within`
 * "values", loses each word that holds a value {@link credentialValueFields}
 * finds, and each copy of that value, also inside a longer word, unless the
 * value is one ordinary word. {@link Copies}, as `within`, replaces the copies
 * of values the caller read, in every string and property name.
 */
export function redactCredentialValues(
  value: string,
  mark: string,
  within: "text",
): string;
export function redactCredentialValues(
  value: unknown,
  mark?: string,
  within?: "text" | "values" | Copies,
): unknown;
export function redactCredentialValues(
  value: unknown,
  mark = "[REDACTED]",
  within?: "text" | "values" | Copies,
): unknown {
  if (within === "values") {
    return retryValue(value, secretSpans, credentialValuesIn(value), mark);
  }
  if (typeof value === "string") {
    if (typeof within === "object") return redactCopied(value, within, mark);
    if (within === "text") return replaceSpans(value, textSpans(value), mark);
    return holdsCredentialValue(value) ? mark : value;
  }
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value))
    return value.map((item) => redactCredentialValues(item, mark, within));
  // A property's name a caller sent can be a copy too.
  const rename =
    typeof within === "object"
      ? (key: string) => redactCopied(key, within, mark)
      : shown;
  return renamedEntries(value, rename, (_key, item) =>
    redactCredentialValues(item, mark, within),
  );
}

/**
 * A text without the copies of `values`. With `quoted`, only its first `quoted`
 * characters stay, without the secrets read in them too. Both are found before
 * either is replaced, so neither hides the other, and a copy the cut runs
 * through is found in the whole text.
 */
function redactCopied(
  text: string,
  { values, quoted }: Copies,
  mark: string,
): string {
  if (quoted === undefined)
    return replaceSpans(text, copies(text, values), mark);
  const head = text.slice(0, quoted);
  const copied = copies(text, values)
    .filter(([start]) => start < quoted)
    .map(([start, end]): Span => [start, Math.min(end, quoted)]);
  return replaceSpans(head, [...textSpans(head), ...copied], mark);
}

// Keys that hold identifiers, paths, hashes and code coordinates, not prose:
// under them only an issued shape is a secret.
const NOT_PROSE_KEY_RE =
  /^(?:id|type|from|to|path|source|sourceFile|sourcePath|source_file|links|logic_claims|claim_key|symbol|testId|requirementId|entityIds)$|(?:hash|hashes|fingerprint|digest|snapshot|snapshotId)$/i;

/** A name safe to repeat in a message: one that holds a value is not. */
function shown(name: string): string {
  return holdsCredentialValue(name) ? "<redacted>" : name;
}

/** What reads the strings under `key`, below what reads its parent. */
function spansUnder(key: string, inherited: Spans): Spans {
  return NOT_PROSE_KEY_RE.test(key) ? issuedSpans : inherited;
}

/**
 * The entries of an object under their new names. A name that holds a value is
 * not repeated, and two such names stay two.
 */
function renamedEntries(
  value: object,
  rename: (key: string) => string,
  map: (key: string, item: unknown) => unknown,
): Record<string, unknown> {
  const taken = new Set<string>();
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => {
      const base = rename(key);
      let name = base;
      for (let n = 2; taken.has(name); n += 1) name = `${base} ${n}`;
      taken.add(name);
      return [name, map(key, item)];
    }),
  );
}

// What may stand in front of a value in its word: openers, a name and its
// mark, or a command's flag.
const BEFORE_VALUE_RE =
  /^(?:[([{<"'`*|]*(?:[\w.-]*["'`*]*(?::=|=>|[=:|>]))?[([{<"'`*]*|-p["']?)$/;
// What may follow the quote that closes a value: the end of its word, after
// punctuation or not, a closing tag, or the next name of a compact JSON.
const AFTER_QUOTE_RE =
  /^(?:,["'][\w.-]+["'][:=]|[,;.:!?)\]}>|]*(?:$|\s|["'`](?:$|[\s,;)\]}])|\/>|<\/[A-Za-z][\w:.-]*>))/;

// The compact JSON a quoted value is written in, its words leaving no space.
const JSON_BEFORE_RE = /[,{]"[\w.-]+":"$/;
// A quoted argument of a call or a list, "login('…', 1)".
const CALL_BEFORE_RE = /[([]["'`]$/;
// The marks after a value that end what it stands in and are no part of it.
const ENDING_RE = /^(?=.)\)?[;,]?$/;
// A value given to a parameter of a query: it ends where the next one starts.
const QUERY_BEFORE_RE = /[?&#][\w.-]*=$/;
const QUERY_REST_RE = /[^\s&#]*/y;
// Where text that is no part of a value is glued to it: a letter or a mark
// outside ASCII, as "…" or "，", and the next parameter of a query.
const GLUED_RE = /\P{ASCII}|&[\w.-]+=/u;

/**
 * The userinfo of an address that a value is written in, to the last "@"
 * before the host; the user stays where the value is not part of it.
 */
function userinfoSpan(text: string, [start, end]: Span): Span | undefined {
  const before = /:\/\/[^/\s]*$/.exec(text.slice(0, start));
  const behind = /^[^/\s]*(?=@)/.exec(text.slice(end));
  if (before === null || behind === null) return undefined;
  const to = end + behind[0].length;
  // A second "@" further on leaves where the host starts untold.
  if (/^\S*@/.test(text.slice(to + 1))) return undefined;
  const from = before.index + 3;
  const password = text.indexOf(":", from) + 1;
  const userKept = password > 0 && password <= start;
  return [userKept ? password : from, to];
}

/**
 * Everything of the word around a value that may be part of it, so that a
 * retry keeps none of it: the userinfo of an address, a quoted text, the text
 * of an element or the word itself, without the name and mark in front of the
 * value. Undefined when where the value ends cannot be told.
 */
function wordSpan(text: string, span: Span): Span | undefined {
  const [start, end] = span;
  const userinfo = userinfoSpan(text, span);
  if (userinfo !== undefined) return userinfo;
  const before = /\S*$/.exec(text.slice(0, start))?.[0] as string;
  // An opener the value may itself start with goes with it.
  if (/[([{<*]$/.test(before)) return wordSpan(text, [start - 1, end]);
  const behind = text.slice(end);
  const opens = BEFORE_VALUE_RE.test(before);
  const quote = before.at(-1);
  if (
    (quote === '"' || quote === "'" || quote === "`") &&
    (opens || JSON_BEFORE_RE.test(before) || CALL_BEFORE_RE.test(before))
  ) {
    const close = new RegExp(`(?<!\\\\)${quote}`, "g");
    close.lastIndex = end;
    const found = close.exec(text);
    return found !== null && AFTER_QUOTE_RE.test(text.slice(found.index + 1))
      ? [start, found.index]
      : undefined;
  }
  const element = /<[A-Za-z][\w:.-]*>$/.test(before)
    ? /^[^\s<]*(?=<\/)/.exec(behind)
    : null;
  if (element !== null) return [start, end + element[0].length];
  const rest = (/^\S*/.exec(behind) as RegExpExecArray)[0];
  const from = opens ? start : start - before.length;
  // A ")" is no part of the value where it closes a bracket opened before it.
  const kept =
    ENDING_RE.test(rest) &&
    (!rest.startsWith(")") ||
      (opensMore(text.slice(0, from)) && !opensMore(text.slice(from, end))));
  return [from, kept ? end : end + rest.length];
}

/** True when more brackets open in a text than close in it. */
function opensMore(text: string): boolean {
  return text.split("(").length > text.split(")").length;
}

/**
 * A value without what is glued to it, when what is left has the letters and
 * digits of a value: fewer would be a word of the text, and the value stays.
 */
function valueCore(value: string): string {
  const [core] = value.replace(/^\P{ASCII}+/u, "").split(GLUED_RE, 1);
  return /[a-z]/i.test(core as string) && /\d/.test(core as string)
    ? (core as string)
    : value;
}

/**
 * Add to `values` what a text's secret values are written as, where it is long
 * enough to be looked for elsewhere: a shorter one is a part of other words.
 */
function addValues(text: string, spans: Spans, values: Set<string>): void {
  for (const span of spans(text)) {
    for (const [start, end] of [span, wordSpan(text, span) ?? span]) {
      const value = text.slice(start, end);
      for (const written of [
        value,
        value.replace(/[*.,;:!?)\]}>|]+$/, ""),
        valueCore(value),
      ])
        if (written.length >= 6) values.add(written);
    }
  }
}

/** Add to `values` each value found under `value`, field by field. */
function collectSecrets(
  value: unknown,
  spans: Spans,
  values: Set<string>,
): void {
  if (typeof value === "string") {
    addValues(value, spans, values);
  } else if (value instanceof Object) {
    // An array's indexes read as names, which hold nothing.
    // The input of a call is JSON: it holds no loop.
    for (const [key, item] of Object.entries(value)) {
      addValues(key, secretSpans, values);
      collectSecrets(item, spansUnder(key, spans), values);
    }
  }
}

// One ordinary word, "postgres": as a password it is replaced where it is read
// as one, and its other copies stay the words they are.
export const ORDINARY_WORD_RE = /^[A-Za-z][a-z]*$/;

/**
 * Where `text` holds one of `values`, also inside a longer word: what stands
 * beside a copy does not make it less of the secret.
 */
function copies(text: string, values: ReadonlySet<string>): Span[] {
  return [...values].flatMap((value) => {
    if (ORDINARY_WORD_RE.test(value)) return [];
    const found: Span[] = [];
    let at = text.indexOf(value);
    while (at >= 0) {
      found.push([at, at + value.length]);
      at = text.indexOf(value, at + 1);
    }
    return found;
  });
}

/**
 * A field of a retry: its values' words and the copies replaced, or the whole
 * of it when a value's end cannot be told or one would still be read in it.
 */
function retryText(
  text: string,
  spans: Spans,
  values: ReadonlySet<string>,
  mark: string,
): string {
  const words = spans(text).map((span) => wordSpan(text, span));
  if (words.includes(undefined)) return mark;
  return replaceSpans(
    text,
    [...(words as Span[]), ...copies(text, values)],
    mark,
  );
}

/** `value` as a retry sends it again. */
function retryValue(
  value: unknown,
  spans: Spans,
  values: ReadonlySet<string>,
  mark: string,
): unknown {
  if (typeof value === "string") return retryText(value, spans, values, mark);
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value))
    return value.map((item) => retryValue(item, spans, values, mark));
  return renamedEntries(
    value,
    // A name is rewritten only for a value it holds itself.
    (key) => retryText(key, secretSpans, new Set(), mark),
    (key, item) => retryValue(item, spansUnder(key, spans), values, mark),
  );
}

/** Every field under `value` that holds a secret value. */
export function credentialValueFields(value: unknown): CredentialValueField[] {
  const found: CredentialValueField[] = [];
  // A YAML alias can point back into its own parents.
  const seen = new Set<object>();
  const visit = (
    node: unknown,
    field: string,
    spans: Spans,
    entityId?: string,
  ): void => {
    if (typeof node === "string") {
      if (spans(node).length > 0) found.push({ entityId, field });
      return;
    }
    if (!(node instanceof Object) || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) {
      node.forEach((item, index) =>
        visit(item, `${field}[${index}]`, spans, entityId),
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
      visit(item, at, spansUnder(key, spans), id);
    }
  };
  visit(value, "", secretSpans);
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
  "Write <redacted> in place of the value alone, keeping the rest of the field, and keep the real value outside the knowledge base";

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
      ...(issuedSpans(file.path).length > 0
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
